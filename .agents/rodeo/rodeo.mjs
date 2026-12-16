import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync,
  rmSync, rmdirSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const registryFile = path.join(root, "registry.json");
const usage = "usage: node cli/rodeo.mjs <subcommand> [options]\nsubcommands: registry, sanitize, install, list, outdated, check, hook";
const installUsage = "usage: node cli/rodeo.mjs install [<unit-or-subject>...] [--source <path> | [--repo <url>] [--ref <tag>] [--cache <dir>]]";
const listUsage = "usage: node cli/rodeo.mjs list [--source <path> | [--repo <url>] [--ref <tag>] [--cache <dir>]]";
const checkUsage = "usage: node cli/rodeo.mjs check [--cache <dir>]";
const outdatedUsage = "usage: node cli/rodeo.mjs outdated [--cache <dir>]";
const registryUsage = "usage: node cli/rodeo.mjs registry --write | --check";
const sanitizeUsage = "usage: node cli/rodeo.mjs sanitize --check";
const hookUsage = "usage: node .agents/rodeo/rodeo.mjs hook <name>, with Claude Code's hook input on stdin";
const denylistFile = "sanitize-denylist.json";
// The generic patterns of the sanitize gate: fixed, with no allowlist and no inline exemption.
const sanitizePatterns = [
  // /home/<name>, /Users/<name> or /root/ opening a path, or a Windows drive path into Users.
  { cause: "home path", pattern: /(?<![A-Za-z0-9._~/-])\/(?:home|Users)\/[^/\s]+|(?<![A-Za-z0-9._~/-])\/root\/|[A-Za-z]:[\\/]Users[\\/][^\\/\s]+/ },
  // <local>@<domain>, a domain of dot-separated labels ending in at least two letters. The lookbehind starts a match
  // only at the beginning of a run of local-part characters, which keeps a very long line linear.
  { cause: "email address", pattern: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![A-Za-z0-9-])/ },
  // localhost or a dotted-quad IPv4 address with a port of one to five digits.
  { cause: "host and port", pattern: /(?<![\w.])(?:localhost|(?:\d{1,3}\.){3}\d{1,3}):\d{1,5}(?!\d)/ },
];
const versionPattern = /^\d+\.\d+\.\d+$/;
const kebabCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const regenerate = "run node cli/rodeo.mjs registry --write";
const subjectsFile = "subjects.json";
const fields = ["name", "kind", "path", "subject", "optIn", "description", "scope", "trigger", "adapters", "slots", "enforcement", "hash"];
const kinds = [
  { kind: "skill", folder: "skills", entry: "SKILL.md", trigger: skillTrigger, adapters: ["pi", "claude-code"], link: ".claude/skills" },
  { kind: "schema", folder: "schemas", entry: "schema.yaml", trigger: () => "command", adapters: ["openspec"], link: "openspec/schemas" },
  // A rule has no link of its own: the one .claude/rules link covers the whole rules folder.
  { kind: "rule", folder: "rules", entry: "RULE.md", trigger: ruleTrigger, adapters: ["pi", "claude-code"], listKey: "paths", rulesFolder: true },
  { kind: "extension", folder: "extensions", entry: "EXTENSION.md", trigger: () => "always-on", adapters: ["pi"], link: ".pi/extensions", rulesFolder: true },
  // A hook has no link either: Claude Code reaches it through the settings entries install writes.
  { kind: "hook", folder: "hooks", entry: "HOOK.md", trigger: () => "enforced", adapters: ["claude-code"] },
];
// The hook contract's events, each with the Claude Code settings group that delivers it to the hook subcommand: its event key, where
// Claude Code reads one, its matcher, and where the event is narrower than the matcher, the handler's `if`, which alone limits it.
const hookEvents = {
  edit: { key: "PostToolUse", matcher: "Write|Edit|MultiEdit" },
  stop: { key: "Stop" },
  commit: { key: "PreToolUse", matcher: "Bash", if: "Bash(git commit*)" },
};

class Invalid extends Error {}
class Usage extends Error {}
const invalid = (message) => { throw new Invalid(message); };
const byteOrder = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

function mode(args) {
  if (args.length === 1 && (args[0] === "--write" || args[0] === "--check")) return args[0];
  throw new Usage(`invalid invocation ${JSON.stringify(args)}; ${registryUsage}`);
}

