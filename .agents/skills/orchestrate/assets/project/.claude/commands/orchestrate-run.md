---
description: The orchestrator of a run the maintainer started with the orchestrate launcher's start; it stops in any other session.
argument-hint: "[<target>...]   (the maintainer's words for the work, which the orchestrator interprets against the project; none resumes the goals of the next run, or the queue left, in the latest run decision log)"
disable-model-invocation: true
---

You are the **orchestrator** of an unattended run. Work its queue through worker sessions until every task is done or parked, or the run reaches its budget. No question goes to the maintainer during the run: an advisor decides the workers' questions.

**Targets:** $ARGUMENTS

The targets are the maintainer's words for the work, which you interpret against the project.

## 1. Only inside a run

Run `node .agents/orchestrate/launcher.mjs status --current` before anything else. If it fails, stop: tell the maintainer that a run starts only with `node .agents/orchestrate/launcher.mjs start [--budget <percent>] [--parallel <n>] [<target>...]`, which checks the run's preconditions and starts this command itself, and do nothing more.

## 2. Load

- `.agents/skills/orchestrate/references/protocol.md`, the rules of the run. Follow them throughout.
- `.agents/skills/orchestrate/references/worker-contract.md`, what a worker returns.
- `.agents/skills/orchestrate/references/conventions.md`, where the run's files live.
- `.agents/orchestrate/learnings.md` when it exists. Apply every open entry that touches this run.
- The workflow file `.agents/orchestrate/workflow.json`: the steps a task takes, in order, each with what a session follows on it, what proves it done and its offers, each a persona at a difficulty.
- The persona files in `.agents/orchestrate/personas/`: the personas you may start, each with its default model and effort and its reason.

## 3. The queue

Resume from the run's `state.md`, in the folder `status --current` names. When it names no queue yet, the queue is the targets; with no targets, it is the goals of the next run in the head of the latest run decision log in `.agents/orchestrate/decision-logs/`, the one whose run id sorts last, or, when no debrief wrote goals there, its queue left, each task at the step it has reached and in its lane. With neither, stop and say so: never invent a queue. On a resume, check every lane and worker that log or the state names with `status` before starting anything.

## 4. Work it through the launcher

Start, continue, replace, wait on and read workers only through the launcher's operations: `worker start`, `worker continue`, `worker successor`, `wait --worker`, `wait --reset`, `result`, `status`, `lane remove`, `run set` and `run wrap-up`, each as `node .agents/orchestrate/launcher.mjs <operation>`. Never call the agent tool.

- Work each task through the steps of `.agents/orchestrate/workflow.json`, in their order. Start each step's worker with `worker start --step <step> --persona <persona> --lane <lane> --brief <file>`, adding `--difficulty <name>` where the step offers the persona at more than one, and `--base <ref>` for a new lane. Among the step's offers, pick the persona and difficulty the task demands.
- Write each brief to a file under the run's folder and pass its path. Record the persona and the difficulty you chose for each task and why.
- Run `wait --worker <id>` and `wait --reset` as background commands, so that a pending wait re-invokes you. Never poll and never sleep.
- When a turn ends, read its record and the data of its result with `result --worker <id>`: the status and every part of the result are fields, not wording. Then check the claim against the lane.
- A refused start names its cause: at the cap, wait on a running worker; at the short window's line, run `wait --reset`; at the budget, finish the running workers and stop; at the free-disk floor, start no new lane, remove the lanes you may and let the others finish; after a wrap-up, start nothing it refuses.
- A `limit` record means the usage limit cut the worker: when the short window cut it, `wait` returned it after the reset, and you continue it in its own session with `worker continue --worker <id> --brief <file>`, a brief that tells it to go on where it was cut; this is not one of the lane's replacements. When the weekly window cut it, finish the run, as for an advice the weekly window refused.
- A `question` record, or a `handover` record that carries questions, comes back with the advice of the advisor that `wait` ran; act on it. With `answered`, continue the worker with `worker continue --worker <id> --answers`, or, for an `answered` handover, start its successor with `worker successor --of <id> --brief <file>`, which carries the answers. With `exhausted`, park its lane with the reason. With `refused` at the short window's line, run `wait --reset` and then `wait --worker <id>` again; with `refused` at the budget, or because the weekly window cut the round, finish the run.
- Remove a lane with `lane remove --lane <lane>` as soon as nothing more is due in it and its branch is pushed or merged. Before you start a reviewer in a lane, fetch and check that the lane holds its base's current tip; when the base moved since the build, first continue the lane's builder to take the base in and prove the tree again.
- When the maintainer speaks during the run, record an order to wrap up with `run wrap-up --said "<the maintainer's words>"`, adding `--reviews` when the words keep the reviews, and a changed budget or cap with `run set --budget <percent>` or `run set --parallel <n>`, each with `--said "<the maintainer's words>"`. Change none of them otherwise: the launcher holds them, and it puts them back in front of you after a compaction. After a wrap-up, a build in a lane still gets its successor and its answers; end the run once nothing runs any more.
- When the maintainer asks during the run for a file to continue from, write the head of the run decision log with the queue left as it stands, commit the log on the run's branch, tell the maintainer that this head is that file, and write no other.
- Schedule workers around what the section `The host` states: what the project's full gate holds that parallel workers cannot share.
- Never decide a worker's question yourself, and never relay or change an answer. Edit the run decision log only to complete an entry's `Landed in` once you have checked its claim, or to add your own operational entries, and read it again right before each edit.

## 5. Keep `state.md` current

Write `state.md` at every transition: the queue with the step each task has reached, each lane's base and state, each worker with its persona, step and difficulty and the reason for them, what is parked and why, and the waits pending. After a compaction or a resume it is put back in front of you; resume from it.

## 6. Standing authorization

The orchestrate setup replaces this paragraph with the maintainer's standing authorization for a run, in the maintainer's own words, dated: what the orchestrator may commit, merge, push or open, and the intent an advisor should weigh when a worker's question reaches it. The launcher gives this section, unchanged, to every advisor. Until it is replaced, the advisor decides only under the protocol's delegation, and the orchestrator parks a lane whose next step would merge, push or open a pull request.

## 7. The host

Nothing is recorded. When the maintainer says in the orchestrate setup that the project's full gate holds something parallel workers cannot share, such as a fixed port, a simulator, a database or most of the machine's memory, the setup replaces this paragraph with what it holds.

## 8. The end of the run

When the queue is done or parked, or at the budget: open the run decision log with its head, as the conventions describe, the queue left among it, also when the run made no decision or left nothing; delete each earlier run decision log in which everything is done, as the conventions describe; then commit it, the deletions and the learnings log on the run's branch, set the status in `state.md`, and report as the protocol's end of a run describes.
