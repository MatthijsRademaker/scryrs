#!/usr/bin/env node
// The orchestrate launcher: the orchestrator's only handle on workers and lanes.
//
//   node .agents/orchestrate/launcher.mjs <operation>
//
//   check                                       validate orchestrate.json and the persona files
//   start [--budget <percent>] [--parallel <n>] [<target>...]
//                                               check the run's preconditions, make the run, start the orchestrator
//   debrief                                     list what a debrief takes up: the latest run decision log, and every entry
//                                               awaiting review across the logs, lowest confidence first
//   status [--current]                          the run's workers, or the current run's state
//   worker start --step <step> --persona <persona> [--difficulty <name>] --lane <lane> [--base <ref>] --brief <file>
//                                               start a worker of a persona on a step of the workflow file, at the pin of
//                                               the step's offer of the persona, in a lane, making the lane from <ref>;
//                                               --difficulty picks the offer where the step offers the persona at several
//   worker continue --worker <id> (--brief <file> | --answers)
//                                               resume a worker's session in its lane under the same persona, step and pin,
//                                               with the brief, or its entries in the run decision log, as its next message
//   worker successor --of <id> --brief <file>   start a fresh worker from a complete handover, of the same persona on the
//                                               same step, at the same difficulty and pin, in the same lane, with the
//                                               entries for the handover's questions
//   worker-session <settings-file>              not for the orchestrator: what the worker operations leave running, to run the
//                                               worker's session in its lane while the operation returns at once
//   wait --worker <id>                          block until a worker exits, then audit its stream and write its record; for a
//                                               worker that returns `question`, or a `handover` that carries questions,
//                                               run advisor rounds until its questions are
//                                               answered, a usage gate refuses a round, or three rounds failed on them
//   wait --reset                                block until the five-hour window's reset plus a margin, when it is over its line
//   install-sensor                              once per machine: copy the installed usage sensor to ~/.claude and put it in
//                                               front of the status line command in ~/.claude/settings.json, or make it
//                                               the status line when there is none; it never wires a second time
//   prove                                       start one minimal session per distinct pin of the personas, the offers and
//                                               the orchestrator, outside the project, and fail one whose model or effort
//                                               differs; it needs no run
//   result --worker <id>                        a waited-on worker's record and the data of its result
//   lane remove --lane <lane>                   remove a clean, idle lane's worktree; its branch stays
//   run set [--budget <percent>] [--parallel <n>] --said <words>
//                                               change the running run's budget or cap, with the maintainer's words
//   run wrap-up --said <words> [--reviews]      record the maintainer's order to wrap up: no new worker starts, or
//                                               none in a new lane when the words keep the reviews
//
// The worker operations, wait, status and the run operations belong to the run ORCHESTRATE_RUN names, which `start`
// sets, and take the budget, the cap and a recorded wrap-up from its run.json, which only this launcher writes.
// `debrief` runs outside a run, in a fresh session after one, and refuses inside one. `start` and `debrief` refuse a
// checkout that lacks the latest run decision log, which they find from git across every local and remote-tracking branch.
// Every operation prints its facts as one JSON object on stdout, or exits nonzero naming the cause and its fix.
// The project owns this file; adapt it, and keep the operations the run command and the protocol name.
import { spawn, spawnSync } from "node:child_process";
import {
  accessSync, appendFileSync, closeSync, constants, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync,
  statSync, writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const relative = (file) => path.relative(root, file);
const settingsFile = path.join(here, "orchestrate.json");
const workflowFile = path.join(here, "workflow.json");
const personasDir = path.join(here, "personas");
const runsDir = path.join(here, "runs");
const decisionLogsDir = path.join(here, "decision-logs");
const contextHook = path.join(here, "hooks/worker-context.mjs");
// The installed worker contract, which a worker reads in its own lane: a headless worker reads nothing outside it unasked.
const workerContract = ".agents/skills/orchestrate/references/worker-contract.md";
// The installed advisor contract, which the scout and the advisor read in the project's checkout.
const advisorContract = ".agents/skills/orchestrate/references/advisor-contract.md";
// The run command, whose standing authorization section every advisor is given unchanged.
const runCommandFile = path.join(root, ".claude/commands/orchestrate-run.md");
const claudeDir = path.join(os.homedir(), ".claude");
const sensorFile = path.join(claudeDir, "rate-limits.json");
// The usage sensor the installed skill ships, the copy `install-sensor` puts under ~/.claude and the command that runs it.
const sensorSource = path.join(root, ".agents/skills/orchestrate/assets/statusline-sensor.mjs");
const sensorCopy = path.join(claudeDir, "statusline-sensor.mjs");
const sensorCommand = "node ~/.claude/statusline-sensor.mjs";
const installSensorHint = "run `node .agents/orchestrate/launcher.mjs install-sensor` once on this machine and open a session so the status line writes the file";
const startHint = "start a run with `node .agents/orchestrate/launcher.mjs start`";
const runCommand = "/orchestrate-run";
const efforts = ["low", "medium", "high", "xhigh", "max"];
const defaultBudget = 90;
const sensorStaleMinutes = 15;
// The agent tool is `Task` in a headless session and `Agent` interactively; a worker has neither.
const agentTools = ["Agent", "Task"];
// A worker also runs every command in the foreground and waits for it within its turn: it has no background tasks and no
// timed wake-up, and a command may run for 60 minutes.
const workerDeniedTools = [...agentTools, "ScheduleWakeup", "Monitor", "CronCreate"];
const workerEnv = { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1", BASH_DEFAULT_TIMEOUT_MS: "3600000", BASH_MAX_TIMEOUT_MS: "3600000" };
// The personas the setup agrees for the launcher's own sessions, with how each runs; they never run as workers.
const inRound = "runs only in an advisor round of `wait`";
const reserved = { advisor: inRound, scout: inRound, "worker-scout": "is run only by the launcher, before a new worker session" };
const readingTools = "Read,Grep,Glob";
const failedRoundLimit = 3;
// The usage windows a cut session's stream may name, as the harness names them.
const limitWindows = ["five_hour", "seven_day"];

// The schemas each role's session hands in its result against; the harness validates the data, the contracts name
// the fields. A question's parts, a continuation's parts and an answer's fields are checked by the launcher, not the
// schema, so a missing one is named in the record.
const questionParts = ["stop", "options", "sources"];
const continuationParts = ["editNext", "runFirst", "evidence", "doneAndProven", "next", "hazards"];
// The parts a successor cannot start without; `evidence` may be empty.
const requiredContinuation = ["editNext", "runFirst", "doneAndProven", "next", "hazards"];
// The fields every answer carries; `parked` and `conflictsWith` are given when they apply.
const answerFields = ["inOneLine", "options", "choice", "sources", "confidence", "toReverse"];
const textField = { type: "string" };
const objectOf = (properties, required = []) => ({ type: "object", additionalProperties: false, required, properties });
const oneOf = (...values) => ({ type: "string", enum: values });
const schemas = {
  worker: objectOf({
    status: oneOf("done", "question", "handover", "blocked", "failed"),
    summary: textField,
    verification: textField,
    questions: { type: "array", items: objectOf(Object.fromEntries(questionParts.map((part) => [part, textField]))) },
    continuation: objectOf(Object.fromEntries(continuationParts.map((part) => [part, textField]))),
  }, ["status", "summary"]),
  scout: objectOf({ status: oneOf("done", "failed"), summary: textField, map: textField }, ["status", "summary"]),
  advisor: objectOf({
    status: oneOf("done", "handover", "failed"),
    summary: textField,
    answers: {
      type: "array",
      items: objectOf({
        worker: textField, question: textField, inOneLine: textField, options: textField, choice: textField, sources: textField,
        confidence: oneOf("high", "moderate", "low"), toReverse: textField, parked: textField,
        conflictsWith: objectOf({ entry: { type: "integer", minimum: 1 }, why: textField }),
      }),
    },
  }, ["status", "summary"]),
};

class Failure extends Error {}
const fail = (message) => { throw new Failure(message); };

const isWhole = (value) => Number.isInteger(value);
const tokens = (count) => count.toLocaleString("en-US");
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const shellQuote = (text) => `'${String(text).replaceAll("'", "'\\''")}'`;
const writeAtomic = (file, text) => {
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
};
const isWholeText = (text) => /^\d+$/.test(text);
const budgetProblem = (value) => (isWholeText(value) && Number(value) >= 1 && Number(value) <= 100 ? undefined
  : `--budget must be a whole number from 1 to 100 (percent of the weekly window), found ${JSON.stringify(value)}`);
const parallelProblem = (value) => (isWholeText(value) && Number(value) >= 1 ? undefined : `--parallel must be a positive whole number of workers, found ${JSON.stringify(value)}`);
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

// ---- Settings and personas ----

const settingRules = {
  workerThreshold: (v) => (isWhole(v) && v >= 1 && v <= 100) || "must be a whole number from 1 to 100 (percent of a worker's context window)",
  orchestratorThreshold: (v) => (isWhole(v) && v >= 1 && v <= 100) || "must be a whole number from 1 to 100 (percent of the orchestrator's context window)",
  shortWindowPercent: (v) => (typeof v === "number" && v > 0) || "must be a positive number",
  minFreeDiskGb: (v) => (typeof v === "number" && v > 0) || "must be a positive number",
  maxParallelWorkers: (v) => (isWhole(v) && v > 0) || "must be a positive whole number",
  lanesDir: (v) => (typeof v === "string" && v.trim() !== "") || "must be a path, relative to the project root; <repo> stands for the project folder's name",
  reviewBeforeNextRun: (v) => typeof v === "boolean" || "must be a boolean",
  contextWindows: (v) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return "must be an object that gives each model id its context window in tokens";
    const bad = Object.entries(v).filter(([id, window]) => !id.trim() || !isWhole(window) || window <= 0).map(([id]) => JSON.stringify(id));
    return !bad.length || `must give each model id a positive whole number of tokens; ${bad.join(", ")} ${bad.length === 1 ? "does" : "do"} not`;
  },
  orchestratorModel: (v) => (typeof v === "string" && v.trim() !== "") || "must be a model id",
  orchestratorEffort: (v) => efforts.includes(v) || `must be one of ${efforts.join(", ")}`,
};

function readSettings() {
  let settings;
  try {
    settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  } catch (error) {
    fail(`${relative(settingsFile)}: ${error.code === "ENOENT" ? "missing: copy it from the orchestrate skill's assets" : `not JSON: ${error.message}`}`);
  }
  if (typeof settings !== "object" || settings === null || Array.isArray(settings)) fail(`${relative(settingsFile)}: must be a JSON object`);
  const problems = [];
  for (const key of Object.keys(settings)) {
    if (!Object.hasOwn(settingRules, key)) problems.push(`${relative(settingsFile)}: unknown key ${key}: remove it (known keys: ${Object.keys(settingRules).join(", ")})`);
  }
  for (const [key, rule] of Object.entries(settingRules)) {
    if (!Object.hasOwn(settings, key)) problems.push(`${relative(settingsFile)}: ${key} is missing`);
    else if (rule(settings[key]) !== true) problems.push(`${relative(settingsFile)}: ${key} ${rule(settings[key])}, found ${JSON.stringify(settings[key])}`);
  }
  return { settings, problems };
}

// A persona file pins the persona's default model and effort; the model's context window is in contextWindows.
const personaFields = {
  harness: (v) => v === "claude" || `${v} is unsupported: this launcher starts claude workers only`,
  model: (v) => v !== "" || "is empty: pin the full model id the session reports",
  effort: (v) => efforts.includes(v) || `must be one of ${efforts.join(", ")}`,
};

function readPersona(file) {
  const display = relative(file);
  const text = readFileSync(file, "utf8");
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { problems: [`${display}: missing --- frontmatter block with ${Object.keys(personaFields).join(", ")}`] };
  const fields = {};
  const problems = [];
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(":");
    if (at < 1) { problems.push(`${display}: malformed frontmatter line ${JSON.stringify(line)}`); continue; }
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim().replace(/^"(.*)"$/, "$1");
    if (key === "contextWindow") problems.push(`${display}: field contextWindow: a persona file holds no context window, since the window belongs to the model; give it in contextWindows of ${relative(settingsFile)}`);
    else if (!Object.hasOwn(personaFields, key)) problems.push(`${display}: unknown field ${key}: a persona file holds only ${Object.keys(personaFields).join(", ")}`);
    else fields[key] = value;
  }
  for (const [key, rule] of Object.entries(personaFields)) {
    if (fields[key] === undefined || (fields[key] === "" && key !== "model")) problems.push(`${display}: ${key} is missing`);
    else if (rule(fields[key]) !== true) problems.push(`${display}: ${key === "harness" ? `harness ${rule(fields[key])}` : `${key} ${rule(fields[key])}`}`);
  }
  const body = match[2].trim();
  if (!body) problems.push(`${display}: has no body: a persona file holds its persona description and why the persona exists`);
  return { problems, value: { ...fields, body, file: display } };
}