// A restricted YAML scalar reader: plain or quoted strings only, never guessed.
function scalar(raw, where) {
  if (raw.startsWith('"')) {
    if (!/^"(?:[^"\\]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"$/.test(raw)) invalid(`${where}: unsupported double-quoted string`);
    return { value: JSON.parse(raw), string: true };
  }
  if (raw.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(raw)) invalid(`${where}: unsupported single-quoted string`);
    return { value: raw.slice(1, -1).replaceAll("''", "'"), string: true };
  }
  if (raw === "") invalid(`${where}: empty or nested value is not supported`);
  if (/^[-?:,[\]{}#&*!|>%@`]/.test(raw) && !/^[-?:][^\s]/.test(raw)) invalid(`${where}: unsupported YAML form`);
  if (/: |:$| #/.test(raw)) invalid(`${where}: unsupported plain scalar; quote it`);
  const typed = /^(?:~|null|Null|NULL|true|True|TRUE|false|False|FALSE|[-+]?(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|0x[0-9a-fA-F]+|0o[0-7]+|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
  return { value: raw, string: !typed.test(raw) };
}

// Lines of a mapping block: `key: value`, with only a one-level `metadata` map allowed beneath
// and, for the key named `listKey`, a block list of quoted strings.
function mapping(file, lines, { strict, listKey }) {
  const top = {};
  let metadata;
  let items;
  let childIndent;
  const finishList = () => {
    if (items?.values.length === 0) invalid(`${file}:${items.line}: ${listKey}: must be a block list of at least one quoted string`);
    items = undefined;
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const indent = line.match(/^[ \t]*/)[0];
    if (indent.includes("\t")) invalid(`${file}:${index + 1}: ${metadata ? "metadata" : items ? listKey : "frontmatter"}: tab indentation is not supported`);
    const pair = line.slice(indent.length).match(/^([A-Za-z_][A-Za-z0-9_-]*):(?: +(.*?))?\s*$/);
    if (indent) {
      if (items) {
        childIndent ??= indent.length;
        const quoted = line.trim().match(/^- (["'].*)$/)?.[1];
        if (indent.length !== childIndent || !quoted) {
          invalid(`${file}:${index + 1}: ${listKey}: each item must be a quoted string on its own "- " line`);
        }
        const { value } = scalar(quoted, `${file}:${index + 1}: ${listKey}`);
        if (value === "") invalid(`${file}:${index + 1}: ${listKey}: empty item`);
        items.values.push(value);
        continue;
      }
      if (!metadata) {
        if (strict) invalid(`${file}:${index + 1}: ${lastKey(top)}: nested or multi-line values are not supported`);
        continue;
      }
      childIndent ??= indent.length;
      const key = pair?.[1] ?? line.trim().split(/[:\s]/)[0];
      if (indent.length !== childIndent || !pair) {
        invalid(`${file}:${index + 1}: metadata.${lastKey(metadata.map) ?? key}: nested or unsupported value`);
      }
      if (Object.hasOwn(metadata.map, key)) invalid(`${file}:${index + 1}: metadata.${key}: duplicate key`);
      metadata.map[key] = scalar(pair[2] ?? "", `${file}:${index + 1}: metadata.${key}`);
      continue;
    }
    metadata = undefined;
    finishList();
    if (!pair) {
      if (strict) invalid(`${file}:${index + 1}: unsupported frontmatter line`);
      continue;
    }
    const [, key, raw = ""] = pair;
    if (Object.hasOwn(top, key)) invalid(`${file}:${index + 1}: ${key}: duplicate key`);
    if (key === listKey) {
      if (raw !== "") invalid(`${file}:${index + 1}: ${key}: must be a block list of quoted strings`);
      items = { values: [], line: index + 1 };
      childIndent = undefined;
      top[key] = items;
      continue;
    }
    if (key === "metadata") {
      if (raw !== "") invalid(`${file}:${index + 1}: metadata: must be a one-level map of strings`);
      metadata = { map: {}, line: index + 1 };
      childIndent = undefined;
      top[key] = metadata;
      continue;
    }
    if (strict || key === "name" || key === "description") top[key] = { ...scalar(raw, `${file}:${index + 1}: ${key}`), line: index + 1 };
    else top[key] = { skipped: true };
  }
  finishList();
  if (top.metadata && Object.keys(top.metadata.map).length === 0) {
    invalid(`${file}:${top.metadata.line}: metadata: must be a non-empty map or omitted`);
  }
  return top;
}

const lastKey = (map) => Object.keys(map).at(-1);

function read(file) {
  return readFileSync(file, "utf8").replace(/^﻿/, "").replaceAll("\r\n", "\n");
}

// The lines of a Markdown file's frontmatter, the opening `---` blanked so an index plus one is a file line.
function frontmatterBlock(text, display) {
  const lines = text.split("\n");
  const end = lines.indexOf("---", 1);
  if (lines[0] !== "---" || end < 0) invalid(`${display}: missing --- frontmatter block`);
  return ["", ...lines.slice(1, end)];
}

function entryFields(kind, text, display) {
  if (kind.kind === "schema") return mapping(display, text.split("\n"), { strict: false });
  return mapping(display, frontmatterBlock(text, display), { strict: true, listKey: kind.listKey });
}

function skillTrigger(top) {
  const flag = top["disable-model-invocation"];
  return flag && !flag.string && flag.value === "true" ? "command" : "intent";
}

function ruleTrigger(top) {
  return top.paths ? "path" : "always-on";
}

function list(display, key, value) {
  const items = value.split(",").map((item) => item.trim());
  if (items.some((item) => item === "")) invalid(`${display}: metadata.${key}: empty list item`);
  const duplicate = items.find((item, index) => items.indexOf(item) !== index);
  if (duplicate) invalid(`${display}: metadata.${key}: duplicate item ${JSON.stringify(duplicate)}`);
  return items;
}

// A declared path must be normalized, relative and POSIX, so it names one place under its base.
const isNormalizedRelative = (file) =>
  !(file.includes("\\") || path.posix.isAbsolute(file) || path.posix.normalize(file) !== file || file.split("/").includes(".."));

// A setup that is a session of its own: the command that starts it and the file or the unit's slot that shows it ran.
function setupOf(display, values, slots) {
  const { "setup-command": command, "setup-file": file, "setup-slot": slot } = values;
  if (command === undefined && file === undefined && slot === undefined) return undefined;
  if (command === undefined) invalid(`${display}: metadata.${file === undefined ? "setup-slot" : "setup-file"}: needs metadata.setup-command`);
  if (!(command.startsWith("/") && kebabCase.test(command.slice(1)))) {
    invalid(`${display}: metadata.setup-command: ${JSON.stringify(command)} must be / followed by a kebab-case name`);
  }
  if (file === undefined && slot === undefined) invalid(`${display}: metadata.setup-command: needs metadata.setup-file or metadata.setup-slot`);
  if (file !== undefined && slot !== undefined) invalid(`${display}: metadata.setup-file and metadata.setup-slot: declare only one`);
  if (file !== undefined && !isNormalizedRelative(file)) {
    invalid(`${display}: metadata.setup-file: ${JSON.stringify(file)} must be a normalized relative path from the project root`);
  }
  if (slot !== undefined && !slots.includes(slot)) invalid(`${display}: metadata.setup-slot: ${JSON.stringify(slot)} is not one of the unit's slots`);
  return { command, file, slot };
}

function declarations(display, unitDir, kind, metadata = { map: {} }) {
  const values = {};
  for (const [key, { value, string }] of Object.entries(metadata.map)) {
    if (["kind", "trigger", "adapters"].includes(key)) invalid(`${display}: metadata.${key}: derived, must not be declared`);
    if (!string) invalid(`${display}: metadata.${key}: must be a string`);
    values[key] = value;
  }
  if (values.subject === undefined) invalid(`${display}: metadata.subject: missing, every unit declares its one subject`);
  if (!kebabCase.test(values.subject)) {
    invalid(`${display}: metadata.subject: ${JSON.stringify(values.subject)} must be one kebab-case name`);
  }
  if (values["opt-in"] !== undefined && values["opt-in"] !== "true") {
    invalid(`${display}: metadata.opt-in: ${JSON.stringify(values["opt-in"])} must be "true" or omitted`);
  }
  const slots = values.slots === undefined ? [] : list(display, "slots", values.slots);
  for (const slot of slots) {
    if (!/^[a-z]+(?: [a-z]+)*$/.test(slot)) {
      invalid(`${display}: metadata.slots: ${JSON.stringify(slot)} is not lowercase words separated by single spaces`);
    }
  }
  const enforcement = values.enforcement === undefined ? [] : list(display, "enforcement", values.enforcement);
  for (const file of enforcement) {
    const where = `${display}: metadata.enforcement: ${JSON.stringify(file)}`;
    if (!isNormalizedRelative(file)) invalid(`${where} must be a normalized relative path inside the unit`);
    if (file.split("/")[0] === "tests") invalid(`${where} must not be under tests/`);
    let stat;
    try { stat = lstatSync(path.join(unitDir, file)); } catch { invalid(`${where} does not exist`); }
    if (!stat.isFile()) invalid(`${where} is not a regular file`);
  }
  let scope = "core";
  if (values.scope !== undefined) {
    if (!(values.scope.startsWith("stack:") && kebabCase.test(values.scope.slice("stack:".length)))) {
      invalid(`${display}: metadata.scope: ${JSON.stringify(values.scope)} must be stack:<kebab-case-name> or omitted for core`);
    }
    scope = values.scope;
  }
  // Only a schema declares the OpenSpec it needs; any other kind ignores the key like an unrecognized one.
  const minimumOpenspec = kind.kind === "schema" ? values["minimum-openspec"] : undefined;
  if (minimumOpenspec !== undefined && !versionPattern.test(minimumOpenspec)) {
    invalid(`${display}: metadata.minimum-openspec: ${JSON.stringify(minimumOpenspec)} must be <major>.<minor>.<patch>`);
  }
  const setup = setupOf(display, values, slots);
  // Only a hook declares the contract events it handles; any other kind ignores the key like an unrecognized one.
  let events;
  if (kind.kind === "hook") {
    if (values.events === undefined) invalid(`${display}: metadata.events: missing, a hook declares the events it handles`);
    events = list(display, "events", values.events);
    const unknown = events.find((event) => !Object.hasOwn(hookEvents, event));
    if (unknown) invalid(`${display}: metadata.events: ${JSON.stringify(unknown)} is not an event of the hook contract (${Object.keys(hookEvents).join(", ")})`);
  }
  return { subject: values.subject, optIn: values["opt-in"] === "true", scope, slots, enforcement, minimumOpenspec, setup, events };
}

// Everything a unit consists of, parents before children: its top-level tests/ folder is not part of it.
function unitEntries(unitDir, base) {
  const found = [];
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir)) {
      if (!prefix && name === "tests") continue;
      const relative = prefix ? `${prefix}/${name}` : name;
      const full = path.join(dir, name);
      const stat = lstatSync(full);
      const type = stat.isSymbolicLink() ? "l" : stat.isFile() ? "f" : stat.isDirectory() ? "d" : undefined;
      if (!type) invalid(`${path.relative(base, full)}: unsupported file type in unit`);
      found.push({ relative, full, type });
      if (type === "d") walk(full, relative);
    }
  };
  walk(unitDir, "");
  return found;
}

function manifest(unitDir, base) {
  const entries = unitEntries(unitDir, base)
    .filter(({ type }) => type !== "d")
    .map(({ relative, full, type }) => [relative, type, type === "l" ? readlinkSync(full) : readFileSync(full)])
    .sort(([a], [b]) => byteOrder(a, b));
  return `sha256:${sha256(entries.map(([file, type, content]) => `${sha256(content)} ${type} ${file}\n`).join(""))}`;
}

function units(base) {
  const found = [];
  const errors = [];
  for (const kind of kinds) {
    const folder = path.join(base, kind.folder);
    if (!existsSync(folder)) continue;
    for (const dirent of readdirSync(folder, { withFileTypes: true })) {
      if (!dirent.isDirectory()) continue;
      const unitPath = `${kind.folder}/${dirent.name}`;
      const unitDir = path.join(folder, dirent.name);
      const entry = path.join(unitDir, kind.entry);
      if (!existsSync(entry)) continue;
      const display = `${unitPath}/${kind.entry}`;
      try {
        const top = entryFields(kind, read(entry), display);
        if (!top.name?.string) invalid(`${display}: name: missing or not a string`);
        if (top.name.value !== dirent.name) {
          invalid(`${display}: name: ${JSON.stringify(top.name.value)} does not match folder ${JSON.stringify(dirent.name)}`);
        }
        if (!top.description?.string || top.description.value === "") {
          invalid(`${display}: description: missing or not a non-empty string`);
        }
        const declared = declarations(display, unitDir, kind, top.metadata);
        found.push({
          name: dirent.name, kind: kind.kind, path: unitPath, subject: declared.subject, optIn: declared.optIn,
          description: top.description.value, scope: declared.scope,
          trigger: kind.trigger(top), adapters: kind.adapters, slots: declared.slots, enforcement: declared.enforcement,
          hash: manifest(unitDir, base), entry: display,
        });
      } catch (error) {
        if (!(error instanceof Invalid)) throw error;
        errors.push(error.message);
      }
    }
  }
  found.sort((a, b) => byteOrder(a.kind, b.kind) || byteOrder(a.name, b.name));
  // A name in an install selection means one thing, so no subject may be the name of any unit.
  for (const unit of found) {
    for (const named of found.filter(({ name }) => name === unit.subject)) {
      errors.push(`${unit.entry}: metadata.subject: ${JSON.stringify(unit.subject)} is also the name of the unit in ${named.entry}`);
    }
  }
  return { units: found.map((unit) => Object.fromEntries(fields.map((field) => [field, unit[field]]))), errors };
}

// Each subject's purpose and achievement from the checkout's subjects.json, in its order, the subject order. Every subject a unit names
// needs an entry and every entry needs a unit, so the file lists no member and holds no subject that has none.
function subjects(base, found) {
  const file = path.join(base, subjectsFile);
  if (!existsSync(file)) invalid(`${subjectsFile}: missing; it gives each subject its purpose and what it achieves`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    invalid(`${subjectsFile}: not valid JSON (${error.message})`);
  }
  if (!isObject(parsed)) invalid(`${subjectsFile}: must be an object of subject names`);
  const used = new Set(found.map(({ subject }) => subject));
  const errors = [];
  for (const name of used) if (!Object.hasOwn(parsed, name)) errors.push(`${subjectsFile}: ${name}: missing; a unit names this subject`);
  const result = {};
  for (const name of Object.keys(parsed)) {
    const where = `${subjectsFile}: ${name}`;
    try {
      if (!used.has(name)) invalid(`${where}: no unit names this subject`);
      exactKeys(parsed[name], where, ["purpose", "achieves"]);
      for (const key of ["purpose", "achieves"]) {
        if (typeof parsed[name][key] !== "string" || parsed[name][key] === "") invalid(`${where}: ${key} must be a non-empty string`);
      }
      result[name] = { purpose: parsed[name].purpose, achieves: parsed[name].achieves };
    } catch (error) {
      if (!(error instanceof Invalid)) throw error;
      errors.push(error.message);
    }
  }
  if (errors.length) invalid(errors.join("\n"));
  return result;
}

function stale(committed, generated) {
  const key = (unit) => `${unit?.kind}/${unit?.name}`;
  const before = new Map((Array.isArray(committed?.units) ? committed.units : []).map((unit) => [key(unit), JSON.stringify(unit)]));
  const after = new Map(generated.units.map((unit) => [key(unit), JSON.stringify(unit)]));
  for (const [name, value] of Object.entries(isObject(committed?.subjects) ? committed.subjects : {})) before.set(`subject ${name}`, JSON.stringify(value));
  for (const [name, value] of Object.entries(generated.subjects)) after.set(`subject ${name}`, JSON.stringify(value));
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter((name) => before.get(name) !== after.get(name))
    .sort(byteOrder);
}

// An installed copy has no rodeo sources beside it, so a source-only subcommand refuses it before reading anything.
function requireCheckout(subcommand) {
  const self = fileURLToPath(import.meta.url);
  if (self !== path.join(root, "cli", "rodeo.mjs")) {
    invalid(`${self} is not the rodeo's cli/rodeo.mjs; ${subcommand} runs only from a rodeo checkout`);
  }
}

function registry(args) {
  const selected = mode(args);
  requireCheckout("registry");
  const { units: generatedUnits, errors } = units(root);
  let generatedSubjects;
  try {
    generatedSubjects = subjects(root, generatedUnits);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    errors.push(error.message);
  }
  if (errors.length) {
    for (const error of errors) console.error(error);
    console.error(selected === "--write"
      ? "Registry not written: fix the invalid declarations above."
      : `Registry check failed: fix the invalid declarations above, then ${regenerate}.`);
    return 1;
  }
  const generated = { subjects: generatedSubjects, units: generatedUnits };
  const text = `${JSON.stringify(generated, null, 2)}\n`;

  if (selected === "--write") {
    writeFileSync(registryFile, text);
    console.log(`Wrote registry.json (${generatedUnits.length} units).`);
    return 0;
  }

  if (!existsSync(registryFile)) {
    console.error(`registry.json is missing; ${regenerate}.`);
    return 1;
  }
  const committedText = readFileSync(registryFile, "utf8");
  let committed;
  try {
    committed = JSON.parse(committedText);
  } catch (error) {
    console.error(`registry.json is not valid JSON (${error.message}); ${regenerate}.`);
    return 1;
  }
  if (committedText !== text) {
    const changed = stale(committed, generated);
    console.error(changed.length
      ? `registry.json is stale for ${changed.join(", ")}; ${regenerate}.`
      : `registry.json is not in generated form; ${regenerate}.`);
    return 1;
  }
  console.log(`Registry check passed (${generatedUnits.length} units).`);
  return 0;
}

// The committed denylist: an object of source project name to a list of literal terms.
function readDenylist() {
  const file = path.join(root, denylistFile);
  if (!existsSync(file)) invalid(`${denylistFile} is missing`);
  let denylist;
  try {
    denylist = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    invalid(`${denylistFile}: not valid JSON (${error.message})`);
  }
  if (!isObject(denylist)) invalid(`${denylistFile}: must be an object of source project to a list of terms`);
  for (const [project, terms] of Object.entries(denylist)) {
    if (!Array.isArray(terms) || terms.some((term) => typeof term !== "string" || term === "")) {
      invalid(`${denylistFile}: ${JSON.stringify(project)} must be a list of non-empty strings`);
    }
  }
  return {
    projects: Object.keys(denylist),
    terms: Object.entries(denylist).flatMap(([project, terms]) => terms.map((term) => ({ project, term, lower: term.toLowerCase() }))),
  };
}

const candidateStatuses = ["proposed", "promoted", "rejected"];
const candidateKeys = ["source", "kind", "status", "promoted-as"];

// A candidate's CANDIDATE.md: exactly its keys, each a non-empty string, `promoted-as` only when promoted.
// Returns the `source` entry.
function candidateSource(file, text) {
  const top = mapping(file, frontmatterBlock(text, file), { strict: true });
  for (const [key, entry] of Object.entries(top)) {
    if (!candidateKeys.includes(key)) invalid(`${file}:${entry.line}: ${key}: unknown key`);
  }
  for (const key of ["source", "kind", "status"]) {
    if (!top[key]) invalid(`${file}: ${key}: missing key`);
  }
  for (const [key, entry] of Object.entries(top)) {
    if (!entry.string || entry.value === "") invalid(`${file}:${entry.line}: ${key}: must be a non-empty string`);
  }
  const kindNames = kinds.map(({ kind }) => kind);
  if (!kindNames.includes(top.kind.value)) {
    invalid(`${file}:${top.kind.line}: kind: ${JSON.stringify(top.kind.value)} is not one of ${kindNames.join(", ")}`);
  }
  if (!candidateStatuses.includes(top.status.value)) {
    invalid(`${file}:${top.status.line}: status: ${JSON.stringify(top.status.value)} is not one of ${candidateStatuses.join(", ")}`);
  }
  const promoted = top.status.value === "promoted";
  if (promoted && !top["promoted-as"]) invalid(`${file}: promoted-as: required when status is promoted`);
  if (!promoted && top["promoted-as"]) invalid(`${file}:${top["promoted-as"].line}: promoted-as: only allowed when status is promoted`);
  return top.source;
}

// One violation per failing folder under candidates/; a file there is not a candidate. A source needs a denylist key.
function candidates(projects) {
  const violations = [];
  const folder = path.join(root, "candidates");
  if (!existsSync(folder)) return { violations, count: 0 };
  let count = 0;
  for (const dirent of readdirSync(folder, { withFileTypes: true })) {
    const where = `candidates/${dirent.name}`;
    if (!dirent.isDirectory()) {
      violations.push({ file: where, cause: "a candidate is a folder, not a file" });
      continue;
    }
    count++;
    const file = `${where}/CANDIDATE.md`;
    try {
      if (!existsSync(path.join(root, file))) invalid(`${file}: missing`);
      const source = candidateSource(file, read(path.join(root, file)));
      if (!projects.includes(source.value)) invalid(`${file}:${source.line}: source ${JSON.stringify(source.value)} has no key in ${denylistFile}`);
    } catch (error) {
      if (!(error instanceof Invalid)) throw error;
      const [, line, cause] = error.message.slice(file.length).match(/^(?::(\d+))?: (.*)$/);
      violations.push({ file, line: line && Number(line), cause });
    }
  }
  return { violations, count };
}

// Fails on what a consumer would receive: the files of each unit, by line, and links by target string.
function sanitize(args) {
  if (args.length !== 1 || args[0] !== "--check") throw new Usage(`invalid invocation ${JSON.stringify(args)}; ${sanitizeUsage}`);
  requireCheckout("sanitize");
  const { projects, terms } = readDenylist();
  const { units: found, errors } = units(root);
  if (errors.length) {
    for (const error of errors) console.error(error);
    console.error("Sanitize check failed: fix the invalid declarations above.");
    return 1;
  }
  const violations = [];
  let files = 0;
  for (const unit of found) {
    for (const { relative, full, type } of unitEntries(path.join(root, unit.path), root)) {
      if (type === "d") continue;
      files++;
      const text = type === "l" ? readlinkSync(full) : read(full);
      text.split("\n").forEach((line, index) => {
        const where = `${unit.path}/${relative}`;
        for (const { cause, pattern } of sanitizePatterns) {
          if (pattern.test(line)) violations.push({ file: where, line: index + 1, cause });
        }
        const lower = line.toLowerCase();
        for (const { project, term, lower: needle } of terms) {
          if (lower.includes(needle)) {
            violations.push({ file: where, line: index + 1, cause: `denylist term ${JSON.stringify(term)} of ${JSON.stringify(project)}` });
          }
        }
      });
    }
  }
  const { violations: candidateViolations, count: candidateCount } = candidates(projects);
  violations.push(...candidateViolations);
  if (violations.length) {
    violations.sort((a, b) => byteOrder(a.file, b.file) || (a.line ?? 0) - (b.line ?? 0));
    for (const { file, line, cause } of violations) console.error(`${file}${line ? `:${line}` : ""}: ${cause}`);
    console.error(`Sanitize check failed: ${violations.length} violation${violations.length === 1 ? "" : "s"}.`);
    return 1;
  }
  console.log(`Sanitize check passed (${found.length} units, ${files} files, ${candidateCount} candidates).`);
  return 0;
}

const lockPath = ".agents/rodeo.lock";
const cliCopy = path.join(".agents", "rodeo", "rodeo.mjs");
const changelogCopy = path.join(".agents", "rodeo", "CHANGELOG.md");
const registryCopy = path.join(".agents", "rodeo", "registry.json");
const hashPattern = /^sha256:[0-9a-f]{64}$/;
// git reads a leading dash as an option, so a repository must be a URL or path that does not start with one.
const isRepository = (value) => typeof value === "string" && value !== "" && !value.startsWith("-");
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const kindOf = (name) => kinds.find(({ kind }) => kind === name);
const unitKey = ({ kind, name }) => `${kind}/${name}`;

// Reject any key outside `allowed` and any `required` key that is missing.
function exactKeys(value, where, required, optional = []) {
  if (!isObject(value)) invalid(`${where}: must be an object`);
  for (const key of Object.keys(value)) if (![...required, ...optional].includes(key)) invalid(`${where}: unknown key ${JSON.stringify(key)}`);
  for (const key of required) if (!Object.hasOwn(value, key)) invalid(`${where}: missing key ${JSON.stringify(key)}`);
}

function readLock(project) {
  const file = path.join(project, lockPath);
  if (!existsSync(file)) return undefined;
  let lock;
  try {
    lock = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    invalid(`${lockPath}: not valid JSON (${error.message})`);
  }
  exactKeys(lock, lockPath, ["source", "release", "cli", "units"]);
  if (lock.source !== null && !isRepository(lock.source)) {
    invalid(`${lockPath}: source must be null or a repository URL or path that does not start with -`);
  }
  if (typeof lock.release !== "string" || lock.release === "") invalid(`${lockPath}: release must be a non-empty string`);
  if (!hashPattern.test(lock.cli)) invalid(`${lockPath}: cli must be sha256: followed by 64 hex digits`);
  if (!Array.isArray(lock.units)) invalid(`${lockPath}: units must be an array`);
  lock.units.forEach((unit, index) => {
    const where = `${lockPath}: units[${index}]`;
    exactKeys(unit, where, ["name", "kind", "hash"], ["local"]);
    if (typeof unit.name !== "string" || unit.name === "") invalid(`${where}: name must be a non-empty string`);
    if (!kindOf(unit.kind)) invalid(`${where}: kind ${JSON.stringify(unit.kind)} is not a unit kind`);
    if (!hashPattern.test(unit.hash)) invalid(`${where}: hash must be sha256: followed by 64 hex digits`);
    if (Object.hasOwn(unit, "local") && unit.local !== true) invalid(`${where}: local must be true when present`);
  });
  return lock;
}

// Reads `--name <value>` options from `allowed`, each at most once; other words are returned as names when `positional`.
function parseArgs(args, allowed, text, positional) {
  const options = {};
  const names = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      if (!positional) throw new Usage(`unexpected argument ${JSON.stringify(arg)}; ${text}`);
      names.push(arg);
    } else if (allowed.includes(arg)) {
      const value = args[++index];
      if (value === undefined || value.startsWith("--")) throw new Usage(`${arg} needs a value; ${text}`);
      if (Object.hasOwn(options, arg.slice(2))) throw new Usage(`${arg} given twice; ${text}`);
      options[arg.slice(2)] = value;
    } else throw new Usage(`unknown option ${arg}; ${text}`);
  }
  return { options, names };
}

// The options naming where a release is read from, shared by install and list.
function parseSourceOptions(args, text, positional) {
  const { options, names } = parseArgs(args, ["--source", "--repo", "--ref", "--cache"], text, positional);
  if (options.repo !== undefined && !isRepository(options.repo)) {
    throw new Usage(`--repo must be a URL or path that does not start with -; ${text}`);
  }
  if (options.source && ["repo", "ref", "cache"].some((key) => options[key])) {
    throw new Usage(`--source cannot be combined with --repo, --ref or --cache; ${text}`);
  }
  return { options, names };
}

// The registry's units of a known kind, validated, and its `unknown` entries: an object with a string kind and name that this CLI does not know,
// kept with its subject and description when those are strings and its optIn when that is a boolean. A known unit may lack a subject,
// an optIn or a description, as in a release that predates them, and the registry may lack `subjects`, each subject's purpose.
function readSourceRegistry(sourceDir) {
  if (!existsSync(sourceDir) || !lstatSync(sourceDir).isDirectory()) invalid(`${sourceDir}: not a directory`);
  const file = path.join(sourceDir, "registry.json");
  if (!existsSync(file)) invalid(`${sourceDir}: registry.json is missing`);
  let registry;
  try {
    registry = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    invalid(`${file}: not valid JSON (${error.message})`);
  }
  if (!isObject(registry) || !Array.isArray(registry.units)) invalid(`${file}: units must be an array`);
  const units = [];
  const unknown = [];
  registry.units.forEach((unit, index) => {
    const where = `${file}: units[${index}]`;
    if (!isObject(unit) || typeof unit.kind !== "string") invalid(`${where}: must be an object with a string kind`);
    const kind = kindOf(unit.kind);
    if (!kind) {
      if (typeof unit.name !== "string") invalid(`${where}: name must be a string`);
      unknown.push({
        kind: unit.kind, name: unit.name, subject: typeof unit.subject === "string" ? unit.subject : undefined,
        optIn: typeof unit.optIn === "boolean" ? unit.optIn : undefined,
        description: typeof unit.description === "string" ? unit.description : undefined,
      });
      return;
    }
    if (typeof unit.name !== "string" || unit.name === "") invalid(`${where}: name must be a non-empty string`);
    if (unit.name === "." || unit.name === ".." || /[/\\]/.test(unit.name)) {
      invalid(`${where}: name ${JSON.stringify(unit.name)} must be one path segment`);
    }
    if (unit.path !== `${kind.folder}/${unit.name}`) invalid(`${where}: path must be ${kind.folder}/${unit.name}`);
    if (!hashPattern.test(unit.hash)) invalid(`${where}: hash must be sha256: followed by 64 hex digits`);
    if (Object.hasOwn(unit, "subject") && (typeof unit.subject !== "string" || unit.subject === "")) {
      invalid(`${where}: subject must be a non-empty string`);
    }
    if (Object.hasOwn(unit, "optIn") && typeof unit.optIn !== "boolean") invalid(`${where}: optIn must be a boolean`);
    if (Object.hasOwn(unit, "description") && typeof unit.description !== "string") invalid(`${where}: description must be a string`);
    units.push(unit);
  });
  if (Object.hasOwn(registry, "subjects")) {
    if (!isObject(registry.subjects)) invalid(`${file}: subjects must be an object`);
    for (const [name, value] of Object.entries(registry.subjects)) {
      if (!isObject(value) || typeof value.purpose !== "string" || typeof value.achieves !== "string") {
        invalid(`${file}: subjects.${name}: must hold a string purpose and a string achieves`);
      }
    }
  }
  return { units, unknown, subjects: registry.subjects };
}

function git(args, step) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.error) invalid(`${step}: cannot run git (${result.error.message})`);
  if (result.status !== 0) invalid(`${step}: git ${args[0]} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

const releaseTag = /^v(\d+)\.(\d+)\.(\d+)$/;

// The pinned tag when `ref` is given and exists, otherwise the newest v<major>.<minor>.<patch> tag of the repository.
function selectTag(repo, ref) {
  const tags = git(["ls-remote", "--tags", "--refs", repo], `cannot list tags of ${repo}`)
    .split("\n").map((line) => line.split("\trefs/tags/")[1]).filter(Boolean);
  if (ref === undefined) {
    const numeric = (tag) => tag.match(releaseTag).slice(1).map(Number);
    const newest = tags.filter((tag) => releaseTag.test(tag))
      .sort((a, b) => { const [x, y] = [numeric(a), numeric(b)]; return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; })
      .at(-1);
    return newest ?? invalid(`${repo} has no v<major>.<minor>.<patch> tag`);
  }
  if (!tags.includes(ref)) invalid(`${repo} has no tag ${JSON.stringify(ref)}`);
  return ref;
}

// Shallow-clone a tag into a fresh directory under the cache; the caller, `install` or `printReport`, removes it.
function cloneRelease(repo, ref, cacheOption) {
  const cache = path.resolve(cacheOption ?? path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache"), "rodeo"));
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(path.join(cache, `${ref}-`));
  try {
    git(["clone", "--quiet", "--depth", "1", "--branch", ref, repo, dir], `cannot clone ${repo} at ${ref}`);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

function fetchRelease(options, lock, text) {
  const repo = options.repo ?? lock?.source;
  if (!repo) throw new Usage(`--repo <url> is required when the lockfile names no source; ${text}`);
  const ref = selectTag(repo, options.ref);
  return { dir: cloneRelease(repo, ref, options.cache), release: ref, source: repo };
}

// An entry is required within its subject unless it is opt-in; a registry without optIn makes every entry required.
const required = (entry) => entry.optIn !== true;
// A name in a selection stands for the unit of that name and for every required unit whose subject it is.
const stands = (entry, name) => entry.name === name || (entry.subject === name && required(entry));

// The units to install and the locked units to drop. A selection that includes an entry of a kind this CLI does not know fails, naming each; the others never reach the rest of install.
// A plain install, or a named one that moves to another release, drops each locked unit the release lacks. A checkout is not a release and a release never
// shipped a local entry, so either one lacking a locked unit fails instead. `moving` is true only for an install from a release.
function select(names, { units, unknown }, lock, { checkout, moving }) {
  const asked = names.length ? unknown.filter((entry) => names.some((name) => stands(entry, name))) : lock ? [] : unknown.filter(required);
  if (asked.length) {
    invalid(`the selection includes units of a kind this CLI does not know: ${asked.map(({ name, kind }) => `${name} (${kind})`).join(", ")}; run the newer release's CLI`);
  }
  const listed = (locked) => units.find((unit) => unitKey(unit) === unitKey(locked));
  const dropped = lock && (!names.length || moving) ? lock.units.filter((locked) => !listed(locked)) : [];
  for (const locked of dropped) {
    if (checkout) invalid(`${unitKey(locked)} is locked but not in the checkout's registry.json; a checkout drops no unit`);
    if (locked.local) invalid(`${unitKey(locked)} is a local install that the release's registry.json lacks; a release drops no local unit`);
  }
  if (names.length) {
    return { dropped, selected: [...new Set(names.flatMap((name) => {
      const matches = units.filter((unit) => stands(unit, name));
      if (matches.length) return matches;
      const optIn = [...units, ...unknown].filter((entry) => entry.subject === name);
      if (optIn.length) invalid(`subject ${JSON.stringify(name)} has only opt-in units: ${optIn.map(unitKey).join(", ")}; install them by name`);
      invalid(`${JSON.stringify(name)} is not in the source's registry.json as a unit or a subject`);
    }))] };
  }
  if (!lock) return { dropped, selected: units.filter(required) };
  return { dropped, selected: lock.units.map(listed).filter(Boolean) };
}

