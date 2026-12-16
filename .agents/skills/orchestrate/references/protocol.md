# Orchestration protocol

The rules of a run, the same in every harness. One orchestrator, which the maintainer started through the launcher's `start`, works a queue by giving each task to a fresh worker session. The project's run command adds what is the project's own: where its queue comes from, its gates and push rules, and the maintainer's standing authorization in the maintainer's words. The launcher holds the run's numbers, so a compacted orchestrator cannot forget them. The worker's side is `worker-contract.md`, the advisor's and its scout's side is `advisor-contract.md`, and where a run keeps its files is `conventions.md`.

## Roles

- **The orchestrator** places the work, writes briefs, starts workers, checks their claims and keeps the run's records, and decides no question a worker returns. It does not implement, review or verify a change itself, and it does not edit a change's files.
- **A worker** is a fresh session of one persona on one step of the project's workflow, in one lane, as the worker contract describes.
- **The advisor** is a fresh session of its own persona that decides the questions open in the run, from a first message the launcher assembles, as the advisor contract describes.
- **The scout** is a session of its own, lighter persona that maps where the open questions point before the advisor starts.
- **The worker scout** is a session of its own persona that the launcher runs before every new worker session, a fresh start and a successor alike, to mark where the worker should look. Its map ends the worker's first message as a hint.
- **The launcher** is the project's script and the orchestrator's only handle on workers and lanes. It pins each session's model and effort, refuses starts the run may not make, runs the scouts and the advisor, and records what each session did.

## Workers

- The orchestrator starts workers only through the launcher and never calls the agent tool, for any purpose: a session that tool starts escapes the launcher's pins, lanes and audits.
- The orchestrator works each task through the steps of the project's workflow file, in their order, and names the step when it starts a worker. A step says what a session follows on it, what proves it done, and its offers: the personas that may take it, each at a named difficulty.
- Among a step's offers, the orchestrator picks the persona and difficulty the task demands and records its reason in the run state, beside the worker's id. The maintainer reads the reasons afterwards to judge the choices.
- A persona names no epic, change or queue. What the task is goes in the brief: the outcome in a sentence, the decisions already settled with their sources, what the parallel lanes touch, the lane's base and the learnings that apply. The brief is a file whose path the launcher takes.
- The orchestrator writes no brief that tells a worker to decide a choice its workflow makes a stop: such a choice is the worker's question, and which choices are a stop is the workflow's to say.
- One worker works a lane at a time. A builder and the reviewer of its work share a lane, one after the other, and a reviewer is always a fresh worker, never the builder continued.
- A worker that returns `question` reaches the orchestrator with its questions already put to the advisor, as delegated decisions describe. A worker that returns a complete `handover` is replaced by a successor of the same persona on the same step and offer in the same lane, started from its continuation. An incomplete handover is continued with a request for the missing parts.
- A worker that hangs or crashes is replaced at most twice per lane; after that its lane is parked.

## Claims

The orchestrator checks every worker's claim against the worker's lane before it counts. A result is a claim: the files, commits, ticked tasks and verification it names are read in the lane, and a scoped command that proves the claim is run again in the lane. The orchestrator never runs the project's full verification: a claim only the full verification proves is the fresh reviewer's to prove. A launcher record that marks the worker failed fails the turn, whatever the result says.

## Delegated decisions

During a run an advisor decides the questions workers return, under the maintainer's delegation, and its answers bind. The advisor resolves each question in this order and stops at the first source that answers:

1. the maintainer's own words: the run's arguments, the standing authorization in the run command, an earlier decision the maintainer reviewed;
2. the accepted specs and decisions;
3. the change's own artifacts;
4. what the next queued change needs: the answer the next change will not have to undo;
5. its own judgement, when no source settles it, saying so and giving its confidence.

The launcher's wait on a worker that returns `question`, or a `handover` that carries questions, runs the advisor and writes its answers into the run decision log, one entry per answer. One advisor runs at a time and takes every question open in the run, so each sees every answer settled before it. The worker's record then carries the advice:

- `answered`: every question of the worker has an entry, and the orchestrator continues the worker with its answers, or starts the successor of such a handover once its questions all have entries, which carries the answers.
- `exhausted`: three advisor rounds failed on a question of the worker, and the orchestrator parks the worker's lane with the reason.
- `refused`: a usage gate refused the advisor, as it refuses a worker start, or the weekly window cut the round's scout or advisor. The orchestrator handles it as the waits and the run budget below describe, and waits on the worker again after a reset wait.