// The project's personas, and the names of all that have a file, a malformed one among them.
function readPersonas() {
  const personas = {};
  const names = new Set();
  const problems = [];
  if (!existsSync(personasDir)) return { personas, names, problems: [`${relative(personasDir)}: missing: the orchestrate setup writes one file per agreed persona`] };
  for (const name of readdirSync(personasDir).filter((entry) => entry.endsWith(".md") && entry !== "README.md").sort()) {
    const id = name.slice(0, -".md".length);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) { problems.push(`${relative(path.join(personasDir, name))}: a persona name is lowercase letters, digits and dashes`); continue; }
    names.add(id);
    const read = readPersona(path.join(personasDir, name));
    problems.push(...read.problems);
    if (!read.problems.length) personas[id] = read.value;
  }
  for (const name of Object.keys(reserved)) {
    const file = path.join(personasDir, `${name}.md`);
    if (!existsSync(file)) problems.push(`${relative(file)} is missing: the ${name} persona is reserved for the launcher's own sessions; the orchestrate setup's question round agrees it and its step 2 writes the file`);
  }
  return { personas, names, problems };
}

// ---- The workflow file ----

const stepKeys = ["name", "follows", "provenBy", "offers"];
const offerKeys = ["persona", "difficulty", "model", "effort"];
const filled = (value) => typeof value === "string" && value.trim() !== "";
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const offerLabel = (offer) => `${offer.persona} at ${offer.difficulty}`;

// The ordered steps a task takes: each with what a session follows on it, what proves it done, and its offers, each a
// persona that may take the step at a difficulty of its own, with a model and effort of its own or the persona's default.
function readWorkflow(names) {
  const display = relative(workflowFile);
  let workflow;
  try {
    workflow = JSON.parse(readFileSync(workflowFile, "utf8"));
  } catch (error) {
    const missing = "missing: copy it from the orchestrate skill's assets; the orchestrate setup's question round agrees the steps a task takes, and its step 3 writes them there";
    return { problems: [`${display}: ${error.code === "ENOENT" ? missing : `not JSON: ${error.message}`}`] };
  }
  if (!isObject(workflow)) return { problems: [`${display}: must be a JSON object with steps`] };
  const problems = Object.keys(workflow).filter((key) => key !== "steps").map((key) => `${display}: unknown key ${key}: the workflow file holds only steps`);
  if (!Array.isArray(workflow.steps)) return { problems: [...problems, `${display}: steps must be the list of steps a task takes`] };
  if (!workflow.steps.length) {
    return { problems: [...problems, `${display}: has no step yet: the orchestrate setup's question round agrees the steps a task takes, and its step 3 writes them here`] };
  }
  const stepNames = new Set();
  const personaNames = [...names].filter((name) => !Object.hasOwn(reserved, name));
  workflow.steps.forEach((step, index) => {
    const where = `${display}: step ${filled(step?.name) ? step.name : index + 1}`;
    if (!isObject(step)) {
      problems.push(`${where}: must be an object with ${stepKeys.join(", ")}`);
      return;
    }
    for (const key of Object.keys(step).filter((key) => !stepKeys.includes(key))) problems.push(`${where}: unknown key ${key}: a step holds only ${stepKeys.join(", ")}`);
    if (!filled(step.name)) problems.push(`${where}: name is missing: give the step a name`);
    else if (stepNames.has(step.name)) problems.push(`${display}: step ${index + 1}: name ${step.name} is another step's too: give each step its own name`);
    stepNames.add(step.name);
    if (!filled(step.follows)) problems.push(`${where}: follows is missing: say what a session follows on this step`);
    if (!filled(step.provenBy)) problems.push(`${where}: provenBy is missing: say what proves the step done`);
    if (!Array.isArray(step.offers) || !step.offers.length) {
      problems.push(`${where}: offers must list at least one offer: a persona that may take the step, at a difficulty`);
      return;
    }
    const difficulties = new Set();
    step.offers.forEach((offer, at) => {
      const here = `${where}, offer ${isObject(offer) && filled(offer.persona) ? (filled(offer.difficulty) ? offerLabel(offer) : offer.persona) : at + 1}`;
      if (!isObject(offer)) {
        problems.push(`${here}: must be an object with ${offerKeys.join(", ")}`);
        return;
      }
      for (const key of Object.keys(offer).filter((key) => !offerKeys.includes(key))) problems.push(`${here}: unknown key ${key}: an offer holds only ${offerKeys.join(", ")}`);
      if (!filled(offer.persona)) problems.push(`${here}: persona is missing: name the persona the step offers`);
      else if (Object.hasOwn(reserved, offer.persona)) problems.push(`${here}: the ${offer.persona} persona ${reserved[offer.persona]}, never on a step`);
      else if (!names.has(offer.persona)) {
        problems.push(`${here}: the persona ${offer.persona} has no persona file ${relative(path.join(personasDir, `${offer.persona}.md`))}: offer one of the project's personas (${personaNames.join(", ") || "none"})`);
      }
      if (!filled(offer.difficulty)) problems.push(`${here}: difficulty is missing: name the difficulty the persona takes the step at`);
      else if (difficulties.has(`${offer.persona} ${offer.difficulty}`)) {
        problems.push(`${here}: difficulty ${offer.difficulty} is another offer's of ${offer.persona} on this step too: give each offer of a persona a difficulty of its own`);
      }
      difficulties.add(`${offer.persona} ${offer.difficulty}`);
      if ((offer.model === undefined) !== (offer.effort === undefined)) problems.push(`${here}: model and effort come together or not at all: give both, or neither for the persona's default`);
      else if (offer.model !== undefined) {
        if (!filled(offer.model)) problems.push(`${here}: model must be the full model id the session reports`);
        if (!efforts.includes(offer.effort)) problems.push(`${here}: effort must be one of ${efforts.join(", ")}, found ${JSON.stringify(offer.effort)}`);
      }
    });
  });
  return { workflow, problems };
}

// Every model a persona or an offer names needs its context window in contextWindows.
function windowProblems(settings, personas, workflow) {
  const namers = new Map();
  const add = (model, who) => namers.set(model, [...(namers.get(model) ?? []), who]);
  for (const [name, persona] of Object.entries(personas)) add(persona.model, `persona ${name}`);
  for (const step of workflow.steps) for (const offer of step.offers) if (offer.model !== undefined) add(offer.model, `step ${step.name}'s offer ${offerLabel(offer)}`);
  return [...namers].filter(([model]) => !Object.hasOwn(settings.contextWindows, model)).map(([model, who]) =>
    `${relative(settingsFile)}: contextWindows has no entry for ${model}, which ${who.join(" and ")} name${who.length === 1 ? "s" : ""}: add the model's context window in tokens`);
}

// Before any operation: the settings, every persona file and the workflow file, all problems at once, then the windows.
function configuration() {
  const { settings, problems } = readSettings();
  const read = readPersonas();
  problems.push(...read.problems);
  const steps = readWorkflow(read.names);
  problems.push(...steps.problems);
  if (problems.length) fail(problems.join("\n"));
  const windows = windowProblems(settings, read.personas, steps.workflow);
  if (windows.length) fail(windows.join("\n"));
  return { settings, personas: read.personas, workflow: steps.workflow };
}

// A session's pin: the model and effort it runs with, and the model's context window.
const pinOf = (settings, { model, effort }) => ({ model, effort, contextWindow: settings.contextWindows[model] });

// ---- Arguments ----

function parse(args, valued, { positional = false, flags = [] } = {}) {
  const options = {};
  const rest = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg.startsWith("--")) {
      if (!valued.includes(arg) && !flags.includes(arg)) fail(`unknown option ${arg}; this operation takes ${[...valued, ...flags].join(", ") || "no options"}`);
      if (Object.hasOwn(options, arg)) fail(`${arg} given twice`);
      if (flags.includes(arg)) {
        options[arg] = true;
        continue;
      }
      if (at + 1 >= args.length || args[at + 1].startsWith("--")) fail(`${arg} needs a value`);
      options[arg] = args[++at];
    } else if (positional) rest.push(arg);
    else fail(`unexpected argument ${JSON.stringify(arg)}`);
  }
  return { options, rest };
}

const required = (options, ...names) => {
  for (const name of names) if (options[name] === undefined) fail(`${name} is required`);
};

// ---- Processes, git and the sensor ----

function git(args, { cwd = root, allowFailure = false } = {}) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.error) fail(`git ${args.join(" ")}: ${result.error.message}`);
  if (result.status !== 0 && !allowFailure) fail(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  return result;
}

const freeDiskGb = () => {
  const disk = statfsSync(root);
  return (disk.bavail * disk.bsize) / 1e9;
};
const diskProblem = (settings) => {
  const free = freeDiskGb();
  return free < settings.minFreeDiskGb ? `only ${free.toFixed(1)} GB free on the volume of ${root}, under minFreeDiskGb ${settings.minFreeDiskGb}` : undefined;
};

function onPath(command) {
  for (const dir of (process.env.PATH ?? "").split(path.delimiter).filter(Boolean)) {
    const file = path.join(dir, command);
    try {
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch {
      // not in this folder
    }
  }
  return undefined;
}

// The usage sensor the maintainer's status line writes: {written_at, rate_limits: {five_hour, seven_day}}.
function readSensor(now = Date.now()) {
  if (!existsSync(sensorFile)) return { state: "missing", problem: `usage sensor ${sensorFile} is missing: ${installSensorHint}` };
  let data;
  try {
    data = JSON.parse(readFileSync(sensorFile, "utf8"));
  } catch (error) {
    fail(`usage sensor ${sensorFile} is not JSON (${error.message}): check the status-line sensor that writes it`);
  }
  const malformed = (what) => fail(`usage sensor ${sensorFile} is malformed: ${what}; expected {written_at: epoch seconds, rate_limits: {five_hour, seven_day}}, each window with used_percentage and resets_at`);
  if (!Number.isFinite(data?.written_at)) malformed("written_at is not a number of epoch seconds");
  const windows = {};
  for (const key of ["five_hour", "seven_day"]) {
    const window = data.rate_limits?.[key];
    if (!Number.isFinite(window?.used_percentage) || !Number.isFinite(window?.resets_at)) malformed(`rate_limits.${key} needs numeric used_percentage and resets_at`);
    windows[key] = { used: window.used_percentage, resetsAt: window.resets_at * 1000 };
  }
  const age = now - data.written_at * 1000;
  if (age > sensorStaleMinutes * 60_000) {
    return { state: "stale", problem: `usage sensor ${sensorFile} is ${Math.floor(age / 6_000) / 10} minutes old, over ${sensorStaleMinutes}: open a session so the status line writes it again` };
  }
  return { state: "fresh", windows };
}

// Writes a file whole, so a status line rendering meanwhile never reads half of it.
function writeWhole(file, text) {
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, text);
  renameSync(temporary, file);
}

// ---- Runs ----