const installedPath = (unit) => path.join(".agents", kindOf(unit.kind).folder, unit.name);

// The harness link of an installed unit, as a relative path from the project root. A skill, schema or extension is one link to its folder.
// A rule has none: Claude Code reads the whole rules folder through the one link below.
function harnessLinks(unit) {
  const { link } = kindOf(unit.kind);
  if (!link) return [];
  const from = path.join(link, unit.name);
  return [{ path: from, target: path.relative(path.dirname(from), installedPath(unit)) }];
}

const rulesFolder = path.join(".agents", "rules");
const rulesLink = { path: path.join(".claude", "rules"), target: path.join("..", rulesFolder) };
const usesRulesFolder = (units) => units.some((unit) => kindOf(unit.kind).rulesFolder);
// The links of the units, preceded by the rules link when any of them is a rule or an extension.
const linksOf = (units) => [...(usesRulesFolder(units) ? [rulesLink] : []), ...units.flatMap(harnessLinks)];

// Every existing directory above a path the install writes must be a directory, or the write fails after the consumer changed.
function checkDirectories(project, relative) {
  let current = project;
  for (const part of path.dirname(relative).split(path.sep)) {
    current = path.join(current, part);
    if (!lstatSync(current, { throwIfNoEntry: false })) return;
    if (!statSync(current, { throwIfNoEntry: false })?.isDirectory()) {
      invalid(`${path.relative(project, current)}: exists and is not a directory; move it away first`);
    }
  }
}