The orchestrator never decides or changes an answer, and it does not relay one it has read. It only completes an entry's `Landed in` once it has checked the claim that carries it, reading the log again right before each edit, since the launcher appends to it while a wait runs. A choice that a revert cannot undo is answered parked: the worker finishes what does not depend on it, and the orchestrator then parks the lane with the reason. Such choices include rewriting the main branch's history, deleting a branch or lane that holds unmerged work, and a paid call without a budget the run's arguments state. The orchestrator's own operational choices, such as a park or a switch to another persona, go in the run decision log as its own entries.

No question waits on the maintainer: no question goes to the maintainer during a run, and a decision the maintainer would have made differently is reversed after the review.

## Waits

- **The harness's short usage window:** a wait on the harness's short usage window lasts until the stated reset plus a margin. The launcher refuses worker starts and advisor rounds at the window's line; the orchestrator then runs the launcher's reset wait in the background and starts workers again when it returns.
- **Another vendor's limit:** a wait on another vendor's limit lasts at most about 30 minutes. When the stated reset is further away, another persona takes that role for the rest of the run, with the reason recorded in the run state and the decision log.
- **A failed delegate provider:** a failed delegate provider is switched for one that answers, and the switch is recorded.
- **Unknown wording:** wording the orchestrator does not recognise never blocks a lane by itself. The orchestrator reads the diagnostic and decides.
- **A worker the usage limit cut:** the launcher records a worker whose session the usage limit ended as `limit`, with the window and its reset. The launcher's wait returns a worker cut on the short window once the reset has passed, and the orchestrator continues it in its own session; the cut is not one of the replacements a lane gets for a worker that hangs or crashes. When the weekly window cut a worker, the run finishes as it does at its budget. A round whose scout or advisor the limit cut is not a failed round.

## The run budget

The run budget is a ceiling on the used share of the harness's weekly usage window, set when the run starts and changed only with the maintainer's words. The launcher refuses worker starts and advisor rounds at the ceiling. At the ceiling, the run finishes its running workers, writes its records and stops. It never waits for the weekly window to reset.

## Parallel workers

The launcher caps how many workers of a run are alive at once. When the launcher refuses a start at the run's cap, the orchestrator waits on a running worker before it starts another. The advisor and its scout are outside the cap, so an open question never waits behind running work. A worker counts once, through its scout and its session.

## Lanes

The orchestrator removes a lane through the launcher as soon as nothing more is due in it and its branch is pushed or merged, so that lanes do not fill the disk. The launcher refuses a worker start that would make a new lane while the free disk is under the project's floor, and refuses nothing else for it. At a refusal for free disk it starts no new lane, removes the lanes it may and lets the others finish. Before it starts a reviewer, it fetches and checks that the lane holds the tip of the ref the lane was based on; when that ref moved since the build, it first continues the lane's builder to take the base in and prove the tree again.

## The maintainer during a run

The run asks the maintainer nothing, and the maintainer may still speak to the orchestrator. The launcher holds the run's budget, its cap and a recorded wrap-up, and the orchestrator changes none of them on its own judgement. It passes a changed budget or cap and an order to wrap up to the launcher with the maintainer's words. After a wrap-up the launcher refuses new worker starts, or only new lanes when the maintainer's words keep the reviews; a build already in a lane still gets its successor and its answers. The maintainer's words can narrow this further, and the orchestrator ends the run once nothing runs any more.

## Keeping a run going

- The orchestrator ends a turn only while a background wait is pending, unless the run is done. A wait on a worker or on a usage reset re-invokes it when it returns. It never polls and never sleeps.
- It keeps the run state current at every transition: the queue with the step each task has reached, each lane's base and state, each worker with its persona, step and difficulty and the reason for them, what is parked and why, and the waits pending. After a compaction or a resume the run state is put back in front of it, and it resumes from there.

## Learnings

The orchestrator reads the learnings log when a run starts and writes to it before its final report. It applies every open entry that touches the run, and it records what the run taught with its evidence, raising the run count of an entry that recurred.

## A file to continue from

When the maintainer asks during a run for a file that the next session or run continues from, the head of the run decision log is that file. The orchestrator writes the head with the queue left as it stands, commits the log on the run's branch, tells the maintainer that the head is the file asked for, and writes no other.

## The end of a run

A run ends when every task in its queue is done or parked, or at the budget. The orchestrator then opens the run decision log with its head, as the conventions describe, deletes each earlier log in which everything is done, as the conventions describe, commits the run decision log, the deletions and the learnings log on the run's branch, sets the run state's status, and reports: the decisions first, lowest confidence first, then what was finished, what was parked and why, and the lanes left on disk.