function frontmatter(text, display) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) fail(`${display}: missing --- frontmatter block`);
  return Object.fromEntries(match[1].split("\n").map((line) => {
    const at = line.indexOf(":");
    if (at < 1) fail(`${display}: malformed frontmatter line ${JSON.stringify(line)}`);
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
}

// The run this session belongs to: ORCHESTRATE_RUN, which `start` sets, naming a folder under runs/, with the values
// in its run.json, which only the launcher writes, and its state.md, which the orchestrator owns.
function currentRun() {
  const named = process.env.ORCHESTRATE_RUN;
  if (!named) fail(`not inside an orchestrate run: ORCHESTRATE_RUN is unset; ${startHint}`);
  let folder;
  try {
    folder = realpathSync(named);
  } catch {
    fail(`ORCHESTRATE_RUN names ${named}, which is no run folder; ${startHint}`);
  }
  if (!existsSync(runsDir) || path.dirname(folder) !== realpathSync(runsDir) || !statSync(folder).isDirectory()) {
    fail(`ORCHESTRATE_RUN names ${named}, which is no run folder under ${relative(runsDir)}; ${startHint}`);
  }
  const stateFile = path.join(folder, "state.md");
  if (!existsSync(stateFile)) fail(`${stateFile} is missing: the run's state is gone; ${startHint}`);
  const valuesFile = path.join(folder, "run.json");
  if (!existsSync(valuesFile)) fail(`${valuesFile} is missing: the run's values are gone; ${startHint}`);
  let values;
  try {
    values = JSON.parse(readFileSync(valuesFile, "utf8"));
  } catch (error) {
    fail(`${valuesFile} is not JSON (${error.message}): only the launcher writes it; ${startHint}`);
  }
  const invalid = (what) => fail(`${valuesFile}: ${what}: only the launcher writes it, through \`start\` and \`run set\`; restore it`);
  if (!isWhole(values.budget) || values.budget < 1 || values.budget > 100) invalid(`budget ${JSON.stringify(values.budget ?? null)} is not a whole number from 1 to 100`);
  if (!isWhole(values.maxParallelWorkers) || values.maxParallelWorkers < 1) invalid(`maxParallelWorkers ${JSON.stringify(values.maxParallelWorkers ?? null)} is not a positive whole number`);
  if (!Array.isArray(values.targets)) invalid("targets is not a list");
  if (values.wrapUp !== null && (typeof values.wrapUp?.said !== "string" || typeof values.wrapUp.reviews !== "boolean")) invalid("wrapUp is neither null nor a recorded wrap-up");
  return { id: path.basename(folder), folder, valuesFile, stateFile, values, budget: values.budget, cap: values.maxParallelWorkers, wrapUp: values.wrapUp };
}

const logEvent = (run, line) => appendFileSync(path.join(run.folder, "events.log"), `${iso(Date.now())} ${line}\n`);

// The run decision logs in the working tree, by file name, which sorts them by run id.
const workingTreeLogs = () => (existsSync(decisionLogsDir) ? readdirSync(decisionLogsDir).filter((name) => name.endsWith(".md")).sort() : []);

// The entries of the run decision logs in the working tree whose status is still `awaiting review`, each with its log,
// its number, its question in one line and its confidence, in the order of the logs and their entries.
function awaitingReview() {
  return workingTreeLogs().flatMap((name) => {
    const log = relative(path.join(decisionLogsDir, name));
    return entriesOf(readFileSync(path.join(decisionLogsDir, name), "utf8"))
      .filter(({ fields }) => fields.get("Status")?.trim() === "awaiting review")
      .map(({ number, question, fields }) => ({ log, number, question, confidence: fields.get("Confidence")?.trim() ?? null }));
  });
}

// The latest run decision log, the one whose run id sorts last among the logs the working tree and every local and
// remote-tracking branch hold, found from git so that a checkout without the ignored runs folder sees it too: its path,
// null when there is none, or the problem that the working tree lacks it, naming the branches that hold it.
function latestLog() {
  const where = relative(decisionLogsDir);
  const refs = git(["for-each-ref", "--format=%(refname) %(refname:short) %(symref)", "refs/heads", "refs/remotes"]).stdout
    .split("\n").map((line) => line.split(" ")).filter(([full, , symref]) => full && !symref);
  const holders = new Map();
  if (refs.length) {
    // One lookup of every branch's log folder, relative to the project root; a branch without one reports it missing.
    const trees = spawnSync("git", ["cat-file", "--batch-check=%(objectname) %(objecttype)"], {
      cwd: root, encoding: "utf8", input: refs.map(([full]) => `${full}:./${where}\n`).join(""),
    });
    if (trees.error || trees.status !== 0) fail(`git cat-file failed: ${trees.error?.message ?? trees.stderr.trim()}`);
    const listed = new Map();
    trees.stdout.trimEnd().split("\n").forEach((line, index) => {
      const [tree, type] = line.split(" ");
      if (type !== "tree") return;
      if (!listed.has(tree)) listed.set(tree, git(["ls-tree", "--name-only", tree]).stdout.split("\n").filter((name) => name.endsWith(".md")));
      for (const name of listed.get(tree)) holders.set(name, [...(holders.get(name) ?? []), refs[index][1]]);
    });
  }
  const inTree = workingTreeLogs();
  const latest = [...inTree, ...holders.keys()].sort().at(-1);
  if (latest === undefined) return { log: null };
  const log = `${where}/${latest}`;
  if (inTree.includes(latest)) return { log };
  return { problem: `the latest run decision log ${log} is on ${holders.get(latest).join(", ")} and not in this checkout: merge that branch into this one, or check it out, first` };
}

// Whether the head of a log, the text before its first entry, leaves a run without targets something to resume, as the
// conventions give it: a goal, a list item before the `Not goals:` line of its `## Goals of the next run`, where a debrief
// wrote that section, and otherwise a task, a list item of its `## Queue left`.
function resumable(text) {
  const head = text.split(/^## \d+\. /m)[0];
  const section = (title) => head.split(/^(?=## )/m).find((part) => part.startsWith(`## ${title}\n`));
  const listsItem = (part) => /^\s*(?:[-*+]|\d+[.)])\s+\S/m.test(part);
  const goals = section("Goals of the next run");
  if (goals !== undefined) return listsItem(goals.split(/^\s*Not goals:/m)[0]);
  const queue = section("Queue left");
  return queue !== undefined && listsItem(queue);
}

// ---- Lanes ----

function laneName(name) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.endsWith(".lock")) fail(`lane name ${JSON.stringify(name)} must be letters, digits, dots, dashes and underscores; it also names the lane's branch`);
  return name;
}

// lanesDir is relative to the project root; <repo> stands for the project folder's name.
const lanePath = (settings, name) => path.join(path.resolve(root, settings.lanesDir.replaceAll("<repo>", path.basename(root))), name);

function requireWorktree(name, where) {
  const listed = git(["worktree", "list", "--porcelain"]).stdout.split("\n").filter((line) => line.startsWith("worktree ")).map((line) => realpathSync(line.slice("worktree ".length)));
  if (!listed.includes(realpathSync(where))) fail(`lane ${name}: ${where} exists but is not a worktree of this repository`);
}

// ---- Workers ----

const workerFolder = (run, id) => path.join(run.folder, "workers", id);

// The `file` of each numbered folder (w1, w2, ... or r1, r2, ...) in `dir` that has one, in number order.
function numbered(dir, file) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((id) => existsSync(path.join(dir, id, file)))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((id) => JSON.parse(readFileSync(path.join(dir, id, file), "utf8")));
}

const workersOf = (runFolder) => numbered(path.join(runFolder, "workers"), "worker.json");

function readWorker(run, id) {
  const file = path.join(workerFolder(run, id), "worker.json");
  if (!/^w\d+$/.test(id) || !existsSync(file)) fail(`${id} is no worker of run ${run.id}; \`status\` lists its workers`);
  return JSON.parse(readFileSync(file, "utf8"));
}

function readRecord(run, worker) {
  const file = path.join(workerFolder(run, worker.id), "record.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

// The data a waited-on session handed in, or null when it handed in none.
const readResult = (run, worker) => JSON.parse(readFileSync(path.join(workerFolder(run, worker.id), "result.json"), "utf8"));

const requireRecord = (run, worker) => readRecord(run, worker) ?? fail(`${worker.id} has no record yet: \`wait --worker ${worker.id}\` writes it once the worker has exited`);

// A worker is running while its pid's command line still names its own settings file, which the launcher process that runs
// its session is started with: a reused pid or a zombie does not.
function running(worker) {
  const listed = spawnSync("ps", ["-ww", "-o", "args=", "-p", String(worker.pid)], { encoding: "utf8" });
  if (listed.error) fail(`ps could not be run: ${listed.error.message}`);
  return listed.status === 0 && listed.stdout.includes(worker.settings);
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function waitForExit(worker) {
  if (!running(worker)) return;
  for (let polls = 1; alive(worker.pid); polls++) {
    if (polls % 25 === 0 && !running(worker)) return;
    sleep(200);
  }
}

function runningInLane(name) {
  if (!existsSync(runsDir)) return [];
  return readdirSync(runsDir).flatMap((id) => workersOf(path.join(runsDir, id))).filter((worker) => worker.lane === name && running(worker));
}

function readBrief(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    fail(`brief ${file} cannot be read: ${error.message}`);
  }
}

const briefPart = (brief) => ["---", "", "# Brief", "", brief.trim(), ""].join("\n");

// The usage gates every start obeys, a worker's or an advisor round's: the run's budget on the seven-day window and
// shortWindowPercent on the five-hour window. A missing or stale sensor lets the start through with a warning.
function usageGate(run, settings, what) {
  const sensor = readSensor();
  if (sensor.state !== "fresh") {
    logEvent(run, `warning ${what}: ${sensor.problem}; starting anyway`);
    return undefined;
  }
  const { five_hour: short, seven_day: week } = sensor.windows;
  if (week.used >= run.budget) return { gate: "budget", reason: `the seven-day window reads ${week.used}%, at or over the run's budget of ${run.budget}%` };
  if (short.used >= settings.shortWindowPercent && short.resetsAt > Date.now()) {
    return { gate: "short-window", reason: `the five-hour window reads ${short.used}%, at or over shortWindowPercent ${settings.shortWindowPercent}, until its reset at ${iso(short.resetsAt)}` };
  }
  return undefined;
}

const gateHints = {
  budget: "start no worker; let the running workers finish, write the records and stop",
  "short-window": "run `wait --reset` in the background and start the worker when it returns",
};

// What a worker start may not do: share a lane with a running worker, pass the run's cap, or pass a usage gate.
function refusals(run, settings, name) {
  const busy = runningInLane(name);
  if (busy.length) fail(`lane ${name} has a running worker: ${busy.map(({ id }) => id).join(", ")}; wait on it before starting another there`);
  const live = workersOf(run.folder).filter(running);
  if (live.length >= run.cap) {
    fail(`the run's cap of ${run.cap} parallel workers is reached: ${live.map((worker) => `${worker.id} (${worker.persona} in ${worker.lane})`).join(", ")} running; wait on one before starting another`);
  }
  const refused = usageGate(run, settings, "worker start");
  if (refused) fail(`${refused.reason}: ${gateHints[refused.gate]}`);
}

// The next numbered folder, <prefix>1, <prefix>2, ..., made in `dir`.
function allocate(dir, prefix) {
  mkdirSync(dir, { recursive: true });
  for (let number = readdirSync(dir).length + 1; ; number++) {
    try {
      mkdirSync(path.join(dir, `${prefix}${number}`));
      return `${prefix}${number}`;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}

// The worker threshold's share of the pinned model's window, at which a session the launcher started hands over.
const handoverLine = (pin, settings) => Math.floor((pin.contextWindow * settings.workerThreshold) / 100);

// The session's settings file in its folder: the context hook at its handover line, under both events, and `extra`.
function sessionSettings(folder, line, extra = {}) {
  const file = path.join(folder, "settings.json");
  const hook = { type: "command", command: `${shellQuote(process.execPath)} ${shellQuote(contextHook)} --limit ${line} --worker ${shellQuote(folder)}` };
  writeFileSync(file, `${JSON.stringify({ ...extra, hooks: { PostToolUse: [{ hooks: [hook] }], PostToolUseFailure: [{ hooks: [hook] }] } }, null, 2)}\n`);
  return file;
}

// Run a session in `cwd` to its end, with the folder's message.md as its first message and its stream and stderr kept
// beside it, without the run's mark or the orchestrator's compaction line in its environment and with `extraEnv` added.
// The caller audits it next.
function session(folder, cwd, argv, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.ORCHESTRATE_RUN;
  delete env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE;
  const stdio = [openSync(path.join(folder, "message.md"), "r"), openSync(path.join(folder, "stream.jsonl"), "w"), openSync(path.join(folder, "stderr.txt"), "w")];
  try {
    const ran = spawnSync("claude", argv, { cwd, stdio, env });
    if (ran.error) fail(`claude could not be started in ${cwd}: ${ran.error.message}`);
  } finally {
    for (const fd of stdio) closeSync(fd);
  }
}

// The launcher process a worker's start leaves running: it runs the worker's session, and counts as the worker, since its
// command line names the worker's settings file. It holds until the start has recorded its pid and sends the word to go.
// Its output goes to the worker's stderr.txt, where a failure before the session shows beside the stream's missing result.
const startWord = "go";
function detach(folder, settingsPath) {
  const stderr = openSync(path.join(folder, "stderr.txt"), "w");
  try {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "worker-session", settingsPath], {
      detached: true, stdio: ["pipe", "ignore", stderr], env: process.env,
    });
    child.on("error", () => {}); // a failed start shows as a missing pid
    if (child.pid === undefined) fail(`the launcher could not start the worker's process in ${folder}`);
    child.unref();
    return { pid: child.pid, go: () => child.stdin.end(startWord) };
  } finally {
    closeSync(stderr);
  }
}

// The arguments of a worker's session, from its record: its pin, no agent tool, background task or timed wake-up, its
// schema, its settings and, for a worker continued, the session it resumes.
const workerArgv = (worker) => [
  "-p", "--model", worker.pin.model, "--effort", worker.pin.effort, "--disallowedTools", ...workerDeniedTools, "--json-schema", JSON.stringify(schemas.worker),
  "--output-format", "stream-json", "--verbose", "--settings", worker.settings, ...(worker.resume ? ["--resume", worker.resume] : []),
];

// Start one worker in its lane at its pin: no agent tool or background task, the context hook at the pinned model's
// handover line, a scrubbed environment. The start returns at once: a detached launcher process runs the worker's
// session, and the worker counts as running from here. The worker's folder records its step, difficulty and pin, which
// every later operation on the worker takes from there.
function launch(run, settings, personas, { personaName, step, difficulty, pin, lane: given, base, kind, from, resume, message }) {
  const name = laneName(given);
  const persona = personas[personaName] ?? fail(`${from}'s persona ${personaName} has no persona file any more: restore it, or start a worker of another persona`);
  if (!onPath("claude")) fail("claude is not on PATH: install Claude Code or fix PATH");
  const where = lanePath(settings, name);
  const exists = existsSync(where);
  if (kind !== "start" && !exists) fail(`lane ${name} of ${from} no longer exists at ${where}`);
  if (kind === "start" && !exists && base === undefined) fail(`lane ${name} is new: give --base <ref> to make it from`);
  if (exists && base !== undefined) fail(`lane ${name} exists at ${where}: --base applies only to a new lane`);
  if (exists) {
    requireWorktree(name, where);
    if (!existsSync(path.join(where, workerContract))) fail(`lane ${name} has no ${workerContract}: bring the commit that installed the orchestrate skill into the lane`);
  } else if (git(["cat-file", "-e", `${base}:${workerContract}`], { allowFailure: true }).status !== 0) {
    fail(`--base ${base} names no commit that holds ${workerContract}: base the lane on a commit with the orchestrate skill installed`);
  }
  // A recorded wrap-up and the free-disk floor hold back new work only: a worker continued or succeeded is not refused.
  if (kind === "start" && run.wrapUp && !(run.wrapUp.reviews && exists)) {
    fail(`the run is wrapping up since ${run.wrapUp.at}, in the maintainer's words: ${JSON.stringify(run.wrapUp.said)}; it starts no ${run.wrapUp.reviews ? "worker in a new lane, only reviews in the lanes that exist" : "new worker"}`);
  }
  if (!exists) {
    const low = diskProblem(settings);
    if (low) fail(`${low}: start no new lane; remove the lanes nothing more is due in, and let the others finish`);
  }
  refusals(run, settings, name);
  if (!exists) {
    mkdirSync(path.dirname(where), { recursive: true });
    git(["worktree", "add", "-q", "-b", name, where, base]);
  }

  const id = allocate(path.join(run.folder, "workers"), "w");
  const folder = workerFolder(run, id);
  const line = handoverLine(pin, settings);
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: where }).stdout.trim();
  const facts = [
    "# Orchestrated worker", "",
    `- **Persona:** \`${personaName}\` (\`${persona.file}\`)`,
    `- **Step:** \`${step.name}\` of the project's workflow, at the difficulty \`${difficulty}\``,
    `- **Lane:** \`${name}\`, your working directory \`${where}\`, on branch \`${branch}\``,
    `- **Context window:** ${tokens(pin.contextWindow)} tokens`,
    `- **Handover line:** ${tokens(line)} tokens. A hook measures your context after every tool call and tells you when it reaches this line; hand over then, not on your own estimate.`,
    `- **Worker contract:** read \`${workerContract}\` in your lane before anything else; you hand in your result as the data it describes, once, at the end of your work.`,
    "", "## Persona description", "", persona.body, "",
    `## The step \`${step.name}\``, "",
    "What you follow on this step:", "", step.follows, "",
    "What proves the step done:", "", step.provenBy, "",
  ].join("\n");
  writeFileSync(path.join(folder, "message.md"), message(facts, "worker").join("\n"));
  // A worker new to its lane, a fresh start or a successor, gets a scout first; a continued worker already knows its way.
  if (kind !== "continue") {
    const scoutPersona = personas["worker-scout"];
    const scoutPin = pinOf(settings, scoutPersona);
    const scoutFacts = [
      readerFacts("scout", scoutPersona, scoutPin, handoverLine(scoutPin, settings), { name: "worker-scout", directory: "the lane the worker will work in, named below, as it is checked out" }),
      "# The worker you map for", "",
      `- **Persona:** \`${personaName}\` (\`${persona.file}\`)`, "", persona.body, "",
      `## The step \`${step.name}\``, "",
      "What the worker follows on this step:", "", step.follows, "",
      "What proves the step done:", "", step.provenBy, "",
      "## The lane", "", `\`${name}\`, at \`${where}\`, on branch \`${branch}\``, "",
    ].join("\n");
    readerFolder(folder, "scout", message(scoutFacts, "scout").join("\n"));
  }
  const settingsPath = sessionSettings(folder, line);
  writeFileSync(path.join(folder, "stream.jsonl"), "");
  let started;
  try {
    started = detach(folder, settingsPath);
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
  const { pid } = started;
  const record = { id, persona: personaName, step, difficulty, pin, lane: name, path: where, branch, kind, from: from ?? null, resume: resume ?? null, pid, settings: settingsPath, started: iso(Date.now()) };
  writeAtomic(path.join(folder, "worker.json"), `${JSON.stringify(record, null, 2)}\n`);
  started.go();
  logEvent(run, `worker ${kind}: ${id} ${personaName} on ${step.name} at ${difficulty} in ${name}${from ? ` from ${from}` : ""}, pid ${pid}`);
  return { worker: id, persona: personaName, step: step.name, difficulty, lane: name, path: where, branch, pid };
}

// ---- Audit ----

// A worker's questions, numbered Q1 onwards in the order of its result's `questions`, each with its parts.
const questionsOf = (data) => (data?.questions ?? []).map((question, index) => ({ ...question, question: `Q${index + 1}` }));
const lacks = (value) => typeof value !== "string" || !value.trim();
const named = (names) => names.map((name) => `\`${name}\``).join(", ");

// A `question` asks at least one question, and every question of a `question` or a `handover` has its parts.
function workerFailures(data) {
  if (data.status !== "question" && data.status !== "handover") return [];
  const questions = questionsOf(data);
  if (data.status === "question" && !questions.length) return ["the status is question, and the result's `questions` holds none"];
  return questions.flatMap((question) => {
    const lacking = questionParts.filter((part) => lacks(question[part]));
    return lacking.length ? [`${question.question} lacks its ${named(lacking)}`] : [];
  });
}

const missingParts = (data) => requiredContinuation.filter((part) => lacks(data.continuation?.[part]));

// The events of a session's stream, and a failure for each line that is not JSON.
function readStream(folder) {
  const events = [];
  const failures = [];
  for (const [index, line] of readFileSync(path.join(folder, "stream.jsonl"), "utf8").split("\n").entries()) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      failures.push(`stream.jsonl line ${index + 1} is not JSON`);
    }
  }
  return { events, failures };
}