// lstat of a path that may be absent; a path below a file counts as absent too.
function lstatIfPresent(file) {
  try {
    return lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return undefined;
    throw error;
  }
}

// "missing", "wrong" (not a symbolic link, or another target) or "ok" for one harness link.
function linkStatus(project, link) {
  const file = path.join(project, link.path);
  const stat = lstatIfPresent(file);
  if (!stat) return "missing";
  return stat.isSymbolicLink() && readlinkSync(file) === link.target ? "ok" : "wrong";
}

// Install overwrites no path of another kind or target.
function checkLink(project, wanted) {
  if (linkStatus(project, wanted) === "wrong") invalid(`${wanted.path}: exists and is not a link to ${wanted.target}; move it away first`);
}

function copyUnit(from, to) {
  mkdirSync(to, { recursive: true });
  for (const { relative, full, type } of unitEntries(from, from)) {
    const target = path.join(to, relative);
    if (type === "d") mkdirSync(target);
    else if (type === "l") symlinkSync(readlinkSync(full), target);
    else copyFileSync(full, target);
  }
}

// The files of a unit, read from the source or from its staged copy, must hash to the registry entry. Callers name the unit.
function checkHash(unit, dir, base, what) {
  const hash = manifest(dir, base);
  if (hash !== unit.hash) invalid(`the ${what} hashes to ${hash} but registry.json says ${unit.hash}`);
}

