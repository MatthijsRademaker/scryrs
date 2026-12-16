import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

// The project is the working directory, as `rodeo check` runs shipped scripts; never the script location.
const root = process.cwd();
const display = (file) => path.relative(root, file) || ".";
const fail = (message) => { throw new Error(message); };
const at = (file, line) => `${display(file)}${line ? `:${line}` : ""}`;

function read(file) {
  try {
    return readFileSync(file, "utf8").replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  } catch (error) {
    fail(`${display(file)}: cannot read source (${error.code})`);
  }
}

function invocation(args) {
  const usage = "usage: node check-epic-links.mjs [--change <open-change-id>]";
  if (args.length === 0) return {};
  if (args.length === 2 && args[0] === "--change" && /^e\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(args[1])) {
    return { change: args[1] };
  }
  fail(`invalid invocation ${JSON.stringify(args)}; accepts no arguments or one --change <open-change-id>; ${usage}`);
}

// This is a bounded semantic-field reader, not a general Markdown validator.
// Preserve source line numbers while removing fenced examples from consideration.
function markdownLines(text) {
  let fence;
  return text.split("\n").map((text, index) => {
    const marker = text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      return { text: "", line: index + 1 };
    }
    if (marker) {
      fence = marker[1];
      return { text: "", line: index + 1 };
    }
    return { text, line: index + 1 };
  });
}

function sections(lines, name) {
  return lines.flatMap(({ text }, index) => text === `## ${name}` ? [index] : []).map((start) => {
    let end = start + 1;
    while (end < lines.length && !/^#{1,2} /.test(lines[end].text)) end++;
    return lines.slice(start + 1, end);
  });
}

function section(file, lines, name) {
  const found = sections(lines, name);
  if (found.length !== 1) fail(`${display(file)}: expected exactly one ## ${name} section; found ${found.length}`);
  return found[0];
}

// Each slot resolves to an existing folder or file; a missing vision file is a missing vision page.
const slotKinds = { epics: "folder", decisions: "folder", roadmap: "file", vision: "file" };

function contractSlots() {
  const file = path.join(root, "AGENTS.md");
  const lines = section(file, markdownLines(read(file)), "Project contract");
  return Object.fromEntries(Object.entries(slotKinds).map(([slot, kind]) => {
    const rows = lines.flatMap(({ text }) => {
      const cells = text.match(/^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*$/);
      return cells?.[1] === slot ? [cells[2].trim()] : [];
    });
    if (rows.length !== 1) fail(`${display(file)}: slot ${slot} must have exactly one ${kind} mapping; found ${rows.length}`);
    const location = rows[0].replace(/^`([^`]+)`$/, "$1");
    if (!location || /[:#?`\n]/.test(location)) fail(`${display(file)}: unresolved slot ${slot}: ${rows[0]}`);
    const target = path.resolve(root, location);
    if (slot === "vision" && !existsSync(target)) fail(`${display(file)}: slot vision: vision page ${location} does not exist`);
    try {
      const stat = statSync(target);
      if (kind === "folder" ? stat.isDirectory() : stat.isFile()) return [slot, realpathSync(target)];
    } catch { /* Report the contract source, not an incidental filesystem stack. */ }
    fail(`${display(file)}: unresolved slot ${slot}: ${location} is not a source ${kind}`);
  }));
}

function sourceFiles(folder) {
  const files = [];
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(file));
    else if (entry.name.endsWith(".md") && entry.name !== "index.md") files.push(file);
  }
  return files;
}