// The names of the tools the session's assistant messages called, a subagent's among them.
const toolUses = (events) => events.filter((event) => event.type === "assistant")
  .flatMap((event) => (event.message?.content ?? []).filter((part) => part?.type === "tool_use").map((part) => part.name));

// Whether a session ran at its pin: the model its init event reports, and every effort level the context hook recorded.
function pinProof(folder, pin, init, toolCalls) {
  const failures = [];
  if (!init) failures.push("the stream has no init event: the session did not start; see stderr.txt");
  else if (init.model !== pin.model) failures.push(`the session ran on ${init.model}, not its pinned ${pin.model}`);
  const effortLog = path.join(folder, "effort.log");
  const levels = existsSync(effortLog) ? [...new Set(readFileSync(effortLog, "utf8").split("\n").filter(Boolean))] : [];
  for (const level of levels.filter((level) => level !== pin.effort)) failures.push(`effort ${level} was recorded, the pin is ${pin.effort}`);
  if (toolCalls && !levels.length) {
    failures.push(`the session made ${toolCalls} tool call${toolCalls === 1 ? "" : "s"} and the context hook recorded no effort: the hook did not run or its input carried no effort level, so neither the effort nor the handover line is proven; see stderr.txt`);
  }
  return { failures, levels };
}

// A session's record from its stream and what the hook recorded. Its result is the first structured output a result
// event carries: whatever a later turn, started by a late notice, hands in changes nothing but the usage totals, which
// sum every result event. A session that handed in nothing and whose last result is the usage limit's error is `limit`,
// with the window and the reset of the stream's last rejected rate-limit event. The role's own checks run on a result
// whose status its schema allows.
function audit(folder, pin, role, check = () => []) {
  const { events, failures } = readStream(folder);
  let init;
  let data;
  let last;
  let rejected;
  let results = 0;
  const usage = { input: 0, cacheCreation: 0, cacheRead: 0, output: 0 };
  let contextTokens = 0;
  for (const event of events) {
    if (event.type === "system" && event.subtype === "init") init ??= event;
    if (event.type === "rate_limit_event" && event.rate_limit_info?.status === "rejected") rejected = event.rate_limit_info;
    if (event.type === "result") {
      results++;
      last = event;
      if (data === undefined && event.structured_output !== null && typeof event.structured_output === "object") data = event.structured_output;
      usage.input += event.usage?.input_tokens ?? 0;
      usage.cacheCreation += event.usage?.cache_creation_input_tokens ?? 0;
      usage.cacheRead += event.usage?.cache_read_input_tokens ?? 0;
      usage.output += event.usage?.output_tokens ?? 0;
    }
    if (event.type !== "assistant") continue;
    const request = event.message?.usage;
    const measured = request ? (request.input_tokens ?? 0) + (request.cache_creation_input_tokens ?? 0) + (request.cache_read_input_tokens ?? 0) : 0;
    if (event.parent_tool_use_id == null && measured) contextTokens = measured;
  }
  const uses = toolUses(events);
  const proof = pinProof(folder, pin, init, uses.length);
  failures.push(...proof.failures);
  const agentCalls = [...new Set(uses.filter((name) => agentTools.includes(name)))];
  if (agentCalls.length) failures.push(`the stream holds a call to the agent tool: ${agentCalls.join(", ")}`);
  const statuses = schemas[role].properties.status.enum;
  let limit = null;
  if (!last) failures.push("the stream has no result: the session ended early; see stderr.txt");
  else if (data !== undefined) {
    if (!statuses.includes(data.status)) failures.push(`the result's status ${JSON.stringify(data.status)} is not one of ${statuses.join(", ")}`);
    else failures.push(...check(data));
  } else if (last.is_error === true && last.api_error_status === 429) {
    if (!rejected) failures.push("the usage limit cut the session, and its stream has no rejected rate-limit event naming the window; see stream.jsonl");
    else if (!limitWindows.includes(rejected.rateLimitType) || !Number.isFinite(rejected.resetsAt)) {
      failures.push(`the usage limit cut the session, and its rejected rate-limit event names the window ${JSON.stringify(rejected.rateLimitType ?? null)} with the reset ${JSON.stringify(rejected.resetsAt ?? null)}, not one of ${limitWindows.join(", ")} with a reset time; see stream.jsonl`);
    } else limit = { window: rejected.rateLimitType, resetsAt: iso(rejected.resetsAt * 1000) };
  } else failures.push("no result event carries structured output: the session handed in no result; see stream.jsonl");
  return {
    data: data ?? null,
    record: {
      session: init?.session_id ?? last?.session_id ?? null,
      model: init?.model ?? null,
      effort: proof.levels.length ? proof.levels.join(", ") : "unproven",
      status: failures.length ? "failed" : limit ? "limit" : data.status,
      reported: data?.status ?? null,
      failures,
      limit,
      contextTokens,
      contextPercent: Math.round((1000 * contextTokens) / pin.contextWindow) / 10,
      toolCalls: uses.length,
      usage: results ? usage : null,
    },
  };
}