const settingsPath = path.join(".claude", "settings.json");
const hookCommand = (name) => `node "$CLAUDE_PROJECT_DIR/.agents/rodeo/rodeo.mjs" hook ${name}`;
const rodeoCommand = /^node "\$CLAUDE_PROJECT_DIR\/\.agents\/rodeo\/rodeo\.mjs" hook (.+)$/;
// The hook name of a settings entry that is the rodeo's, or undefined for an entry of the project's own.
const rodeoHookOf = (entry) => (entry.type === "command" && typeof entry.command === "string" ? entry.command.match(rodeoCommand)?.[1] : undefined);
const hookGroup = (name, event) => {
  const { matcher, if: condition } = hookEvents[event];
  return {
    ...(matcher === undefined ? {} : { matcher }),
    hooks: [{ type: "command", command: hookCommand(name), ...(condition === undefined ? {} : { if: condition }) }],
  };
};
const isHookGroup = (group, name, event) => {
  const { matcher, if: condition } = hookEvents[event];
  const [entry, ...rest] = group.hooks;
  return Object.keys(group).length === (matcher === undefined ? 1 : 2) && group.matcher === matcher && rest.length === 0
    && Object.keys(entry ?? {}).length === (condition === undefined ? 2 : 3) && entry.type === "command" && entry.command === hookCommand(name)
    && entry.if === condition;
};

// The consumer's .claude/settings.json, or undefined when it is absent, with its hooks in the form Claude Code reads.
function readSettings(project) {
  const file = path.join(project, settingsPath);
  if (!lstatIfPresent(file)) return undefined;
  let settings;
  try {
    settings = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    invalid(`${settingsPath}: not valid JSON (${error.message})`);
  }
  if (!isObject(settings)) invalid(`${settingsPath}: must be a JSON object`);
  if (!Object.hasOwn(settings, "hooks")) return settings;
  if (!isObject(settings.hooks)) invalid(`${settingsPath}: hooks must be an object of event names`);
  for (const [key, groups] of Object.entries(settings.hooks)) {
    if (!Array.isArray(groups)) invalid(`${settingsPath}: hooks.${key} must be an array of groups`);
    groups.forEach((group, index) => {
      if (!isObject(group) || !Array.isArray(group.hooks) || !group.hooks.every(isObject)) {
        invalid(`${settingsPath}: hooks.${key}[${index}] must be an object whose hooks is an array of objects`);
      }
    });
  }
  return settings;
}

// Every way the settings' rodeo entries differ from the groups `hooks`, the locked hook units with their events, need; `locked` names
// every locked hook unit, so an entry for any other name is a problem.
function settingsProblems(settings, hooks, locked = hooks.map(({ name }) => name)) {
  const groups = Object.entries(settings?.hooks ?? {}).flatMap(([key, list]) => list.map((group) => ({ key, group })));
  const problems = [];
  for (const { name, events } of hooks) {
    const owner = `hook/${name}`;
    let exactTotal = 0;
    for (const event of events) {
      const { key } = hookEvents[event];
      const exact = groups.filter((found) => found.key === key && isHookGroup(found.group, name, event)).length;
      exactTotal += exact;
      if (exact === 0) problems.push(`${settingsPath}: the ${key} group for ${owner} is missing; expected ${JSON.stringify(hookGroup(name, event))}`);
      if (exact > 1) problems.push(`${settingsPath}: the ${key} group for ${owner} is there ${exact} times; expected it once`);
    }
    // A group that runs the hook but is not one install writes differs from it.
    const running = groups.filter(({ group }) => group.hooks.some((entry) => rodeoHookOf(entry) === name)).length;
    if (running > exactTotal) problems.push(`${settingsPath}: ${owner} runs from a group that differs from the ones install writes`);
  }
  for (const { key, group } of groups) {
    for (const entry of group.hooks) {
      const name = rodeoHookOf(entry);
      if (name !== undefined && !locked.includes(name)) problems.push(`${settingsPath}: hooks.${key} runs ${JSON.stringify(entry.command)}, but no hook unit ${name} is locked`);
    }
  }
  return problems;
}

// The settings with every rodeo entry removed, each group and event key that removal left empty removed, and the groups of `hooks` added in order.
function settingsWith(settings, hooks) {
  const next = structuredClone(settings ?? {});
  for (const [key, groups] of Object.entries(next.hooks ?? {})) {
    const kept = groups.flatMap((group) => {
      const own = group.hooks.filter((entry) => rodeoHookOf(entry) === undefined);
      if (own.length === group.hooks.length) return [group];
      return own.length ? [{ ...group, hooks: own }] : [];
    });
    if (kept.length || !groups.length) next.hooks[key] = kept;
    else delete next.hooks[key];
  }
  for (const { name, events } of hooks) {
    for (const event of events) ((next.hooks ??= {})[hookEvents[event].key] ??= []).push(hookGroup(name, event));
  }
  return next;
}

// Runs one install step. A failure first undoes the changes recorded in `undo`, then is reported with the step's name.
function step(name, change, undo = []) {
  try {
    change();
  } catch (error) {
    const rollback = rewind(undo);
    throw new Invalid(`${name}: ${error.message}${rollback ? `; rollback also failed (${rollback}), so repair the consumer by hand` : ""}`);
  }
}

// Undoes the recorded changes, newest first; returns the message of the first undo that fails.
function rewind(undo) {
  try {
    for (const revert of undo.splice(0).reverse()) revert();
  } catch (error) {
    return error.message;
  }
}

// Creates the missing directories from `dir` upwards, each recorded so that a rewind removes it.
function makeDirs(dir, undo) {
  const missing = [];
  for (let current = dir; !existsSync(current); current = path.dirname(current)) missing.unshift(current);
  for (const current of missing) {
    mkdirSync(current);
    undo.push(() => rmdirSync(current));
  }
}

// Moves any previous copy at `to` aside so that a rewind can restore it.
function moveAside(to, aside, undo) {
  if (!lstatSync(to, { throwIfNoEntry: false })) return;
  mkdirSync(path.dirname(aside), { recursive: true });
  renameSync(to, aside);
  undo.push(() => renameSync(aside, to));
}

// Moves the staged copy to `to`, first moving any previous copy aside.
function replace(from, to, aside, undo) {
  makeDirs(path.dirname(to), undo);
  moveAside(to, aside, undo);
  renameSync(from, to);
  undo.push(() => rmSync(to, { recursive: true, force: true }));
}