function epicsIn(folder) {
  const epics = new Map();
  for (const file of sourceFiles(folder)) {
    const lines = markdownLines(read(file));
    const headings = lines.filter(({ text }) => /^# /.test(text));
    const id = headings.length === 1 && headings[0].text.match(/^# (e\d+) — .+$/)?.[1];
    if (!id) fail(`${display(file)}: expected one epic page heading with an epic ID (# e01 — title)`);
    if (epics.has(id)) fail(`${display(file)}: duplicate epic ID ${id}; also in ${display(epics.get(id).file)}`);
    epics.set(id, { id, file, lines });
  }
  return epics;
}

// Only these scalar metadata fields are interpreted; other metadata and
// decision bodies are not policy inputs.
const metadataFields = {
  epic: { required: true, valid: (value) => /^e\d+$/.test(value) },
  status: { required: true, valid: (value) => ["active", "superseded"].includes(value) },
  supersedes: { required: false, valid: (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) },
};

function metadata(file) {
  const lines = read(file).split("\n");
  const end = lines.indexOf("---", 1);
  if (lines[0] !== "---" || end < 0) fail(`${display(file)}: missing or unclosed decision frontmatter`);
  return Object.fromEntries(Object.entries(metadataFields).flatMap(([field, { required, valid }]) => {
    const values = lines.slice(1, end).flatMap((line) => {
      const match = line.match(new RegExp(`^${field}:\\s*(.*)$`));
      return match ? [match[1].trim()] : [];
    });
    if (!required && !values.length) return [];
    if (values.length !== 1) fail(`${display(file)}: frontmatter ${field} must occur ${required ? "exactly" : "at most"} once; found ${values.length}`);
    const raw = values[0];
    let value;
    const double = raw.match(/^("(?:[^"\\]|\\.)*")(?:\s+#.*)?$/);
    const single = raw.match(/^'((?:[^']|'')*)'(?:\s+#.*)?$/);
    const plain = raw.match(/^([a-zA-Z0-9_-]+)(?:\s+#.*)?$/);
    if (double) {
      try { value = JSON.parse(double[1]); } catch { /* Invalid scalar below. */ }
    } else if (single) value = single[1].replaceAll("''", "'");
    else if (plain) value = plain[1];
    if (!value || !valid(value)) fail(`${display(file)}: invalid frontmatter ${field}: ${raw || "(empty)"}`);
    return [[field, value]];
  }));
}

function decisionsIn(folder, epics) {
  const decisions = new Map();
  for (const file of sourceFiles(folder)) {
    const slug = path.basename(file, ".md");
    const fields = metadata(file);
    if (!epics.has(fields.epic)) fail(`${display(file)}: decision ${slug} names nonexistent owning epic ${fields.epic}`);
    if (decisions.has(slug)) fail(`${display(file)}: duplicate decision slug ${slug}; also in ${display(decisions.get(slug).file)}`);
    decisions.set(slug, { slug, file, ...fields });
  }
  for (const decision of decisions.values()) {
    if (decision.supersedes && !decisions.has(decision.supersedes)) {
      fail(`${display(decision.file)}: supersedes ${decision.supersedes} names no decision source`);
    }
  }
  return decisions;
}

function sourceTarget(where, file, target, folder, records) {
  const location = `${where}: target ${target}`;
  if (!target.endsWith(".md") || path.isAbsolute(target) || /[:#?\\\s]/.test(target)) {
    fail(`${location} must be an inline relative source-Markdown link`);
  }
  const resolved = path.resolve(path.dirname(file), target);
  let real;
  try { real = realpathSync(resolved); } catch { fail(`${location} does not exist`); }
  const relative = path.relative(folder, real);
  if (relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative) || !records.has(real)) {
    fail(`${location} is not a record in the mapped source slot (section index.md pages are excluded)`);
  }
  return records.get(real);
}

function decisionEntries(file, lines, folder, decisions) {
  const records = new Map([...decisions.values()].map((decision) => [realpathSync(decision.file), decision]));
  const entries = [];
  for (const entry of section(file, lines, "Decisions")) {
    // Incidental prose does not count; list-shaped unsupported fields must fail.
    if (!/^\s*(?:[-+*]|\d+[.)])\s+/.test(entry.text)) continue;
    const match = entry.text.match(/^- \[([a-z0-9]+(?:-[a-z0-9]+)*)\]\(([^()]+)\)(?::.*)?$/);
    if (!match) fail(`${at(file, entry.line)}: unsupported Decisions entry: ${entry.text}`);
    const [, slug, target] = match;
    const decision = sourceTarget(at(file, entry.line), file, target, folder, records);
    if (slug !== decision.slug) fail(`${at(file, entry.line)}: decision label ${slug} disagrees with target slug ${decision.slug}`);
    if (entries.some((item) => item.slug === slug)) fail(`${at(file, entry.line)}: duplicate decision entry ${slug}`);
    entries.push({ ...decision, line: entry.line });
  }
  return entries;
}

function globalIndexes(epics, decisions, folder) {
  const indexed = new Set();
  for (const epic of epics.values()) {
    const entries = decisionEntries(epic.file, epic.lines, folder, decisions);
    for (const decision of entries) {
      if (decision.epic !== epic.id) fail(`${at(epic.file, decision.line)}: decision ${decision.slug} belongs to ${decision.epic}, not ${epic.id}`);
      indexed.add(decision.slug);
    }
  }
  for (const decision of decisions.values()) {
    if (!indexed.has(decision.slug)) {
      fail(`${display(epics.get(decision.epic).file)}: owning ## Decisions index must list ${decision.slug} exactly once (${display(decision.file)})`);
    }
  }
}

// Roadmap rows are the body rows of pipe tables outside fenced blocks. Only a
// row's first cell is read: it links its one epic page inline.
function roadmapRows(file) {
  const lines = markdownLines(read(file));
  const delimiter = /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/;
  const rows = [];
  for (let index = 1; index < lines.length; index++) {
    if (!delimiter.test(lines[index].text) || !lines[index - 1].text.trimStart().startsWith("|")) continue;
    while (lines[index + 1]?.text.trimStart().startsWith("|")) {
      const { text, line } = lines[++index];
      rows.push({ line, cell: text.trim().slice(1).split(/(?<!\\)\|/)[0].trim() });
    }
  }
  return rows;
}

function checkRoadmap(file, folder, epics) {
  const records = new Map([...epics.values()].map((epic) => [realpathSync(epic.file), epic]));
  const placed = new Map([...epics.values()].map((epic) => [epic, []]));
  for (const { line, cell } of roadmapRows(file)) {
    const where = `${at(file, line)}: roadmap cell ${cell}`;
    if (/\]\[|<[a-z][a-z0-9+.-]*:/i.test(cell)) fail(`${where} uses an unsupported link form; link one epic page inline`);
    const links = [...cell.matchAll(/\[[^\]]*\]\(([^()]*)\)/g)];
    if (links.length !== 1) fail(`${where} holds ${links.length ? `${links.length} links` : "no link"}; the first cell links exactly one epic page`);
    placed.get(sourceTarget(where, file, links[0][1], folder, records)).push(line);
  }
  for (const [epic, lines] of placed) {
    if (lines.length !== 1) {
      fail(`${display(epic.file)}: epic page is on ${lines.length} roadmap rows of ${display(file)}${lines.length ? ` (lines ${lines.join(", ")})` : ""}; it needs exactly one`);
    }
  }
}

