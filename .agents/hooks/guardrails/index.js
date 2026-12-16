// The guardrails hook. On an edit it runs the guardrails file's edit commands on the edited file, blocks on errors in the lines it changed and
// warns for a warn entry's; at stop it reruns the warn entries on every changed file and runs the stop commands, blocking on what they find;
// at commit it runs the commit commands, blocks on a count worse than the baseline committed at HEAD and stages a tightened baseline.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { GuardrailsProblem, readGuardrails } from "./guardrails-file.js";

class Blocked extends Error {}

// Paths are literal, so a file name holding glob characters names that one file.
function git(root, args, failure) {
  const result = spawnSync("git", ["--literal-pathspecs", ...args], { cwd: root, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Blocked(`${failure}: ${result.stderr.trim() || `git ${args[0]} exited with status ${result.status}`}`);
  return result.stdout;
}

// The merge-base of HEAD with the file's base; a base that does not resolve, or shares no history with HEAD, blocks.
function mergeBase(root, { file, base }) {
  const fix = `fix base in ${file}`;
  git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${base}^{commit}`], `guardrails: base ${JSON.stringify(base)} of ${file} does not resolve to a commit; ${fix}`);
  return git(root, ["merge-base", "HEAD", base], `guardrails: base ${JSON.stringify(base)} of ${file} has no merge-base with HEAD; ${fix}`).trim();
}

// The line numbers of `file` its working-tree content adds or changes against `commit`; an untracked, non-ignored file counts whole.
function changedLines(root, file, commit) {
  const untracked = git(root, ["ls-files", "--others", "--exclude-standard", "-z", "--", file], "guardrails: cannot list untracked files").split("\0");
  if (untracked.includes(file)) return "all";
  const diff = git(root, ["diff", "--no-ext-diff", "--no-color", "--unified=0", commit, "--", file], `guardrails: cannot diff ${file}`);
  const lines = new Set();
  for (const [, start, count = "1"] of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    for (let line = Number(start); line < Number(start) + Number(count); line++) lines.add(line);
  }
  return lines;
}

// The files of the working tree that differ from `commit`, committed and uncommitted alike, and the untracked, non-ignored ones; not deleted ones.
function changedFiles(root, commit) {
  const listed = (args, failure) => git(root, args, failure).split("\0").filter(Boolean);
  const tracked = listed(["diff", "--no-ext-diff", "--no-renames", "--relative", "--name-only", "--diff-filter=d", "-z", commit], "guardrails: cannot list changed files");
  const untracked = listed(["ls-files", "--others", "--exclude-standard", "-z"], "guardrails: cannot list untracked files");
  return [...new Set([...tracked, ...untracked])];
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// One run of `command` with `sh -c` from the root and `env` over the hook's environment: its stdout, and its failure, undefined when it exits 0,
// otherwise how it ended and its output, stdout before stderr. stdout's last line ends before stderr's first, so neither hides a location in the other.
function run(root, command, env) {
  const result = spawnSync("sh", ["-c", command], { cwd: root, encoding: "utf8", env });
  if (result.error) throw result.error;
  if (result.status === 0) return { stdout: result.stdout, failure: undefined };
  const status = result.signal ? `was killed by ${result.signal}` : `exited with status ${result.status}`;
  return { stdout: result.stdout, failure: { status, output: [result.stdout.trimEnd(), result.stderr.trimEnd()].filter(Boolean).join("\n") } };
}

// The environment of a command that judges the whole project: the merge-base and no edited file, not even one the hook's own environment holds.
function wholeProject(base) {
  const { RODEO_GUARDRAILS_FILE: _file, ...env } = process.env;
  return { ...env, RODEO_GUARDRAILS_BASE: base };
}

// What one edit command found for `file`: undefined for a pass, otherwise the text of its findings.
function judge(root, file, base, command) {
  const absolute = path.join(root, file);
  const { failure: failed } = run(root, command, { ...process.env, RODEO_GUARDRAILS_FILE: file, RODEO_GUARDRAILS_BASE: base });
  if (!failed) return undefined;
  const { status, output } = failed;
  // A location is the file's relative or absolute path, not part of a longer path, followed by : and a line number.
  const location = new RegExp(`(?:^|[^\\w./-])(?:${escape(absolute)}|${escape(file)}):(\\d+)`);
  const located = output.split("\n").flatMap((line) => {
    const found = line.match(location);
    return found ? [{ line, number: Number(found[1]) }] : [];
  });
  if (!located.length) return `\`${command}\` ${status} and named no line of ${file}:\n${output}`;
  const changed = changedLines(root, file, base);
  const blocking = located.filter(({ number }) => changed === "all" || changed.has(number));
  if (!blocking.length) return undefined;
  return `\`${command}\` ${status} with errors on lines you changed in ${file}:\n${blocking.map(({ line }) => line).join("\n")}`;
}

const admits = ({ paths }, file) => !paths || paths.some((glob) => path.matchesGlob(file, glob));

// An edit blocks on what a non-warn entry finds, carrying the warnings after the blocking findings, and otherwise warns with what warn entries find.
function edited(root, { edit }, base, file) {
  const blocking = [];
  const warnings = [];
  for (const entry of edit.filter((entry) => admits(entry, file))) {
    const found = judge(root, file, base, entry.command);
    if (found !== undefined) (entry.warn ? warnings : blocking).push(found);
  }
  if (blocking.length) {
    const warned = warnings.map((found) => `Warning, which blocks the end of your turn until fixed: ${found}`);
    return { verdict: "block", message: [`guardrails: ${file} needs fixing before you go on.`, ...blocking, ...warned].join("\n\n") };
  }
  if (warnings.length) {
    return { verdict: "warn", message: [`guardrails: warnings on ${file}; they block the end of your turn until fixed.`, ...warnings].join("\n\n") };
  }
  return { verdict: "pass" };
}

// A stop blocks on what the warn entries find on the changed files, then on each stop command that fails; non-warn edit entries do not run.
function stopped(root, { edit, stop }, base) {
  const files = changedFiles(root, base);
  const findings = edit.filter(({ warn }) => warn)
    .flatMap((entry) => files.filter((file) => admits(entry, file)).flatMap((file) => judge(root, file, base, entry.command) ?? []));
  for (const { command } of stop) {
    const { failure } = run(root, command, wholeProject(base));
    if (failure) findings.push(`\`${command}\` ${failure.status}:\n${failure.output}`);
  }
  if (!findings.length) return { verdict: "pass" };
  return { verdict: "block", message: [`guardrails: your turn cannot end until these are fixed.`, ...findings].join("\n\n") };
}

// A count line: a metric of characters other than whitespace, one space and a count of decimal digits.
const countLine = /^(\S+) (\d+)$/;

// Every metric the commit commands print, with its count; a command that fails, a line of another form and a metric printed twice block.
function counted(root, commit, base) {
  const counts = new Map();
  for (const { command } of commit) {
    const { stdout, failure } = run(root, command, wholeProject(base));
    if (failure) throw new Blocked(`guardrails: commit command \`${command}\` ${failure.status}, so nothing was counted:\n${failure.output}`);
    for (const line of stdout.replace(/\n$/, "").split("\n")) {
      const found = line.match(countLine);
      if (!found) throw new Blocked(`guardrails: commit command \`${command}\` printed ${JSON.stringify(line)}, not a \`<metric> <count>\` line`);
      const [, metric, count] = found;
      const earlier = counts.get(metric);
      if (earlier) throw new Blocked(`guardrails: commit command \`${command}\` printed ${metric}, which \`${earlier.command}\` already printed; print each metric once`);
      counts.set(metric, { count: Number(count), command });
    }
  }
  return Object.fromEntries([...counts].map(([metric, { count }]) => [metric, count]));
}

const isCounts = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
  && Object.values(value).every((count) => Number.isInteger(count) && count >= 0);
// The counts a baseline file's text holds, or undefined when it holds no such object.
function countsOf(text) {
  try {
    const value = JSON.parse(text);
    return isCounts(value) ? value : undefined;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return undefined;
  }
}
const sameCounts = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([metric, count]) => b[metric] === count);

// The baseline file's text in the working tree, the index and HEAD, each null when that place holds no such file.
function baselineTexts(root, baseline) {
  const file = path.join(root, baseline);
  const indexed = git(root, ["ls-files", "-z", "--", baseline], `guardrails: cannot list ${baseline} in the index`) !== "";
  const committed = git(root, ["ls-tree", "-z", "HEAD", "--", baseline], `guardrails: cannot list ${baseline} at HEAD`) !== "";
  return {
    worktree: existsSync(file) ? readFileSync(file, "utf8") : null,
    index: indexed ? git(root, ["show", `:./${baseline}`], `guardrails: cannot read ${baseline} from the index`) : null,
    head: committed ? git(root, ["show", `HEAD:./${baseline}`], `guardrails: cannot read ${baseline} at HEAD`) : null,
  };
}

// A commit blocks on every count above the baseline committed at HEAD, every baseline metric no command printed, and a working-tree or staged
// baseline that differs from both HEAD's and the computed one; it passes otherwise, writing and staging the baseline on an improvement or a new metric.
function committed(root, { commit, baseline }, base) {
  if (!commit.length) return { verdict: "pass" };
  const counts = counted(root, commit, base);
  const texts = baselineTexts(root, baseline);
  const old = texts.head === null ? {} : countsOf(texts.head);
  if (old === undefined) throw new Blocked(`guardrails: ${baseline} at HEAD is not a JSON object of metrics to non-negative whole counts; fix it in a commit of its own`);
  const reasons = [];
  for (const [metric, count] of Object.entries(counts)) {
    if (Object.hasOwn(old, metric) && count > old[metric]) reasons.push(`${metric} went from ${old[metric]} to ${count}; bring it back to ${old[metric]} or below`);
  }
  for (const metric of Object.keys(old)) {
    if (!Object.hasOwn(counts, metric)) reasons.push(`${metric} is in ${baseline} at HEAD, but no commit command printed it`);
  }
  // A baseline file in the working tree or the index must equal HEAD's or the computed one: a missing file equals only a missing HEAD version.
  const equalsHead = (text) => (text === null ? texts.head === null : texts.head !== null && countsOf(text) !== undefined && sameCounts(countsOf(text), old));
  const equalsComputed = (text) => text !== null && countsOf(text) !== undefined && sameCounts(countsOf(text), counts);
  const loosened = [texts.worktree, texts.index].some((text) => !equalsHead(text) && !equalsComputed(text));
  if (loosened) {
    const restore = texts.head === null ? "HEAD holds none, so remove it from the working tree and the index" : `git restore --source=HEAD --staged --worktree -- ${baseline}`;
    reasons.push(`${baseline} in the working tree or the index differs from both its HEAD version and the counts the commit commands printed; restore its HEAD version (${restore})`);
  }
  if (reasons.length) return { verdict: "block", message: [`guardrails: this commit cannot run until these are fixed.`, ...reasons].join("\n\n") };
  const tightened = Object.entries(counts).some(([metric, count]) => !Object.hasOwn(old, metric) || count < old[metric]);
  if (tightened) {
    const sorted = Object.fromEntries(Object.keys(counts).sort().map((metric) => [metric, counts[metric]]));
    const file = path.join(root, baseline);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
    git(root, ["add", "--", baseline], `guardrails: cannot stage ${baseline}`);
  }
  return { verdict: "pass" };
}

const moments = { edit: edited, stop: stopped, commit: committed };

export default async function guardrails({ event, root, file }) {
  try {
    const guardrailsFile = readGuardrails(root);
    const base = mergeBase(root, guardrailsFile);
    return moments[event](root, guardrailsFile, base, file);
  } catch (error) {
    if (error instanceof GuardrailsProblem) return { verdict: "block", message: `guardrails: ${error.message}` };
    if (error instanceof Blocked) return { verdict: "block", message: error.message };
    throw error;
  }
}