// Puts the staged copies, the CLI, the changelog, the registry, the staged Claude Code settings and the harness links into the consumer, removes the dropped units' copies and the links
// in `removals`, then renames the lockfile in last. A failing step rewinds every earlier one, so the consumer keeps its previous copies, CLI, links and lockfile.
function place(project, staging, selected, dropped, removals) {
  const undo = [];
  const retired = path.join(staging, "retired");
  for (const unit of selected) {
    step(`install ${unitKey(unit)}`, () => replace(
      path.join(staging, unit.kind, unit.name), path.join(project, installedPath(unit)), path.join(retired, unit.kind, unit.name), undo,
    ), undo);
  }
  step(`install ${cliCopy}`, () => replace(path.join(staging, "rodeo.mjs"), path.join(project, cliCopy), path.join(retired, "rodeo.mjs"), undo), undo);
  // The installed changelog always belongs to the installed release: a source without one retires the previous copy.
  step(`install ${changelogCopy}`, () => {
    const staged = path.join(staging, "CHANGELOG.md");
    const aside = path.join(retired, "CHANGELOG.md");
    if (existsSync(staged)) replace(staged, path.join(project, changelogCopy), aside, undo);
    else moveAside(path.join(project, changelogCopy), aside, undo);
  }, undo);
  step(`install ${registryCopy}`, () => replace(path.join(staging, "registry.json"), path.join(project, registryCopy), path.join(retired, "registry.json"), undo), undo);
  const settings = path.join(staging, "settings.json");
  if (existsSync(settings)) step(`write ${settingsPath}`, () => replace(settings, path.join(project, settingsPath), path.join(retired, "settings.json"), undo), undo);
  if (usesRulesFolder(selected)) step(`create ${rulesFolder}`, () => makeDirs(path.join(project, rulesFolder), undo), undo);
  for (const wanted of linksOf(selected)) {
    if (linkStatus(project, wanted) === "ok") continue;
    const link = path.join(project, wanted.path);
    step(`link ${wanted.path}`, () => {
      makeDirs(path.dirname(link), undo);
      symlinkSync(wanted.target, link);
      undo.push(() => unlinkSync(link));
    }, undo);
  }
  for (const unit of dropped) {
    step(`drop ${unitKey(unit)}`, () => moveAside(path.join(project, installedPath(unit)), path.join(retired, unit.kind, unit.name), undo), undo);
  }
  for (const removed of removals) {
    if (linkStatus(project, removed) === "missing") continue;
    const link = path.join(project, removed.path);
    step(`unlink ${removed.path}`, () => {
      unlinkSync(link);
      undo.push(() => symlinkSync(removed.target, link));
    }, undo);
  }
  step(`write ${lockPath}`, () => renameSync(path.join(staging, "rodeo.lock"), path.join(project, lockPath)), undo);
}

// Runs `read` on the source checkout, or on a fresh clone of the release that it removes afterwards, whatever `read` did.
function withRelease(options, lock, text, read) {
  if (options.source) return read({ dir: path.resolve(options.source) });
  const fetched = fetchRelease(options, lock, text);
  try {
    return read(fetched);
  } finally {
    rmSync(fetched.dir, { recursive: true, force: true });
  }
}

function install(args) {
  const { options, names } = parseSourceOptions(args, installUsage, true);
  const project = process.cwd();
  const lock = readLock(project);
  return withRelease(options, lock, installUsage, (fetched) => installFrom(project, lock, options, names, options.source
    ? { dir: fetched.dir, release: lock?.release ?? "local", source: lock ? lock.source : null }
    : fetched));
}

// Prints a release's subjects, each with its purpose, what it achieves and its units, and marks the units the lockfile lists.
function listRelease(args) {
  const { options } = parseSourceOptions(args, listUsage, false);
  const lock = readLock(process.cwd());
  const installed = new Set((lock?.units ?? []).map(unitKey));
  return withRelease(options, lock, listUsage, ({ dir, release }) => {
    const { units, unknown, subjects } = readSourceRegistry(dir);
    const entries = [...units, ...unknown].sort((a, b) => byteOrder(a.kind, b.kind) || byteOrder(a.name, b.name));
    const line = (entry) => `  ${unitKey(entry)} ${required(entry) ? "required" : "opt-in"}${installed.has(unitKey(entry)) ? " installed" : ""}: ${entry.description ?? "no description recorded"}`;
    console.log(`release ${options.source ? "local" : release}`);
    // The registry's subject order first, then any subject it lacks in name order, as for a release without the object.
    const named = new Set(entries.map(({ subject }) => subject).filter(Boolean));
    const ordered = Object.keys(subjects ?? {}).filter((name) => named.has(name));
    for (const name of [...ordered, ...[...named].filter((name) => !ordered.includes(name)).sort(byteOrder)]) {
      const recorded = subjects?.[name];
      console.log(`${name}: ${recorded?.purpose ?? "no purpose recorded in this release"}`);
      if (recorded) console.log(`  achieves: ${recorded.achieves}`);
      for (const entry of entries.filter(({ subject }) => subject === name)) console.log(line(entry));
    }
    const loose = entries.filter(({ subject }) => !subject);
    if (loose.length) console.log("no subject:");
    for (const entry of loose) console.log(line(entry));
    return 0;
  });
}

// The text of .claude/settings.json with the groups of every hook unit in `kept`, read before any consumer change, or undefined when the file
// stays as it is: it is read only when the previous lockfile or the selection holds a hook unit, and kept when its rodeo entries already fit.
// A selected hook's events come from its source entry, which is about to be installed; any other kept hook's from its installed copy.
function hookSettings(project, sourceDir, lock, selected, kept) {
  const isHook = (unit) => unit.kind === "hook";
  if (!(lock?.units ?? []).some(isHook) && !selected.some(isHook)) return undefined;
  checkDirectories(project, settingsPath);
  const settings = readSettings(project);
  const hooks = kept.filter(isHook).map((unit) => {
    const source = selected.find((chosen) => unitKey(chosen) === unitKey(unit));
    const { events } = source ? entryDeclarations(path.join(sourceDir, source.path), kindOf("hook"), `${source.path}/HOOK.md`) : installedDeclarations(project, unit);
    return { name: unit.name, events };
  });
  if (settings === undefined ? !hooks.length : !settingsProblems(settings, hooks).length) return undefined;
  return `${JSON.stringify(settingsWith(settings, hooks), null, 2)}\n`;
}

function installFrom(project, lock, options, names, { dir: sourceDir, release, source }) {
  const registry = readSourceRegistry(sourceDir);
  const moving = Boolean(!options.source && lock && (release !== lock.release || source !== lock.source));
  const { selected, dropped } = select(names, registry, lock, { checkout: Boolean(options.source), moving });
  const touched = new Set([...selected, ...dropped].map(unitKey));
  if (moving) {
    const missing = lock.units.find((locked) => !touched.has(unitKey(locked)));
    if (missing) invalid(`${unitKey(missing)} is locked at ${lock.release}; install it too to move to ${release}`);
  }
  const entries = new Map((lock?.units ?? []).map((unit) => [unitKey(unit), unit]));
  for (const unit of dropped) entries.delete(unitKey(unit));
  for (const unit of selected) entries.set(unitKey(unit), {
    name: unit.name, kind: unit.kind, hash: unit.hash, ...(options.source && { local: true }),
  });
  const kept = [...entries.values()].sort((a, b) => byteOrder(a.kind, b.kind) || byteOrder(a.name, b.name));
  // The rules link goes with the last rule or extension an install drops; the project's own rules stay in the rules folder.
  const unlinkRules = usesRulesFolder(dropped) && !usesRulesFolder(kept) && linkStatus(project, rulesLink) !== "missing";
  const removals = [...dropped.flatMap(harnessLinks), ...(unlinkRules ? [rulesLink] : [])];
  const cliSource = path.join(sourceDir, "cli/rodeo.mjs");
  if (!existsSync(cliSource)) invalid(`${cliSource}: the source has no CLI to copy`);
  const writes = [...selected.map(installedPath), ...linksOf(selected).map(({ path: from }) => from), cliCopy, registryCopy, lockPath];
  for (const file of [...writes, ...dropped.map(installedPath), ...removals.map(({ path: from }) => from)]) checkDirectories(project, file);
  if (usesRulesFolder(selected)) checkLink(project, rulesLink);
  for (const wanted of [...selected.flatMap(harnessLinks), ...removals]) checkLink(project, wanted);
  for (const unit of selected) {
    step(`check ${unitKey(unit)}`, () => checkHash(unit, path.join(sourceDir, unit.path), sourceDir, "source"));
  }
  const settingsText = hookSettings(project, sourceDir, lock, selected, kept);

  const agents = path.join(project, ".agents");
  const agentsExisted = existsSync(agents);
  mkdirSync(agents, { recursive: true });
  const staging = mkdtempSync(path.join(agents, ".staging-"));
  try {
    for (const unit of selected) {
      const staged = path.join(staging, unit.kind, unit.name);
      step(`stage ${unitKey(unit)}`, () => {
        copyUnit(path.join(sourceDir, unit.path), staged);
        checkHash(unit, staged, staging, "staged copy");
      });
    }
    step("stage the CLI", () => copyFileSync(cliSource, path.join(staging, "rodeo.mjs")));
    const cli = `sha256:${sha256(readFileSync(path.join(staging, "rodeo.mjs")))}`;
    const changelogSource = path.join(sourceDir, "CHANGELOG.md");
    if (existsSync(changelogSource)) step("stage the changelog", () => copyFileSync(changelogSource, path.join(staging, "CHANGELOG.md")));
    // check reads the subject order from this copy, offline; the lockfile does not record it.
    step("stage the registry", () => copyFileSync(path.join(sourceDir, "registry.json"), path.join(staging, "registry.json")));

    if (settingsText !== undefined) step("stage the Claude Code settings", () => writeFileSync(path.join(staging, "settings.json"), settingsText));
    const next = { source, release, cli, units: kept };
    step("stage the lockfile", () => writeFileSync(path.join(staging, "rodeo.lock"), `${JSON.stringify(next, null, 2)}\n`));
    place(project, staging, selected, dropped, removals);
  } finally {
    step("remove the install staging folder", () => rmSync(staging, { recursive: true, force: true }));
    if (!agentsExisted && readdirSync(agents).length === 0) rmdirSync(agents);
  }
  for (const unit of selected) console.log(`Installed ${unitKey(unit)}.`);
  for (const unit of dropped) console.log(`Dropped ${unitKey(unit)}: not in ${release}.`);
  return 0;
}

function requireLock(project) {
  return readLock(project) ?? invalid(`${lockPath}: missing; install units first`);
}