function parentEpic(file, lines, folder, epics, change) {
  const fields = lines.filter(({ text }) => /^\s*(?:[-+*]|\d+[.)])\s+(?:\*\*)?Epic(?:\*\*)?:/.test(text));
  if (fields.length !== 1) fail(`${display(file)}: expected exactly one Epic parent field; found ${fields.length}`);
  const entry = fields[0];
  // Trailing explanatory prose is not another semantic field (the bootstrap
  // artifact already uses it); the source link and its identity stay explicit.
  const match = entry.text.match(/^- \*\*Epic:\*\* \[(e\d+) — [^\]]+\]\(([^()]+)\)(?:[,\s].*)?$/);
  if (!match) fail(`${at(file, entry.line)}: unsupported Epic parent field; require an inline relative source link: ${entry.text}`);
  const [, label, target] = match;
  const records = new Map([...epics.values()].map((epic) => [realpathSync(epic.file), epic]));
  const epic = sourceTarget(at(file, entry.line), file, target, folder, records);
  const prefix = change.split("-")[0];
  if (label !== epic.id || prefix !== epic.id) {
    fail(`${at(file, entry.line)}: parent label ${label}, epic heading ${epic.id} (${display(epic.file)}) and change prefix ${prefix} must agree`);
  }
  return epic;
}

