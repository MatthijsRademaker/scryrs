#!/usr/bin/env node
// The run-state hook: after a compaction or a resume, it puts the run's values and state back in front of the orchestrator.
//
// The project's settings register it under SessionStart for `compact` and `resume`. It does nothing in a session
// outside a run: only the orchestrator's session carries ORCHESTRATE_RUN, which the launcher's `start` sets and
// removes from every worker it starts. The run's budget, its cap and a recorded wrap-up come first, from the run.json
// only the launcher writes, so that the maintainer's word survives a compaction; the run's state.md follows.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const run = process.env.ORCHESTRATE_RUN;
if (run) {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    if (input.hook_event_name === "SessionStart" && ["compact", "resume"].includes(input.source)) {
      const file = path.join(run, "state.md");
      if (!existsSync(file)) throw new Error(`${file} is missing: the run's state is gone; the run cannot resume from it`);
      const valuesFile = path.join(run, "run.json");
      if (!existsSync(valuesFile)) throw new Error(`${valuesFile} is missing: the run's values are gone; the run cannot resume from them`);
      const { budget, maxParallelWorkers, wrapUp } = JSON.parse(readFileSync(valuesFile, "utf8"));
      const values = [
        `The orchestrate run's values, from ${valuesFile}, which only the launcher changes, with the maintainer's words:`, "",
        `- Budget: ${budget}% of the weekly usage window`,
        `- Parallel-worker cap: ${maxParallelWorkers}`,
        wrapUp
          ? `- Wrap-up: recorded at ${wrapUp.at}, ${wrapUp.reviews ? "keeping the reviews" : "starting no new worker"}, in the maintainer's words: ${JSON.stringify(wrapUp.said)}`
          : "- Wrap-up: none recorded",
      ].join("\n");
      const additionalContext = `${values}\n\nThe orchestrate run's state, from ${file}. Resume the run from it.\n\n${readFileSync(file, "utf8")}`;
      process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } })}\n`);
    }
  } catch (error) {
    process.stderr.write(`run-state hook: ${error.message}\n`);
    process.exitCode = 1;
  }
}