// Prints what the newest release says about the locked units. A remote that cannot be read is a notice, never a failure.
function printReport(lock, cache) {
  const local = lock.units.filter((unit) => unit.local);
  const released = lock.units.filter((unit) => !unit.local);
  try {
    if (lock.source === null) invalid("the lockfile names no source to check");
    const tag = selectTag(lock.source);
    const dir = cloneRelease(lock.source, tag, cache);
    try {
      const { units, unknown } = readSourceRegistry(dir);
      const newest = new Map(units.map((unit) => [unitKey(unit), unit]));
      console.log(`Newest release: ${tag}`);
      const changes = released.flatMap((unit) => {
        const current = newest.get(unitKey(unit));
        if (!current) return [`${unitKey(unit)}: no longer in ${tag}`];
        return current.hash === unit.hash ? [] : [`${unitKey(unit)}: changed in ${tag}`];
      });
      for (const change of changes) console.log(change);
      if (!changes.length) console.log(`Every ${local.length ? "other " : ""}installed unit matches the newest release.`);
      // A required unit of a known kind that joined a subject the project already uses; nothing installs it.
      const inUse = new Set(lock.units.map((unit) => newest.get(unitKey(unit))?.subject).filter(Boolean));
      const locked = new Set(lock.units.map(unitKey));
      for (const unit of units) {
        if (inUse.has(unit.subject) && required(unit) && !locked.has(unitKey(unit))) {
          console.log(`${unitKey(unit)}: not installed; ${tag} puts it in subject ${unit.subject}, which has installed units.`);
        }
      }
      if (unknown.length) {
        const kinds = [...new Set(unknown.map(({ kind }) => kind))].sort(byteOrder).join(", ");
        console.log(`${tag} lists ${unknown.length} ${unknown.length === 1 ? "entry" : "entries"} of a kind this CLI does not know (${kinds}); update the installed CLI.`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    console.log(`Could not check for newer releases: ${error.message}`);
  }
  for (const unit of local) console.log(`${unitKey(unit)}: unreleased local install`);
}

// What the entry file of the unit folder `dir` declares, under the registry's declaration rules.
function entryDeclarations(dir, kind, display) {
  const entry = path.join(dir, kind.entry);
  if (!lstatIfPresent(entry)?.isFile()) invalid(`${display}: missing`);
  return declarations(display, dir, kind, entryFields(kind, read(entry), display).metadata);
}

// The slots, check scripts and events an installed unit's entry file declares.
function installedDeclarations(project, unit) {
  const kind = kindOf(unit.kind);
  return entryDeclarations(path.join(project, installedPath(unit)), kind, `${installedPath(unit)}/${kind.entry}`);
}

function linkProblems(project, links, owner) {
  return links.flatMap((wanted) => {
    const status = linkStatus(project, wanted);
    if (status === "ok") return [];
    return [`${wanted.path}: the link for ${owner} is ${status === "missing" ? "missing" : "not a symbolic link to its target"}; expected a link to ${wanted.target}`];
  });
}

// Every way the installation differs from its lockfile, offline, one line each, and what each readable unit declares.
function inspectInstallation(project, lock) {
  const problems = [];
  const declared = [];
  const cli = path.join(project, cliCopy);
  if (!lstatIfPresent(cli)?.isFile()) problems.push(`${cliCopy}: the installed CLI is missing`);
  else if (`sha256:${sha256(readFileSync(cli))}` !== lock.cli) problems.push(`${cliCopy}: the installed CLI does not match the lockfile's cli hash`);
  for (const unit of lock.units) {
    const copy = path.join(project, installedPath(unit));
    if (!lstatIfPresent(copy)?.isDirectory()) {
      problems.push(`${installedPath(unit)}: ${unitKey(unit)} is missing`);
    } else {
      try {
        const hash = manifest(copy, project);
        if (hash !== unit.hash) problems.push(`${installedPath(unit)}: ${unitKey(unit)} hashes to ${hash} but the lockfile says ${unit.hash}`);
        declared.push({ unit, ...installedDeclarations(project, unit) });
      } catch (error) {
        if (!(error instanceof Invalid)) throw error;
        problems.push(`${installedPath(unit)}: ${unitKey(unit)}: ${error.message}`);
      }
    }
    problems.push(...linkProblems(project, harnessLinks(unit), unitKey(unit)));
  }
  if (usesRulesFolder(lock.units)) problems.push(...linkProblems(project, [rulesLink], "the rules folder"));
  problems.push(...hookSettingsProblems(project, lock, declared));
  const rules = lock.units.filter((unit) => unit.kind === "rule");
  const loaded = lock.units.some((unit) => unit.kind === "extension" && unit.name === "rules-loader");
  if (rules.length && !loaded && lstatIfPresent(path.join(project, ".pi"))?.isDirectory()) {
    problems.push(`${lockPath}: install extension/rules-loader; this project has a .pi/ folder and pi loads no rule without it, so it ignores ${rules.map(unitKey).join(", ")}`);
  }
  return { problems, declared };
}

// The settings problems of the locked hook units, whose events come from their readable installed copies. Without a locked hook, a settings
// file that cannot be read is the project's own business; one that can is still checked for rodeo entries of hooks nobody locked.
function hookSettingsProblems(project, lock, declared) {
  const locked = lock.units.filter((unit) => unit.kind === "hook").map(({ name }) => name);
  const hooks = declared.filter(({ unit }) => unit.kind === "hook").map(({ unit, events }) => ({ name: unit.name, events }));
  let settings;
  try {
    settings = readSettings(project);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    return locked.length ? [error.message] : [];
  }
  if (settings === undefined && locked.length) return [`${settingsPath}: missing, but the lockfile holds ${locked.map((name) => `hook/${name}`).join(", ")}; run node ${cliCopy} install`];
  return settingsProblems(settings, hooks, locked);
}

// The subjects object of the registry copy install placed, in the release's subject order.
function registrySubjects(project) {
  const file = path.join(project, registryCopy);
  const fix = `run node ${cliCopy} install`;
  if (!lstatIfPresent(file)?.isFile()) invalid(`${registryCopy}: missing; ${fix}`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    invalid(`${registryCopy}: not valid JSON (${error.message}); ${fix}`);
  }
  if (!isObject(parsed) || !isObject(parsed.subjects)) invalid(`${registryCopy}: has no subjects object; ${fix}`);
  return parsed.subjects;
}

const contractHeading = "## Project contract";

// The rows of the consumer's contract table with a non-empty second cell, as slot to location.
function contractRows(project) {
  const file = path.join(project, "AGENTS.md");
  if (!existsSync(file)) invalid("AGENTS.md: missing, but an installed unit declares a slot");
  const lines = read(file).split("\n");
  const start = lines.findIndex((line) => line.trimEnd() === contractHeading);
  if (start < 0) invalid(`AGENTS.md: has no ${contractHeading} section`);
  const rows = new Map();
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (!line.trimStart().startsWith("|")) continue;
    const [slot, location] = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    if (location) rows.set(slot, location);
  }
  return rows;
}

// A contract location without one pair of surrounding backticks.
const unquoted = (location) => location.replace(/^`(.*)`$/, "$1");

// A declared slot must be a row of the contract table, and the rules folder row, wherever it is, must name the fixed folder.
function contractProblems(project, declared) {
  const needed = declared.flatMap(({ unit, slots }) => slots.map((slot) => ({ unit, slot })));
  let rows;
  try {
    rows = contractRows(project);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    return needed.length ? [error.message] : [];
  }
  const problems = needed.filter(({ slot }) => !rows.has(slot))
    .map(({ unit, slot }) => `AGENTS.md: slot ${JSON.stringify(slot)}, declared by ${unitKey(unit)}, is not mapped in the ${contractHeading} table`);
  const rulesRow = rows.has("rules folder") ? unquoted(rows.get("rules folder")) : undefined;
  if (rulesRow !== undefined && rulesRow !== `${rulesFolder}/`) {
    problems.push(`AGENTS.md: the "rules folder" row names ${rows.get("rules folder")}, but rules live in ${rulesFolder}/`);
  }
  return problems;
}

// The commands of the declared setups whose file or slot location does not exist yet, in the registry copy's subject order
// and the lockfile's order within a subject, and a problem for each pending setup whose subject that order lacks.
function pendingSetups(project, declared, subjects) {
  let rows;
  try {
    rows = contractRows(project);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    rows = new Map();
  }
  const ran = ({ file, slot }) => {
    const location = file ?? (rows.has(slot) ? unquoted(rows.get(slot)) : undefined);
    return location !== undefined && existsSync(path.join(project, location));
  };
  const pending = declared.filter(({ setup }) => setup && !ran(setup));
  const order = Object.keys(subjects);
  const problems = pending.filter(({ subject }) => !order.includes(subject))
    .map(({ unit, subject }) => `${registryCopy}: ${unitKey(unit)} names subject ${JSON.stringify(subject)}, which the copy's subjects lack; run node ${cliCopy} install`);
  const commands = pending.map((entry, index) => ({ entry, index }))
    .sort((a, b) => order.indexOf(a.entry.subject) - order.indexOf(b.entry.subject) || a.index - b.index)
    .map(({ entry }) => entry.setup.command);
  return { commands, problems };
}

const versionIn = (text) => text.match(/\d+\.\d+\.\d+/)?.[0].split(".").map(Number);
const compareVersions = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

// Runs `openspec --version` once, only when an installed schema declares a minimum; one problem per schema the result does not meet.
function openspecProblems(declared) {
  const needing = declared.filter(({ minimumOpenspec }) => minimumOpenspec);
  if (!needing.length) return [];
  const result = spawnSync("openspec", ["--version"], { encoding: "utf8" });
  if (result.error && result.error.code !== "ENOENT") throw result.error;
  const text = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  const failure = result.error ? "openspec was not found on PATH"
    : result.status !== 0 ? `\`openspec --version\` exited with status ${result.status}: ${JSON.stringify(text)}`
    : undefined;
  const found = failure ? undefined : versionIn(text);
  const got = failure ?? (found ? `openspec is ${found.join(".")}` : `\`openspec --version\` printed ${JSON.stringify(text)}, no <major>.<minor>.<patch> version`);
  return needing.filter(({ minimumOpenspec }) => !found || compareVersions(found, versionIn(minimumOpenspec)) < 0)
    .map(({ unit, minimumOpenspec }) => `${installedPath(unit)}/${kindOf(unit.kind).entry}: ${unitKey(unit)} needs OpenSpec ${minimumOpenspec} or later, but ${got}`);
}

const lineCap = 150;
const alwaysOnWarning = 600;

const lineCount = (text) => text.split("\n").length - (text.endsWith("\n") || text === "" ? 1 : 0);

// The .md files under a folder, recursively, as paths relative to the project. Links are not followed.
function markdownFiles(project, folder) {
  const found = [];
  const walk = (relative) => {
    for (const dirent of readdirSync(path.join(project, relative), { withFileTypes: true })) {
      const child = path.join(relative, dirent.name);
      if (dirent.isDirectory()) walk(child);
      else if (dirent.isFile() && dirent.name.endsWith(".md")) found.push(child);
    }
  };
  if (lstatIfPresent(path.join(project, folder))?.isDirectory()) walk(folder);
  return found.sort(byteOrder);
}

// Caps AGENTS.md and every rule file, and totals the lines that load on every run: AGENTS.md and the always-on rules.
function lineProblems(project) {
  const problems = [];
  let alwaysOn = 0;
  const files = [...(existsSync(path.join(project, "AGENTS.md")) ? ["AGENTS.md"] : []), ...markdownFiles(project, rulesFolder)];
  for (const file of files) {
    const text = read(path.join(project, file));
    const lines = lineCount(text);
    if (lines > lineCap) problems.push(`${file}: ${lines} lines, over the ${lineCap}-line cap`);
    if (file === "AGENTS.md") {
      alwaysOn += lines;
      continue;
    }
    try {
      if (text.split("\n", 1)[0] === "---" && entryFields(kindOf("rule"), text, file).paths) continue;
    } catch (error) {
      if (!(error instanceof Invalid)) throw error;
      problems.push(error.message);
      continue;
    }
    alwaysOn += lines;
  }
  return { problems, alwaysOn };
}

// Runs every declared script, in lockfile order and then declared order, whatever the earlier ones did; returns how many failed.
function runScripts(project, declared) {
  let failed = 0;
  for (const { unit, enforcement } of declared) {
    for (const file of enforcement) {
      const script = path.join(installedPath(unit), file);
      const result = spawnSync(process.execPath, [path.join(project, script)], { cwd: project, stdio: "inherit" });
      if (result.error) throw result.error;
      if (result.status !== 0) {
        failed++;
        console.error(`${script}: ${unitKey(unit)} script ${result.signal ? `was killed by ${result.signal}` : `exited with status ${result.status}`}`);
      }
    }
  }
  return failed;
}

function check(args) {
  const { options } = parseArgs(args, ["--cache"], checkUsage, false);
  const project = process.cwd();
  const lock = requireLock(project);
  const { problems, declared } = inspectInstallation(project, lock);
  let setups = [];
  try {
    const pending = pendingSetups(project, declared, registrySubjects(project));
    problems.push(...pending.problems);
    if (!pending.problems.length) setups = pending.commands;
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    problems.push(error.message);
  }
  // The last line of stdout, whatever the earlier steps found; it never changes the exit status.
  const nameSetups = () => {
    if (setups.length) console.log(`Setups not run yet, in this order: ${setups.join(", ")}`);
  };
  problems.push(...contractProblems(project, declared));
  problems.push(...openspecProblems(declared));
  const lines = lineProblems(project);
  problems.push(...lines.problems);
  if (lines.alwaysOn > alwaysOnWarning) {
    console.error(`warning: AGENTS.md and the always-on rules total ${lines.alwaysOn} lines, over ${alwaysOnWarning}`);
  }
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    console.error(`rodeo check: ${problems.length} problem${problems.length === 1 ? "" : "s"} found.`);
    nameSetups();
    return 1;
  }
  const failed = runScripts(project, declared);
  printReport(lock, options.cache);
  nameSetups();
  return failed ? 1 : 0;
}

function outdated(args) {
  const { options } = parseArgs(args, ["--cache"], outdatedUsage, false);
  printReport(requireLock(process.cwd()), options.cache);
  return 0;
}

// The contract event of a Claude Code hook input and the handler's input for it; the input is undefined for an edit of a file outside the project.
// A Stop input is the stop event whatever else it holds: its stop_hook_active is ignored, so a failing stop blocks every time.
// A PreToolUse input on Bash is the commit event without its command being read: the group's `if` is what limits it to `git commit`.
function contractEvent(project, input) {
  if (!isObject(input)) invalid(`the hook input must be a JSON object; ${hookUsage}`);
  const event = Object.keys(hookEvents).find((name) => hookEvents[name].key === input.hook_event_name);
  if (event === undefined) {
    const keys = Object.values(hookEvents).map(({ key }) => key).join(" and ");
    invalid(`the hook input's hook_event_name is ${JSON.stringify(input.hook_event_name)}, but the hook contract handles only ${keys}`);
  }
  if (event === "stop") return { event, input: { event, root: project } };
  if (event === "commit") {
    const command = isObject(input.tool_input) ? input.tool_input.command : undefined;
    if (input.tool_name !== hookEvents.commit.matcher || typeof command !== "string") {
      invalid(`the ${hookEvents.commit.key} input's tool_name is ${JSON.stringify(input.tool_name)} and its tool_input.command ${JSON.stringify(command)}; the commit event needs Bash and a string command`);
    }
    return { event, input: { event, root: project } };
  }
  const file = isObject(input.tool_input) ? input.tool_input.file_path : undefined;
  if (typeof file !== "string" || !path.isAbsolute(file)) {
    invalid(`the ${hookEvents.edit.key} input's tool_input.file_path is ${JSON.stringify(file)}, not an absolute path`);
  }
  const relative = path.relative(project, existsSync(file) ? realpathSync(file) : file);
  if (relative === "" || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return { event, input: undefined };
  return { event, input: { event, root: project, file: relative.split(path.sep).join("/") } };
}

// The handler's verdict for `event`, or a failure naming the hook unit and what it returned. Warn is a verdict of the edit event only.
function verdictOf(owner, event, verdict) {
  const shown = JSON.stringify(verdict) ?? String(verdict);
  const pass = isObject(verdict) && verdict.verdict === "pass" && Object.keys(verdict).length === 1;
  const messaged = (name) => isObject(verdict) && verdict.verdict === name && Object.keys(verdict).length === 2
    && typeof verdict.message === "string" && verdict.message !== "";
  const warns = event === "edit";
  if (!pass && !messaged("block") && !(warns && messaged("warn"))) {
    const allowed = ['{"verdict":"pass"}', '{"verdict":"block","message":"<non-empty>"}', ...(warns ? ['{"verdict":"warn","message":"<non-empty>"}'] : [])];
    invalid(`${owner}: invalid verdict ${shown} for the ${event} event; a handler returns ${allowed.join(" or ")}`);
  }
  return verdict;
}

// Claude Code's adapter of the hook contract. Every failure exits 2, which Claude Code returns to the agent: exit 1 would let the edit, the turn end or the commit stand unjudged.
async function hook(args) {
  try {
    if (args.length !== 1 || args[0].startsWith("--")) invalid(`expected one hook name, got ${JSON.stringify(args)}; ${hookUsage}`);
    const [name] = args;
    const owner = `hook/${name}`;
    const self = fileURLToPath(import.meta.url);
    const project = path.dirname(path.dirname(path.dirname(self)));
    if (self !== path.join(project, cliCopy)) invalid(`${self} is not an installed ${cliCopy}; the hook subcommand runs only from a consumer's installed copy`);
    const unit = requireLock(project).units.find((locked) => locked.kind === "hook" && locked.name === name);
    if (!unit) invalid(`${owner} is not a locked hook unit of ${lockPath}`);
    let input;
    try {
      input = JSON.parse(readFileSync(0, "utf8"));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      invalid(`the hook input on stdin is not JSON (${error.message})`);
    }
    const { event, input: handlerInput } = contractEvent(project, input);
    const { events } = installedDeclarations(project, unit);
    if (!events.includes(event)) invalid(`${owner} declares the events ${events.join(", ")}, not the ${event} event of this ${hookEvents[event].key} input`);
    if (handlerInput === undefined) return 0;
    const handlerFile = path.join(project, installedPath(unit), "index.js");
    let handler;
    try {
      handler = (await import(pathToFileURL(handlerFile).href)).default;
    } catch (error) {
      invalid(`${owner}: cannot import ${path.relative(project, handlerFile)} (${error.message})`);
    }
    if (typeof handler !== "function") invalid(`${owner}: ${path.relative(project, handlerFile)} has no default export function`);
    let verdict;
    try {
      verdict = await handler(handlerInput);
    } catch (error) {
      invalid(`${owner}: the handler failed: ${error?.stack ?? error}`);
    }
    const { verdict: kind, message } = verdictOf(owner, event, verdict);
    if (kind === "pass") return 0;
    // A PostToolUse hook reaches the agent without blocking only through the additional context of a JSON object on stdout with exit 0.
    if (kind === "warn") {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: hookEvents.edit.key, additionalContext: message } }));
      return 0;
    }
    console.error(message);
    return 2;
  } catch (error) {
    console.error(`rodeo hook: ${error instanceof Invalid ? error.message : error?.stack ?? error}`);
    return 2;
  }
}

const subcommands = { registry, sanitize, install, list: listRelease, outdated, check, hook };
const [subcommand, ...args] = process.argv.slice(2);
try {
  if (!Object.hasOwn(subcommands, subcommand ?? "")) {
    throw new Usage(`unknown or missing subcommand ${JSON.stringify(subcommand ?? null)}; ${usage}`);
  }
  process.exitCode = await subcommands[subcommand](args);
} catch (error) {
  // A system error names its call and path; anything else is a bug and keeps its stack.
  if (!(error instanceof Invalid || error instanceof Usage || error.syscall)) throw error;
  console.error(error.message);
  process.exitCode = error instanceof Usage ? 2 : 1;
}