// ---- The run decision log ----

const logFile = (run) => path.join(decisionLogsDir, `${run.id}.md`);
const readLog = (run) => (existsSync(logFile(run)) ? readFileSync(logFile(run), "utf8") : undefined);

// The `- **<field>:** <value>` lines of a log entry, each value with the lines that continue it, unchanged.
function fieldsOf(block) {
  const fields = new Map();
  let current;
  for (const line of block.split("\n")) {
    const field = line.match(/^- \*\*([^*\n]+):\*\*[ \t]?(.*)$/);
    if (field) fields.set((current = field[1]), field[2]);
    else if (current !== undefined) fields.set(current, `${fields.get(current)}\n${line}`);
  }
  for (const [name, value] of fields) fields.set(name, value.trimEnd());
  return fields;
}

// The log's entries: each `## <n>. <question>` section with its number, its question, its fields and its text unchanged.
const entriesOf = (log) => log.split(/^(?=## )/m).filter((part) => /^## \d+\. /.test(part)).map((part) => {
  const [, number, question] = part.match(/^## (\d+)\. (.*)$/m);
  return { number: Number(number), question: question.trim(), fields: fieldsOf(part), text: part.trimEnd() };
});

// Mark entry `number` as conflicting with entry `by`, on its own `Conflicts with` line.
function markConflict(log, number, by) {
  const earlier = entriesOf(log).find((entry) => entry.number === number) ?? fail(`entry ${number} of the run decision log is gone: entries are appended, never removed`);
  const lines = earlier.text.split("\n");
  const at = lines.findIndex((line) => line.startsWith("- **Conflicts with:**"));
  if (at >= 0) lines[at] = `${lines[at]}; entry ${by}`;
  else lines.push(`- **Conflicts with:** entry ${by}`);
  return log.replace(earlier.text, () => lines.join("\n"));
}

// An answer's `parked` and `conflictsWith` apply only when the advisor filled them in.
const parkedOf = (answer) => (lacks(answer.parked) ? undefined : answer.parked);
const conflictOf = (answer) => (Object.keys(answer.conflictsWith ?? {}).length ? answer.conflictsWith : undefined);

function entryText(number, answer, asked, round) {
  const conflict = conflictOf(answer);
  return [
    `## ${number}. ${answer.inOneLine.trim()}`, "",
    "- **Status:** awaiting review",
    `- **Question:** ${asked.question} of worker ${asked.worker} in lane ${asked.lane}`,
    `- **Options:** ${answer.options}`,
    `- **Choice:** ${answer.choice}`,
    `- **Sources:** ${answer.sources}`,
    `- **Confidence:** ${answer.confidence}`,
    "- **Landed in:** pending",
    `- **To reverse:** ${answer.toReverse}`,
    `- **Decided by:** advisor round ${round}`,
    ...(parkedOf(answer) ? [`- **Parked:** ${answer.parked}`] : []),
    ...(conflict ? [`- **Conflicts with:** entry ${conflict.entry}${lacks(conflict.why) ? "" : `: ${conflict.why}`}`] : []),
  ].join("\n");
}

// Append one entry per answer, numbered on from the log's highest, and mark each flagged conflict in the earlier entry too.
// The file is replaced in one write, composed again when it changed meanwhile, so an edit the orchestrator made is kept.
function writeEntries(run, round, questions, answers) {
  const asked = new Map(questions.map((question) => [question.key, question]));
  for (;;) {
    const before = readLog(run);
    let log = before ?? `# Decisions of run ${run.id}\n`;
    const highest = Math.max(0, ...entriesOf(log).map(({ number }) => number));
    const written = answers.map((answer, index) => {
      const number = highest + 1 + index;
      const question = asked.get(`${answer.worker} ${answer.question}`);
      if (conflictOf(answer)) log = markConflict(log, conflictOf(answer).entry, number);
      log = `${log.trimEnd()}\n\n${entryText(number, answer, question, round)}\n`;
      return { worker: question.worker, question: question.question, entry: number };
    });
    if (readLog(run) !== before) continue;
    mkdirSync(decisionLogsDir, { recursive: true });
    writeAtomic(logFile(run), log);
    return written;
  }
}

// ---- Advisor rounds ----

// The run's one advisor lock: a file holding the pid of the launcher that runs a round, taken over from one that no
// longer runs. The holder writes its pid as it creates the file, so an empty file is a holder still writing it.
function lock(run) {
  const file = path.join(run.folder, "advisor.lock");
  for (;;) {
    try {
      writeFileSync(file, `${process.pid}\n`, { flag: "wx" });
      return () => rmSync(file, { force: true });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    let holder;
    try {
      holder = readFileSync(file, "utf8").trim();
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (holder !== "" && !isWholeText(holder)) fail(`${file} holds ${JSON.stringify(holder)}, not a pid: remove it once no wait runs an advisor round`);
    if (holder === "" || alive(Number(holder))) {
      sleep(200);
      continue;
    }
    // Move the dead holder's lock aside, and put it back when another launcher took the lock in between.
    const aside = `${file}.${process.pid}`;
    try {
      renameSync(file, aside);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (readFileSync(aside, "utf8").trim() !== holder) linkSync(aside, file);
    else logEvent(run, `advisor lock: taken over from pid ${holder}, which no longer runs`);
    rmSync(aside);
  }
}

const roundsOf = (run) => numbered(path.join(run.folder, "advisors"), "record.json");

// The run's questions, from the workers' records, the later workers and the rounds' records: the entry of each answered
// one, and each open one with how many failed rounds it has been in. A question is open while its worker's record carries
// it, as a `question` or a `handover` does, no later worker continues or succeeds that worker, and no round answered it.
function questionState(run) {
  const workers = workersOf(run.folder);
  const followed = new Set(workers.filter(({ kind }) => kind !== "start").map(({ from }) => from));
  const answered = new Map();
  const failed = new Map();
  for (const round of roundsOf(run)) {
    for (const { worker, question, entry } of round.answered) answered.set(`${worker} ${question}`, entry);
    if (round.status === "failed") for (const { worker, question } of round.questions) failed.set(`${worker} ${question}`, (failed.get(`${worker} ${question}`) ?? 0) + 1);
  }
  const open = [];
  for (const worker of workers) {
    if (!readRecord(run, worker)?.questions.length || followed.has(worker.id)) continue;
    for (const { question, stop, options, sources } of questionsOf(readResult(run, worker))) {
      const key = `${worker.id} ${question}`;
      if (!answered.has(key)) open.push({ key, worker: worker.id, question, lane: worker.lane, path: worker.path, stop, options, sources, failures: failed.get(key) ?? 0 });
    }
  }
  return { answered, open };
}

// The facts of a read-only session, the same in every round of the run for the scout and the advisor of a round. `name` is
// the persona's own name where it differs from the role, and `directory` says where the session works.
const roundDirectory = `the project's checkout \`${root}\`, outside every lane; each asking worker's lane is added as a folder you may read`;
const readerFacts = (role, persona, pin, line, { name = role, directory = roundDirectory } = {}) => [
  `# Orchestrated ${role}`, "",
  `- **Persona:** \`${name}\` (\`${persona.file}\`)`,
  `- **Working directory:** ${directory}`,
  `- **Context window:** ${tokens(pin.contextWindow)} tokens`,
  `- **Handover line:** ${tokens(line)} tokens. A hook measures your context after every tool call and tells you when it reaches this line; hand over then, not on your own estimate.`,
  `- **Advisor contract:** read \`${advisorContract}\` before anything else; you hand in ${role === "scout" ? "a scout's" : "an advisor's"} result as the data it describes, once, at the end of your work.`,
  "", "## Persona description", "", persona.body, "",
].join("\n");

// The parts of a run every round reads: the run's targets, its queue and the maintainer's standing authorization.
function roundInputs(run) {
  if (!existsSync(path.join(root, advisorContract))) return { problem: `${advisorContract} is missing: install the orchestrate skill so the scout and the advisor can read their contract` };
  const command = existsSync(runCommandFile) ? readFileSync(runCommandFile, "utf8") : "";
  const authorization = command.match(/^## (?:\d+\. )?Standing authorization\b[^\n]*\n[\s\S]*?(?=^## |(?![\s\S]))/m)?.[0].trimEnd();
  if (!authorization) return { problem: `${relative(runCommandFile)} has no standing authorization section: restore it, since the launcher gives it to every advisor` };
  const queue = readFileSync(run.stateFile, "utf8").match(/^## Queue[ \t]*\n[\s\S]*?(?=^## |(?![\s\S]))/m)?.[0].trimEnd();
  if (!queue) return { problem: `${run.stateFile} has no ## Queue section: restore it, since the scout and the advisor read the run's queue` };
  const targets = ["## The run's targets", "", run.values.targets.join(" ") || "None: the run resumes the queue left in the latest run decision log.", ""].join("\n");
  return { targets, queue, authorization };
}

// Each open question's parts, unchanged from the worker's result, under its worker, number, lane and the lane's path.
const openQuestions = (questions) => questions.flatMap(({ worker, question, lane, path: where, stop, options, sources }) => [
  `## ${worker} ${question}: lane \`${lane}\` at \`${where}\``, "", `- **stop:** ${stop}`, `- **options:** ${options}`, `- **sources:** ${sources}`, "",
]);

function settledAnswers(log) {
  const entries = log === undefined ? [] : entriesOf(log);
  if (!entries.length) return ["# Settled answers", "", "No answer is settled in this run yet.", ""];
  return ["# Settled answers", "", "Each answer below binds you as an accepted decision does.", "", ...entries.flatMap(({ number, question, fields }) => [
    `## ${number}. ${question}`, "",
    ...["Choice", "Sources", "Confidence", "Landed in", "Parked"].filter((name) => fields.has(name)).map((name) => `- **${name}:** ${fields.get(name)}`),
    "",
  ])];
}

function answerFailures(data, given, log) {
  const failures = [];
  const answers = data.answers ?? [];
  const entries = new Set(log === undefined ? [] : entriesOf(log).map(({ number }) => number));
  const seen = new Set();
  for (const answer of answers) {
    const key = `${answer.worker} ${answer.question}`;
    if (!given.has(key)) {
      failures.push(`an answer names ${key}, a question the advisor was not given`);
      continue;
    }
    if (seen.has(key)) failures.push(`${key} is answered twice`);
    seen.add(key);
    const lacking = answerFields.filter((name) => lacks(answer[name]));
    if (lacking.length) failures.push(`the answer to ${key} lacks ${named(lacking)}`);
    else if (answer.inOneLine.includes("\n")) failures.push(`the answer to ${key} gives its \`inOneLine\` in more than one line`);
    const conflict = conflictOf(answer);
    if (conflict && !entries.has(conflict.entry)) {
      failures.push(`the answer to ${key}'s \`conflictsWith\` names no entry of the run decision log: ${JSON.stringify(conflict)}`);
    }
  }
  if (data.status === "done") for (const key of given) if (!seen.has(key)) failures.push(`the status is done and ${key} has no answer`);
  if (data.status === "handover" && !answers.length) failures.push("the status is handover and it gave no answer");
  return failures;
}

// The folder `<parent>/<role>` of a read-only session, made with its first message.
function readerFolder(parent, role, message) {
  const dir = path.join(parent, role);
  mkdirSync(dir);
  writeFileSync(path.join(dir, "message.md"), message);
  return dir;
}

// The scout's check: it fails unless it hands in a map.
const scoutCheck = (data) => (data.status === "done" && lacks(data.map) ? ["the scout's `map` is empty"] : []);

// One read-only session, a scout's or an advisor's, run in `cwd` with the given lanes added as folders to read, waited on and
// audited. Its folder holds its first message already, and gets its settings, stream, result and record.
function readerSession(dir, cwd, role, pin, settings, lanes, check) {
  const deny = [decisionLogsDir, runsDir].map((denied) => `Read(/${denied}/**)`);
  const settingsPath = sessionSettings(dir, handoverLine(pin, settings), { permissions: { deny } });
  session(dir, cwd, [
    "-p", "--model", pin.model, "--effort", pin.effort, "--tools", readingTools, "--strict-mcp-config", ...(lanes.length ? ["--add-dir", ...lanes] : []),
    "--json-schema", JSON.stringify(schemas[role]), "--output-format", "stream-json", "--verbose", "--settings", settingsPath,
  ]);
  const { record, data } = audit(dir, pin, role, check);
  writeAtomic(path.join(dir, "result.json"), `${JSON.stringify(data, null, 2)}\n`);
  writeAtomic(path.join(dir, "record.json"), `${JSON.stringify({ role, ...record }, null, 2)}\n`);
  return { record, data };
}

// One advisor round over the given open questions: the scout maps them, the advisor decides them from its assembled first
// message, and the launcher writes the answers that pass its checks into the run decision log. A failed round writes none.
// A round whose scout or advisor the usage limit cut is `limit`, not failed, and counts against no question.
function round(run, settings, personas, questions) {
  const id = allocate(path.join(run.folder, "advisors"), "r");
  const folder = path.join(run.folder, "advisors", id);
  const record = {
    round: id, questions: questions.map(({ worker, question, lane }) => ({ worker, question, lane })), status: "failed", failures: [], limit: null, answered: [], scout: null, advisor: null,
  };
  logEvent(run, `advisor round ${id}: ${questions.map(({ key }) => key).join(", ")}`);
  const finish = (status, outcome) => {
    record.status = status;
    if (status === "failed") record.failures.push(outcome);
    writeAtomic(path.join(folder, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
    logEvent(run, `advisor round ${id}: ${status === "answered" ? record.answered.map(({ worker, question, entry }) => `${worker} ${question} at entry ${entry}`).join(", ") : `${status}: ${outcome}`}`);
    return record;
  };
  const cut = (role, limit) => {
    record.limit = { role, ...limit };
    return finish("limit", `the usage limit cut the ${role} on the ${limit.window} window, until its reset at ${limit.resetsAt}`);
  };
  const inputs = roundInputs(run);
  if (inputs.problem) return finish("failed", inputs.problem);
  const lanes = [...new Set(questions.map(({ path: where }) => where))];
  const asked = openQuestions(questions);

  const pins = { scout: pinOf(settings, personas.scout), advisor: pinOf(settings, personas.advisor) };
  const scoutDir = readerFolder(folder, "scout",
    [readerFacts("scout", personas.scout, pins.scout, handoverLine(pins.scout, settings)), inputs.targets, inputs.queue, "", "# Open questions", "", ...asked].join("\n"));
  const scout = readerSession(scoutDir, root, "scout", pins.scout, settings, lanes, scoutCheck);
  record.scout = scout.record;
  if (scout.record.status === "limit") return cut("scout", scout.record.limit);
  if (scout.record.status !== "done") return finish("failed", `the scout failed: ${scout.record.failures.join("; ") || `it returned ${scout.record.reported}`}`);

  const log = readLog(run);
  const given = new Set(questions.map(({ key }) => key));
  const advisorDir = readerFolder(folder, "advisor", [
    readerFacts("advisor", personas.advisor, pins.advisor, handoverLine(pins.advisor, settings)), inputs.targets, inputs.authorization, "", "---", "",
    ...settledAnswers(log), "---", "",
    "# Map", "", scout.data.map, "", "---", "",
    "# Open questions", "", `Round \`${id}\`. Decide each question below and hand in your answers as the advisor contract describes.`, "", inputs.queue, "", ...asked,
  ].join("\n"));
  const advisor = readerSession(advisorDir, root, "advisor", pins.advisor, settings, lanes, (data) => (data.status === "failed" ? [] : answerFailures(data, given, log)));
  record.advisor = advisor.record;
  if (advisor.record.status === "limit") return cut("advisor", advisor.record.limit);
  if (advisor.record.status !== "done" && advisor.record.status !== "handover") {
    return finish("failed", `the advisor failed: ${advisor.record.failures.join("; ") || `it returned ${advisor.record.reported}`}`);
  }
  record.answered = writeEntries(run, id, questions, advisor.data.answers ?? []);
  return finish("answered");
}

// The worker's advice: the entries of its answered questions, those still open, and the state.
function advice(run, worker, refused) {
  const { answered, open } = questionState(run);
  const entries = readRecord(run, worker).questions.filter((question) => answered.has(`${worker.id} ${question}`))
    .map((question) => ({ question, entry: answered.get(`${worker.id} ${question}`) }));
  const left = open.filter((question) => question.worker === worker.id);
  if (refused) return { state: "refused", gate: refused.gate, reason: refused.reason, entries, open: left.map(({ question }) => question) };
  if (!left.length) return { state: "answered", entries, open: [] };
  return { state: "exhausted", entries, open: left.map(({ question }) => question), exhausted: left.filter(({ failures }) => failures >= failedRoundLimit).map(({ question }) => question) };
}

// Run advisor rounds, one at a time in the run, until the worker's questions all have entries, a usage gate refuses a
// round, or every question of it still open has been in three failed rounds. Each round takes every open question of the
// run that has not, and its sessions stay outside the parallel-worker cap. A round the usage limit cut on the five-hour
// window is held until its reset, outside the lock, and the rounds go on; one cut on the seven-day window ends them.
// Each round is gated by the budget as run.json holds it then, since the maintainer may change it while a wait is pending.
function advise(run, settings, personas, worker) {
  for (;;) {
    const release = lock(run);
    let held;
    try {
      const { open } = questionState(run);
      const mine = open.filter((question) => question.worker === worker.id);
      if (mine.every(({ failures }) => failures >= failedRoundLimit)) return advice(run, worker);
      const refused = usageGate({ ...run, budget: currentRun().budget }, settings, "advisor round");
      if (refused) return advice(run, worker, refused);
      const { status, limit } = round(run, settings, personas, open.filter(({ failures }) => failures < failedRoundLimit));
      if (status === "limit" && limit.window === "seven_day") {
        return advice(run, worker, { gate: "limit", reason: `the usage limit cut the round's ${limit.role} on the seven-day window, until its reset at ${limit.resetsAt}` });
      }
      if (status === "limit") held = limit;
    } finally {
      release();
    }
    if (held) holdForReset(run, `advisor round: the ${held.role}`, held);
  }
}

// ---- The reset wait ----

function resetMargin() {
  const raw = process.env.ORCHESTRATE_RESET_MARGIN_MS;
  if (raw === undefined) return 120_000;
  if (!isWholeText(raw)) fail(`ORCHESTRATE_RESET_MARGIN_MS must be a whole number of milliseconds, found ${JSON.stringify(raw)}`);
  return Number(raw);
}

function sleepUntil(until) {
  for (let left = until - Date.now(); left > 0; left = until - Date.now()) sleep(Math.min(left, 60_000));
}

// A session the usage limit cut on the five-hour window is returned once its reset plus the margin has passed, so the
// orchestrator is woken when it can act. A cut on the seven-day window returns at once: the run does not wait for it.
function holdForReset(run, what, limit) {
  const reset = Date.parse(limit.resetsAt);
  if (limit.window !== "five_hour" || reset <= Date.now()) return;
  const until = reset + resetMargin();
  logEvent(run, `${what}: the usage limit cut it on the five-hour window; holding until ${iso(until)}`);
  sleepUntil(until);
}

// Only the five-hour window is waited on: at the budget the run stops instead of waiting for the weekly reset.
function waitReset(run, settings) {
  const margin = resetMargin();
  const sensor = readSensor();
  if (sensor.state !== "fresh") {
    logEvent(run, `warning wait --reset: ${sensor.problem}; not waiting`);
    return { waited: [], warning: sensor.problem };
  }
  const { five_hour: short, seven_day: week } = sensor.windows;
  if (week.used >= run.budget) {
    fail(`the seven-day window reads ${week.used}%, at or over the run's budget of ${run.budget}%: the run does not wait for the weekly reset; finish the running workers, write the records and stop`);
  }
  if (!(short.used >= settings.shortWindowPercent && short.resetsAt > Date.now())) return { waited: [] };
  const until = short.resetsAt + margin;
  logEvent(run, `wait --reset: the five-hour window reads ${short.used}%; waiting until ${iso(until)}`);
  sleepUntil(until);
  return { waited: [{ window: "five_hour", used: short.used, line: settings.shortWindowPercent, resetsAt: iso(short.resetsAt) }], until: iso(until) };
}

// ---- Proving the pins ----

// Every pin of the project, each distinct model and effort once, with who has it: each persona's default, each offer's own
// pin and the orchestrator's.
function pinsOf(settings, personas, workflow) {
  const pins = new Map();
  const add = (model, effort, holder) => {
    const key = `${model} ${effort}`;
    if (!pins.has(key)) pins.set(key, { model, effort, holders: [] });
    pins.get(key).holders.push(holder);
  };
  for (const [name, persona] of Object.entries(personas)) add(persona.model, persona.effort, `persona ${name}`);
  for (const step of workflow.steps) for (const offer of step.offers) if (offer.model !== undefined) add(offer.model, offer.effort, `step ${step.name}'s offer ${offerLabel(offer)}`);
  add(settings.orchestratorModel, settings.orchestratorEffort, "the orchestrator");
  return [...pins.values()];
}

// A prove session registers the context hook only to record the effort: its one tool call stays far under any line.
const proveLine = Number.MAX_SAFE_INTEGER;
const proveMessage = "This session only proves which model and effort it runs at. Make exactly one tool call: read the file `message.md` in your working directory. Then answer with the one word `proven`, and do nothing more.\n";

// One session of a pin, in a folder of its own outside the project, removed afterwards.
function provePin(pin) {
  const folder = mkdtempSync(path.join(os.tmpdir(), "orchestrate-prove-"));
  try {
    writeFileSync(path.join(folder, "message.md"), proveMessage);
    session(folder, folder, [
      "-p", "--model", pin.model, "--effort", pin.effort, "--disallowedTools", ...agentTools,
      "--output-format", "stream-json", "--verbose", "--settings", sessionSettings(folder, proveLine),
    ]);
    const { events, failures } = readStream(folder);
    const init = events.find((event) => event.type === "system" && event.subtype === "init");
    const toolCalls = toolUses(events).length;
    const proof = pinProof(folder, pin, init, toolCalls);
    failures.push(...proof.failures);
    if (!toolCalls) failures.push("the session made no tool call, so no effort was recorded");
    // The folder is removed below, so a failed session's own answer, the text of its last result event, and its stderr
    // are given in its failure: a session the account refused says why only there.
    if (failures.length) {
      const answer = events.findLast((event) => event.type === "result")?.result;
      if (answer) failures.push(`its answer: ${answer}`);
      failures.push(`its stderr: ${readFileSync(path.join(folder, "stderr.txt"), "utf8").trim() || "empty"}`);
    }
    return { ...pin, reported: { model: init?.model ?? null, effort: proof.levels.join(", ") || null }, failures };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// ---- Operations ----

function check(args, { personas }) {
  parse(args, []);
  return { settings: relative(settingsFile), personas: Object.keys(personas) };
}

// Puts the usage sensor in the maintainer's status line, once per machine: copies it to ~/.claude, always, so a rerun
// brings the copy up to date, and wires it into ~/.claude/settings.json unless a status line command already runs it.
function installSensor(args) {
  parse(args, []);
  if (!existsSync(sensorSource)) fail(`the installed sensor ${relative(sensorSource)} is missing: install the orchestrate skill with rodeo install`);
  const settingsPath = path.join(claudeDir, "settings.json");
  let held = {};
  if (existsSync(settingsPath)) {
    try {
      held = JSON.parse(readFileSync(settingsPath, "utf8"));
    } catch (error) {
      fail(`${settingsPath} is not JSON (${error.message}): fix it, then install the sensor again`);
    }
  }
  const line = held.statusLine;
  let wired = "already";
  if (line === undefined) {
    held.statusLine = { type: "command", command: `${sensorCommand} > /dev/null` };
    wired = "as the status line";
  } else if (line?.type !== "command" || typeof line.command !== "string") {
    fail(`statusLine in ${settingsPath} is not a command (${JSON.stringify(line)}): put \`${sensorCommand} | <your status line command>\` in front of it by hand, or change it to a command and install the sensor again`);
  } else if (!line.command.includes(path.basename(sensorCopy))) {
    line.command = `${sensorCommand} | ${line.command}`;
    wired = "in front of the status line command";
  }
  mkdirSync(claudeDir, { recursive: true });
  writeWhole(sensorCopy, readFileSync(sensorSource, "utf8"));
  if (wired !== "already") writeWhole(settingsPath, `${JSON.stringify(held, null, 2)}\n`);
  return { sensor: sensorCopy, settings: settingsPath, wired, statusLine: held.statusLine };
}

function prove(args, { settings, personas, workflow }) {
  parse(args, []);
  if (!onPath("claude")) fail("claude is not on PATH: install Claude Code or fix PATH");
  const proven = pinsOf(settings, personas, workflow).map(provePin);
  const failed = proven.filter(({ failures }) => failures.length);
  if (failed.length) fail(failed.map(({ model, effort, holders, failures }) => `pin ${model} at ${effort}, held by ${holders.join(", ")}: ${failures.join("; ")}`).join("\n"));
  return { pins: proven.map(({ failures, ...pin }) => pin) };
}

function start(args, { settings }) {
  const { options, rest: targets } = parse(args, ["--budget", "--parallel"], { positional: true });
  const problems = [];
  const budget = options["--budget"] ?? String(defaultBudget);
  const parallel = options["--parallel"] ?? String(settings.maxParallelWorkers);
  problems.push(...[budgetProblem(budget), parallelProblem(parallel)].filter(Boolean));
  const dirty = git(["status", "--porcelain"]).stdout.trimEnd();
  if (dirty) problems.push(`the worktree has uncommitted changes: commit or remove them first:\n${dirty}`);
  if (!onPath("claude")) problems.push("claude is not on PATH: install Claude Code or fix PATH");
  const low = diskProblem(settings);
  if (low) problems.push(`${low}: free disk space`);
  const sensor = readSensor();
  if (sensor.problem) problems.push(sensor.problem);
  if (settings.reviewBeforeNextRun) {
    const waiting = awaitingReview();
    if (waiting.length) problems.push(`reviewBeforeNextRun is on and these decisions await review; set each to kept or reversed first:\n${waiting.map(({ log, number, question }) => `${log}: ${number}. ${question}`).join("\n")}`);
  }
  const latest = latestLog();
  if (latest.problem) problems.push(latest.problem);
  else if (!targets.length && latest.log === null) problems.push("no target was given and there is no run decision log to resume: name the work as targets, in your own words, after start");
  else if (!targets.length && !resumable(readFileSync(path.join(root, latest.log), "utf8"))) {
    problems.push(`no target was given and the head of the latest run decision log ${latest.log} leaves nothing to resume: no goal of the next run, or, where no debrief wrote goals, no task under \`## Queue left\`; name the work as targets, in your own words, after start, or write the goals of the next run into that log through a debrief`);
  }
  if (problems.length) fail(problems.join("\n"));

  const started = Date.now();
  const id = iso(started).replace(/[-:]/g, "");
  mkdirSync(runsDir, { recursive: true });
  const folder = path.join(runsDir, id);
  mkdirSync(folder);
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).stdout.trim();
  const values = { started: iso(started), branch, budget: Number(budget), maxParallelWorkers: Number(parallel), targets, wrapUp: null };
  writeAtomic(path.join(folder, "run.json"), `${JSON.stringify(values, null, 2)}\n`);
  writeFileSync(path.join(folder, "state.md"), [
    "---", "status: running", "---", "",
    `# Run ${id}`, "",
    "The run's budget, cap and any wrap-up are in run.json beside this file, which only the launcher writes. The orchestrator owns the status and this body, and writes them at every transition.", "",
    "## Queue", "", "## Lanes", "", "## Workers", "", "## Parked", "", "## Waits", "",
  ].join("\n"));
  const run = { id, folder };
  logEvent(run, `start: run on ${branch}, budget ${budget}, cap ${parallel}, targets ${targets.join(" ") || "(none: resume)"}`);
  process.stdout.write(`${JSON.stringify({ run: id, folder, budget: Number(budget), maxParallelWorkers: Number(parallel), targets }, null, 2)}\n`);
  const prompt = [runCommand, ...targets].join(" ");
  const session = spawnSync("claude", ["--model", settings.orchestratorModel, "--effort", settings.orchestratorEffort, prompt], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ORCHESTRATE_RUN: folder, CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: String(settings.orchestratorThreshold) },
  });
  if (session.error) fail(`claude could not start: ${session.error.message}`);
  logEvent(run, `start: the orchestrator's session ended with exit ${session.status}`);
  return { exit: session.status ?? 1 };
}

const confidences = ["low", "moderate", "high"];

// What a debrief takes up, in a fresh session after a run: the latest log and every entry awaiting review, lowest
// confidence first, then by run id and number.
function debrief(args) {
  parse(args, []);
  if (process.env.ORCHESTRATE_RUN) fail(`ORCHESTRATE_RUN is set: a debrief runs in a fresh session after a run, not in the run's own; start a new session outside the run`);
  const latest = latestLog();
  if (latest.problem) fail(latest.problem);
  const waiting = awaitingReview();
  const unknown = waiting.filter(({ confidence }) => !confidences.includes(confidence));
  if (unknown.length) {
    fail(`these entries give a confidence other than ${confidences.join(", ")}; correct each to one of them:\n${unknown.map(({ log, number, question, confidence }) => `${log}: ${number}. ${question} (${JSON.stringify(confidence)})`).join("\n")}`);
  }
  const order = (entry) => confidences.indexOf(entry.confidence);
  return {
    latestLog: latest.log,
    awaitingReview: waiting.sort((a, b) => order(a) - order(b) || a.log.localeCompare(b.log) || a.number - b.number),
  };
}

function status(args) {
  const current = args[0] === "--current";
  parse(current ? args.slice(1) : args, []);
  const run = currentRun();
  if (current) return { run: run.id, folder: run.folder, values: run.values, status: frontmatter(readFileSync(run.stateFile, "utf8"), run.stateFile).status ?? null };
  return {
    run: run.id,
    workers: workersOf(run.folder).map((worker) => ({
      worker: worker.id, persona: worker.persona, step: worker.step.name, difficulty: worker.difficulty, lane: worker.lane, state: running(worker) ? "running" : "exited", status: readRecord(run, worker)?.status ?? null,
    })),
  };
}

// The offer of the persona on the step that --difficulty names, or the persona's only offer there.
function offerOf(step, personaName, difficulty) {
  const offers = step.offers.filter(({ persona }) => persona === personaName);
  const listed = step.offers.map(offerLabel).join(", ");
  if (!offers.length) fail(`step ${step.name} does not offer the persona ${personaName}: its offers are ${listed}`);
  if (difficulty !== undefined) return offers.find((offer) => offer.difficulty === difficulty) ?? fail(`step ${step.name} has no offer ${personaName} at ${difficulty}: its offers are ${listed}`);
  if (offers.length > 1) fail(`step ${step.name} offers ${personaName} at ${offers.map((offer) => offer.difficulty).join(" and ")}: name one with --difficulty`);
  return offers[0];
}

function workerStart(args, { settings, personas, workflow }) {
  const { options } = parse(args, ["--step", "--persona", "--difficulty", "--lane", "--base", "--brief"]);
  required(options, "--step", "--persona", "--lane", "--brief");
  const run = currentRun();
  const personaName = options["--persona"];
  if (Object.hasOwn(reserved, personaName)) fail(`the ${personaName} persona ${reserved[personaName]}: start a worker of another persona`);
  if (!Object.hasOwn(personas, personaName)) fail(`no persona file ${relative(path.join(personasDir, `${personaName}.md`))}: the launcher starts only the personas agreed in the setup (${Object.keys(personas).join(", ") || "none"})`);
  const step = workflow.steps.find(({ name }) => name === options["--step"])
    ?? fail(`the workflow file has no step ${options["--step"]}: its steps are ${workflow.steps.map(({ name }) => name).join(", ")}`);
  const offer = offerOf(step, personaName, options["--difficulty"]);
  const brief = readBrief(options["--brief"]);
  return launch(run, settings, personas, {
    personaName, step: { name: step.name, follows: step.follows, provenBy: step.provenBy }, difficulty: offer.difficulty,
    pin: pinOf(settings, offer.model === undefined ? personas[personaName] : offer),
    lane: options["--lane"], base: options["--base"], kind: "start", message: (facts) => [facts, briefPart(brief)],
  });
}

// The entries for a worker's questions, unchanged and in its questions' order, once every question has one.
function entriesFor(run, worker, record) {
  const { answered } = questionState(run);
  const missing = record.questions.filter((question) => !answered.has(`${worker.id} ${question}`));
  if (missing.length) {
    fail(`${worker.id}'s ${missing.join(", ")} ${missing.length === 1 ? "has" : "have"} no entry in the run decision log yet: wait on ${worker.id} again, or park its lane when its advice is exhausted`);
  }
  const entries = entriesOf(readLog(run) ?? fail(`${relative(logFile(run))} is missing, though the rounds' records name entries in it`));
  const given = record.questions.map((question) => {
    const number = answered.get(`${worker.id} ${question}`);
    return (entries.find((entry) => entry.number === number) ?? fail(`entry ${number}, for ${worker.id}'s ${question}, is missing from ${relative(logFile(run))}`)).text;
  });
  return given.flatMap((text) => [text, ""]);
}

// The next message of a worker whose questions all have entries: the log's path, then its entries unchanged, in its order.
function answersMessage(run, worker, record) {
  if (record.status !== "question") fail(`${worker.id}'s record is ${record.status}, not question: --answers continues a worker with the entries for its questions`);
  return [`The advisor decided your questions. The run decision log is \`${logFile(run)}\`; your entries in it follow, unchanged, in your questions' order.`, "", ...entriesFor(run, worker, record)].join("\n");
}

// What a continued worker and a successor keep from the worker they follow: its persona, step, difficulty, pin and lane.
const kept = (from) => ({ personaName: from.persona, step: from.step, difficulty: from.difficulty, pin: from.pin, lane: from.lane });

function workerContinue(args, { settings, personas }) {
  const { options } = parse(args, ["--worker", "--brief"], { flags: ["--answers"] });
  required(options, "--worker");
  if ((options["--brief"] === undefined) === (options["--answers"] === undefined)) fail("worker continue takes either --brief <file> or --answers");
  const run = currentRun();
  const from = readWorker(run, options["--worker"]);
  const record = requireRecord(run, from);
  if (!record.session) fail(`${from.id} has no session to resume: its stream holds no session id`);
  const message = options["--answers"] ? answersMessage(run, from, record) : readBrief(options["--brief"]);
  return launch(run, settings, personas, { ...kept(from), kind: "continue", from: from.id, resume: record.session, message: () => [message] });
}

function workerSuccessor(args, { settings, personas }) {
  const { options } = parse(args, ["--of", "--brief"]);
  required(options, "--of", "--brief");
  const run = currentRun();
  const from = readWorker(run, options["--of"]);
  const record = requireRecord(run, from);
  if (record.status !== "handover") fail(`${from.id} did not hand over (its record's status is ${record.status}): a successor starts only from a complete handover`);
  if (record.missingParts.length) fail(`${from.id}'s handover misses ${record.missingParts.join(", ")}: continue it with \`worker continue --worker ${from.id}\` and ask for them`);
  // The answers to the handover's questions follow the continuation in the successor's message, not in its scout's.
  const answers = record.questions.length ? ["# The answers to your predecessor's questions", "",
    `The advisor decided the questions worker ${from.id} handed over with. The run decision log is \`${logFile(run)}\`; its entries for them follow, unchanged, in its questions' order.`,
    "", ...entriesFor(run, from, record)] : [];
  const { continuation } = readResult(run, from);
  const parts = continuationParts.filter((part) => continuation[part] !== undefined).flatMap((part) => [`## ${part}`, "", continuation[part], ""]);
  const brief = readBrief(options["--brief"]);
  return launch(run, settings, personas, {
    ...kept(from), kind: "successor", from: from.id,
    // The successor continues from the continuation; its scout maps for the successor and is told so.
    message: (facts, reader) => [facts, "---", "", ...(reader === "worker"
      ? ["# Your predecessor's continuation", "", `Worker ${from.id} handed over. Continue from its continuation, each part unchanged under its name.`]
      : ["# The predecessor's continuation", "", `Worker ${from.id} handed over. The worker you map for starts from its continuation, each part unchanged under its name.`]),
    "", ...parts, ...(reader === "worker" ? answers : []), briefPart(brief)],
  });
}

// A worker scout's outcome from its record: `mapped` when it passed with a map, else `none` with the cause.
function scoutOutcome(record) {
  if (record.status === "done") return { state: "mapped" };
  const cause = record.status === "limit"
    ? `the usage limit cut the scout on the ${record.limit.window} window, until its reset at ${record.limit.resetsAt}`
    : `the scout failed: ${record.failures.join("; ") || `it returned ${record.reported}`}`;
  return { state: "none", cause };
}

// The line that ends a worker's first message under its scout's map.
const mapHint = "This map is a scout's hint and a starting point. Check a passage before you rely on it: the brief and the code win over the map.";

// What `worker start`, `successor` and `continue` leave running, not an operation of the orchestrator's: it waits for the
// start's word, runs the worker's scout when the worker has one, and ends the worker's first message with its map when the
// scout gave one. Then it runs the worker's session in its lane to its end. A worker never waits on a failed scout.
function workerSession([settingsPath], { settings, personas }) {
  if (settingsPath === undefined) fail("worker-session takes the worker's settings file; the worker operations start it");
  if (readFileSync(0, "utf8") !== startWord) fail("worker-session did not get the start's word to go: the start that made it did not record the worker");
  const folder = path.dirname(settingsPath);
  const worker = JSON.parse(readFileSync(path.join(folder, "worker.json"), "utf8"));
  const scoutDir = path.join(folder, "scout");
  if (existsSync(scoutDir)) {
    const scout = readerSession(scoutDir, worker.path, "scout", pinOf(settings, personas["worker-scout"]), settings, [], scoutCheck);
    const outcome = scoutOutcome(scout.record);
    if (outcome.state === "mapped") appendFileSync(path.join(folder, "message.md"), ["", "---", "", "# A scout's map", "", mapHint, "", scout.data.map, ""].join("\n"));
    else logEvent(currentRun(), `worker scout: ${worker.id} has no map, and its session starts without one: ${outcome.cause}`);
  }
  session(folder, worker.path, workerArgv(worker), workerEnv);
  return {};
}

function worker(args, config) {
  const [sub, ...rest] = args;
  const subs = { start: workerStart, continue: workerContinue, successor: workerSuccessor };
  if (!Object.hasOwn(subs, sub ?? "")) fail(`worker needs one of ${Object.keys(subs).join(", ")}`);
  return subs[sub](rest, config);
}

// A scouted worker's `scout`: its outcome and usage totals from the scout's record, which the worker's process wrote.
function scoutRecord(folder) {
  const file = path.join(folder, "scout/record.json");
  if (!existsSync(file)) return { state: "none", cause: "the worker's process ended before the scout's record: see stderr.txt" };
  const record = JSON.parse(readFileSync(file, "utf8"));
  return { ...scoutOutcome(record), usage: record.usage };
}

function wait(args, { settings, personas }) {
  if (args.length === 1 && args[0] === "--reset") return waitReset(currentRun(), settings);
  const { options } = parse(args, ["--worker"]);
  required(options, "--worker");
  const run = currentRun();
  const worker = readWorker(run, options["--worker"]);
  waitForExit(worker);
  const folder = workerFolder(run, worker.id);
  const audited = audit(folder, worker.pin, "worker", workerFailures);
  const record = {
    worker: worker.id, persona: worker.persona, step: worker.step.name, difficulty: worker.difficulty, pin: worker.pin, lane: worker.lane, ...audited.record,
    ...(existsSync(path.join(folder, "scout")) ? { scout: scoutRecord(folder) } : {}),
    questions: ["question", "handover"].includes(audited.record.status) ? questionsOf(audited.data).map(({ question }) => question) : [],
    missingParts: audited.record.reported === "handover" ? missingParts(audited.data) : [],
  };
  writeAtomic(path.join(folder, "result.json"), `${JSON.stringify(audited.data, null, 2)}\n`);
  writeAtomic(path.join(folder, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
  logEvent(run, `wait: ${worker.id} ${record.status}${record.failures.length ? `: ${record.failures.join("; ")}` : ""}${record.limit ? `: ${record.limit.window} until ${record.limit.resetsAt}` : ""}`);
  if (record.status === "limit") holdForReset(run, `wait: ${worker.id}`, record.limit);
  if (!record.questions.length) return record;
  record.advice = advise(run, settings, personas, worker);
  writeAtomic(path.join(folder, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
  logEvent(run, `wait: ${worker.id} advice ${record.advice.state}${record.advice.reason ? `: ${record.advice.reason}` : ""}`);
  return record;
}

function result(args) {
  const { options } = parse(args, ["--worker"]);
  required(options, "--worker");
  const run = currentRun();
  const worker = readWorker(run, options["--worker"]);
  return { record: requireRecord(run, worker), result: readResult(run, worker) };
}

function lane(args, { settings }) {
  if (args[0] !== "remove") fail("lane needs remove");
  const { options } = parse(args.slice(1), ["--lane"]);
  required(options, "--lane");
  const name = laneName(options["--lane"]);
  const where = lanePath(settings, name);
  if (!existsSync(where)) fail(`lane ${name}: no lane at ${where}`);
  requireWorktree(name, where);
  const busy = runningInLane(name);
  if (busy.length) fail(`lane ${name} has a running worker: ${busy.map(({ id }) => id).join(", ")}; wait on it first`);
  const dirty = git(["status", "--porcelain"], { cwd: where }).stdout.trimEnd();
  if (dirty) fail(`lane ${name} has uncommitted changes; commit or remove them first:\n${dirty}`);
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: where }).stdout.trim();
  const unique = git(["rev-list", "HEAD", "--not", `--exclude=${branch}`, "--branches", "--remotes"], { cwd: where }).stdout.trim().split("\n").filter(Boolean);
  if (unique.length) {
    fail(`lane ${name} holds ${unique.length} commit${unique.length === 1 ? "" : "s"} on no other branch or remote (${unique.map((sha) => sha.slice(0, 12)).join(", ")}): push or merge ${unique.length === 1 ? "it" : "them"} first`);
  }
  git(["worktree", "remove", where]);
  return { lane: name, removed: where, branch };
}

// The maintainer's words, which every change to a running run carries.
function said(options) {
  const words = options["--said"];
  if (words === undefined || !words.trim()) fail("--said is required: give the maintainer's own words for the change, which the run's events log keeps");
  return words.trim();
}

// Replace the run's values in one write, keeping every other value.
const writeValues = (run, changes) => writeAtomic(run.valuesFile, `${JSON.stringify({ ...run.values, ...changes }, null, 2)}\n`);

function runSet(args) {
  const { options } = parse(args, ["--budget", "--parallel", "--said"]);
  const words = said(options);
  if (options["--budget"] === undefined && options["--parallel"] === undefined) fail("run set needs --budget, --parallel or both: the value the maintainer changed");
  const problems = [
    options["--budget"] === undefined ? undefined : budgetProblem(options["--budget"]),
    options["--parallel"] === undefined ? undefined : parallelProblem(options["--parallel"]),
  ].filter(Boolean);
  if (problems.length) fail(problems.join("\n"));
  const run = currentRun();
  const changes = {
    ...(options["--budget"] === undefined ? {} : { budget: Number(options["--budget"]) }),
    ...(options["--parallel"] === undefined ? {} : { maxParallelWorkers: Number(options["--parallel"]) }),
  };
  writeValues(run, changes);
  logEvent(run, `run set: ${Object.entries(changes).map(([key, value]) => `${key} ${run.values[key]} to ${value}`).join(", ")}; the maintainer said ${JSON.stringify(words)}`);
  return { run: run.id, values: { ...run.values, ...changes } };
}

function runWrapUp(args) {
  const { options } = parse(args, ["--said"], { flags: ["--reviews"] });
  const words = said(options);
  const run = currentRun();
  const wrapUp = { at: iso(Date.now()), said: words, reviews: options["--reviews"] === true };
  writeValues(run, { wrapUp });
  logEvent(run, `run wrap-up: ${wrapUp.reviews ? "no worker in a new lane; reviews go on" : "no new worker"}; the maintainer said ${JSON.stringify(words)}`);
  return { run: run.id, wrapUp };
}

function runOperation(args) {
  const [sub, ...rest] = args;
  const subs = { set: runSet, "wrap-up": runWrapUp };
  if (!Object.hasOwn(subs, sub ?? "")) fail(`run needs one of ${Object.keys(subs).join(", ")}`);
  return subs[sub](rest);
}

const operations = { check, "install-sensor": installSensor, prove, start, debrief, status, worker, "worker-session": workerSession, wait, result, lane, run: runOperation };

const [operation, ...args] = process.argv.slice(2);
try {
  const config = configuration();
  if (!Object.hasOwn(operations, operation ?? "")) fail(`unknown or missing operation ${JSON.stringify(operation ?? null)}; operations: ${Object.keys(operations).join(", ")}`);
  const facts = operations[operation](args, config);
  if (operation === "start") process.exitCode = facts.exit;
  else process.stdout.write(`${JSON.stringify(facts, null, 2)}\n`);
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