// The change IDs listed in a Changes section. Every epic's listing is checked on
// every run, so an epic page fails on its own before any change is opened.
function listedChanges(file, lines) {
  const entries = [];
  for (const entry of lines) {
    // Only ID-keyed list items are semantic listings. Recognize common inline
    // Markdown wrappers so malformed duplicate IDs fail, while guidance bullets
    // in subsections remain prose rather than change entries.
    const item = entry.text.match(/^\s*(?:[-+*]|\d+[.)])\s+(.+)$/);
    if (!item || !/^(?:[`*_~]|\[)*e\d+-/.test(item[1])) continue;
    const match = entry.text.match(/^\d+\. `(e\d+-[a-z0-9]+(?:-[a-z0-9]+)*)`(?::.*)?$/);
    if (!match) fail(`${at(file, entry.line)}: unsupported Changes listing: ${entry.text}`);
    entries.push(match[1]);
  }
  return entries;
}

// An epic may have no Changes section until its first change is planned.
function checkListings(epics) {
  for (const epic of epics.values()) listedChanges(epic.file, sections(epic.lines, "Changes").flat());
}

function changeListing(epic, change) {
  const count = listedChanges(epic.file, section(epic.file, epic.lines, "Changes")).filter((id) => id === change).length;
  if (count !== 1) fail(`${display(epic.file)}: ordered ## Changes list must include ${change} exactly once; found ${count}`);
}

// A living requirement holds at any later commit, so the requirement blocks
// (scenarios included) of an open delta or a living spec may not refer to a
// change, commit or date; their Decisions lines are citations, not wording.
const changeRelative = [
  /\bthis\s+change\b/i,
  /\be\d{2}-\d{2}\b/,
  /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/i,
  /\b\d{4}-\d{2}-\d{2}\b/,
];

// A requirement's Decisions line cites decisions by backticked slug; each must
// have an active source. Prose outside backticks on the line is not a citation.
const citedOn = (text) => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]);

function checkCitations(file, line, text, decisions) {
  for (const slug of citedOn(text)) {
    const decision = decisions.get(slug);
    if (!decision) fail(`${at(file, line)}: cited decision ${slug} is missing from the decisions slot`);
    if (decision.status !== "active") fail(`${at(file, line)}: cited decision ${slug} is ${decision.status}; source ${display(decision.file)}`);
  }
}

// Each line of a requirement block, scenarios included, in the spec files under folder.
function* requirementLines(folder) {
  if (!existsSync(folder)) return;
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(entry.parentPath, entry.name)).sort();
  for (const file of files) {
    let inRequirement = false;
    for (const { text, line } of markdownLines(read(file))) {
      if (/^#{1,3} /.test(text)) inRequirement = text.startsWith("### Requirement:");
      if (inRequirement) yield { file, text, line };
    }
  }
}

function checkRequirements(folder, decisions) {
  for (const { file, text, line } of requirementLines(folder)) {
    if (text.startsWith("Decisions:")) {
      checkCitations(file, line, text, decisions);
      continue;
    }
    const wording = changeRelative.map((pattern) => text.match(pattern)?.[0]).find(Boolean);
    if (wording) fail(`${at(file, line)}: change-relative wording "${wording}" in a requirement; state only what holds at any later commit`);
  }
}

function checkChange(change, folders, epics, decisions) {
  const file = path.join(root, "openspec/changes", change, "epic.md");
  const lines = markdownLines(read(file));
  const epic = parentEpic(file, lines, folders.epics, epics, change);
  const citations = decisionEntries(file, lines, folders.decisions, decisions);
  if (!citations.length) fail(`${display(file)}: ## Decisions must contain at least one unique source decision citation`);
  for (const decision of citations) {
    if (decision.status !== "active") {
      fail(`${at(file, decision.line)}: cited decision ${decision.slug} must be active; source ${display(decision.file)} has status ${decision.status}`);
    }
  }
  changeListing(epic, change);
  checkRequirements(path.join(root, "openspec/changes", change, "specs"), decisions);
}

// Slugs cited by a requirement in a living spec or an open change, or by an
// open change's Decisions list. Every open change counts, but only the checked
// ones are validated, so an unselected change's citations are read as they stand.
function citedSlugs(changes) {
  const cited = new Set();
  const folders = [path.join(root, "openspec/specs"), ...changes.map((change) => path.join(root, "openspec/changes", change, "specs"))];
  for (const folder of folders) {
    for (const { text } of requirementLines(folder)) if (text.startsWith("Decisions:")) citedOn(text).forEach((slug) => cited.add(slug));
  }
  for (const change of changes) {
    const file = path.join(root, "openspec/changes", change, "epic.md");
    if (!existsSync(file)) continue;
    for (const { text } of sections(markdownLines(read(file)), "Decisions").flat()) {
      const slug = text.match(/^- \[([a-z0-9]+(?:-[a-z0-9]+)*)\]\(/)?.[1];
      if (slug) cited.add(slug);
    }
  }
  return cited;
}

// A decision that an active decision replaces stays active only while something cites it.
function checkReplaced(decisions, cited) {
  for (const decision of decisions.values()) {
    const replaced = decision.status === "active" && decisions.get(decision.supersedes);
    if (replaced?.status === "active" && !cited.has(replaced.slug)) {
      fail(`${display(replaced.file)}: decision ${replaced.slug} is replaced by ${decision.slug} and no living spec or open change cites it; set status: superseded`);
    }
  }
}

function openChanges() {
  const folder = path.join(root, "openspec/changes");
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "archive")
    .map((entry) => entry.name).sort();
}

try {
  const mode = invocation(process.argv.slice(2));
  const folders = contractSlots();
  const epics = epicsIn(folders.epics);
  checkRoadmap(folders.roadmap, folders.epics, epics);
  const decisions = decisionsIn(folders.decisions, epics);
  globalIndexes(epics, decisions, folders.decisions);
  checkListings(epics);
  checkRequirements(path.join(root, "openspec/specs"), decisions);
  const changes = openChanges();
  if (mode.change && !changes.includes(mode.change)) fail(`unknown open change ${mode.change}; archived or absent targets are not open changes`);
  const selected = mode.change ? [mode.change] : changes;
  for (const change of selected) {
    try { checkChange(change, folders, epics, decisions); }
    catch (error) { fail(`change ${change}: ${error.message}`); }
  }
  checkReplaced(decisions, citedSlugs(changes));
  const scope = selected.length ? `checked ${selected.length} open change(s): ${selected.join(", ")}` : "no open changes";
  console.log(`Epic-link check passed: ${decisions.size} decisions indexed by ${epics.size} epics; ${scope}.`);
} catch (error) {
  console.error(`Epic-link check failed: ${error.message}`);
  process.exitCode = 1;
}
