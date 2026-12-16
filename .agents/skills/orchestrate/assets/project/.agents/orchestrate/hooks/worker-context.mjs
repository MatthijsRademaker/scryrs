#!/usr/bin/env node
// The worker context hook: tells a session the launcher started, a worker, a scout or an advisor, to hand over at its line.
//
//   worker-context.mjs --limit <tokens> --worker <session folder>
//
// The launcher registers it for each session it starts, under PostToolUse and PostToolUseFailure, in a settings file
// in the session's folder; nothing else installs it. It records the effort level the hook input reports, which the
// launcher's `wait` and `prove` check against the pinned effort, and measures the context of the main thread's last request from the
// transcript. A headless session sees no context figure, so it hands over when this hook tells it to. Under the line
// it prints nothing; at or over it, it blocks with the handover instruction, which the session sees as hook feedback.
// The instruction names no particular contract: each session's first message names its own.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

const events = ["PostToolUse", "PostToolUseFailure"];

function options(args) {
  const values = {};
  for (let at = 0; at < args.length; at += 2) values[args[at]] = args[at + 1];
  const limit = values["--limit"];
  if (!/^\d+$/.test(limit ?? "") || Number(limit) <= 0) throw new Error(`--limit must be a positive whole number of tokens, found ${JSON.stringify(limit ?? null)}`);
  const worker = values["--worker"];
  if (!worker || !existsSync(worker)) throw new Error(`--worker must name the session's folder, found ${JSON.stringify(worker ?? null)}`);
  return { limit: Number(limit), worker };
}

// The context one request carried: fresh input plus cache writes and cache reads, of the main thread's last request.
function contextTokens(transcript) {
  let tokens = 0;
  for (const [index, line] of readFileSync(transcript, "utf8").split("\n").entries()) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      // A measurement that skipped a line could report less context than the worker has.
      throw new Error(`${transcript} line ${index + 1} is not JSON`);
    }
    if (entry.type !== "assistant" || entry.isSidechain) continue;
    const usage = entry.message?.usage;
    const measured = usage ? (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) : 0;
    if (measured) tokens = measured;
  }
  return tokens;
}

try {
  const { limit, worker } = options(process.argv.slice(2));
  const input = JSON.parse(readFileSync(0, "utf8"));
  if (!events.includes(input.hook_event_name)) throw new Error(`registered for ${events.join(" and ")}, ran on ${JSON.stringify(input.hook_event_name)}`);
  const level = input.effort?.level;
  if (level) appendFileSync(path.join(worker, "effort.log"), `${level}\n`);
  const tokens = contextTokens(input.transcript_path);
  if (tokens >= limit) {
    const reason = `Context handover: this session's context is ${tokens.toLocaleString("en-US")} tokens, at or past your handover line of ${limit.toLocaleString("en-US")}. `
      + "Finish the step in hand and start nothing new. Then hand in your result with the status `handover`, as your contract describes.";
    process.stdout.write(`${JSON.stringify({ decision: "block", reason, hookSpecificOutput: { hookEventName: input.hook_event_name } })}\n`);
  }
} catch (error) {
  // A non-blocking hook error: the harness records it, and the session carries on.
  process.stderr.write(`worker context hook: ${error.message}\n`);
  process.exitCode = 1;
}
