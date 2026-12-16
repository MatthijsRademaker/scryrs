// The one reader and validator of the guardrails file, shared by the hook and the enforcement script.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const slot = "guardrails";
const contractHeading = "## Project contract";

// A problem with the guardrails slot or file; its message names the slot or the file and the key.
export class GuardrailsProblem extends Error {}
const problem = (message) => { throw new GuardrailsProblem(message); };
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value !== "";

// The location the guardrails row of AGENTS.md's contract table maps, without one pair of surrounding backticks.
function mappedLocation(root) {
  const agents = path.join(root, "AGENTS.md");
  if (!existsSync(agents)) problem(`slot "${slot}": AGENTS.md is missing, so nothing maps the guardrails file`);
  const lines = readFileSync(agents, "utf8").replaceAll("\r\n", "\n").split("\n");
  const start = lines.findIndex((line) => line.trimEnd() === contractHeading);
  if (start < 0) problem(`slot "${slot}": AGENTS.md has no ${contractHeading} section to map the guardrails file`);
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (!line.trimStart().startsWith("|")) continue;
    const [name, location] = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    if (name === slot && location) return location.replace(/^`(.*)`$/, "$1");
  }
  return problem(`slot "${slot}" is not mapped in the ${contractHeading} table of AGENTS.md`);
}

// The top-level keys of the file: base and edit are required, and each moment after edit is optional, so an absent stop or commit runs nothing;
// baseline goes with a non-empty commit.
const fileKeys = ["base", "edit", "stop", "commit", "baseline"];

// Every problem of one moment's entries, each naming the file and the key; `entryKeys` are the keys an entry of the moment may hold.
function entryProblems(file, moment, entries, entryKeys) {
  if (!Array.isArray(entries)) return [`${file}: ${moment}: must be an array of commands`];
  return entries.flatMap((entry, index) => {
    const where = `${file}: ${moment}[${index}]`;
    if (!isObject(entry)) return [`${where}: must be an object with a command`];
    const found = Object.keys(entry).filter((key) => !entryKeys.includes(key)).map((key) => `${where}.${key}: unknown key`);
    if (!isText(entry.command)) found.push(`${where}.command: must be a non-empty string`);
    if (entryKeys.includes("paths") && Object.hasOwn(entry, "paths") && !(Array.isArray(entry.paths) && entry.paths.length && entry.paths.every(isText))) {
      found.push(`${where}.paths: must be a non-empty array of non-empty glob strings`);
    }
    if (entryKeys.includes("warn") && Object.hasOwn(entry, "warn") && typeof entry.warn !== "boolean") found.push(`${where}.warn: must be true or false`);
    return found;
  });
}

// Every problem of the parsed file's content, each naming the file and the key.
function contentProblems(file, content) {
  if (!isObject(content)) return [`${file}: must be a JSON object with the keys base and edit`];
  const found = Object.keys(content).filter((key) => !fileKeys.includes(key))
    .map((key) => `${file}: ${key}: unknown key; the guardrails file holds only ${fileKeys.join(", ")}`);
  if (!Object.hasOwn(content, "base")) found.push(`${file}: base: missing; name the git ref whose merge-base with HEAD changed lines count from`);
  else if (!isText(content.base)) found.push(`${file}: base: must be a non-empty string naming a git ref`);
  if (!Object.hasOwn(content, "edit")) found.push(`${file}: edit: missing; list the commands each edit runs, or []`);
  else found.push(...entryProblems(file, "edit", content.edit, ["command", "paths", "warn"]));
  if (Object.hasOwn(content, "stop")) found.push(...entryProblems(file, "stop", content.stop, ["command"]));
  if (Object.hasOwn(content, "commit")) found.push(...entryProblems(file, "commit", content.commit, ["command"]));
  found.push(...baselineProblems(file, content));
  return found;
}

// The baseline is the file the commit commands' counts are kept in, so it is required with a non-empty commit and refused without one; it must
// name a file inside the project root, since git add stages nothing outside the repository.
function baselineProblems(file, { commit, baseline }) {
  const counting = Array.isArray(commit) && commit.length > 0;
  if (baseline === undefined) return counting ? [`${file}: baseline: missing; name the file, relative to the project root, that keeps the commit commands' counts`] : [];
  if (!counting) return [`${file}: baseline: only goes with a non-empty commit; remove it or list commit commands`];
  const normalized = path.posix.normalize(typeof baseline === "string" ? baseline : "");
  if (!isText(baseline) || path.isAbsolute(baseline) || normalized === "." || normalized === ".." || normalized.startsWith("../")) {
    return [`${file}: baseline: must be a non-empty path relative to the project root that stays inside it`];
  }
  return [];
}

// The guardrails file of the project at `root`: its location and its valid content, an absent stop or commit as no commands of that moment and
// the baseline path or undefined, or a GuardrailsProblem naming every problem.
export function readGuardrails(root) {
  const file = mappedLocation(root);
  const full = path.resolve(root, file);
  if (!existsSync(full)) problem(`slot "${slot}" maps ${file}, which does not exist`);
  let content;
  try {
    content = JSON.parse(readFileSync(full, "utf8"));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    problem(`${file}: not valid JSON (${error.message})`);
  }
  const found = contentProblems(file, content);
  if (found.length) problem(found.join("\n"));
  return { file, base: content.base, edit: content.edit, stop: content.stop ?? [], commit: content.commit ?? [], baseline: content.baseline };
}
