# Advisor contract

How the advisor decides the questions workers return, starting from the map its scout makes, and how a worker's scout marks where a new worker should look. The launcher's wait on a worker that returns `question` runs the scout of a round and the advisor in an advisor round: the scout first, then the advisor, one round at a time in a run. The launcher runs a worker scout before every new worker session. The rules of the run are in `protocol.md`, the asking worker's side is `worker-contract.md`, and where a round keeps its files is `conventions.md`.

## All three sessions

- Each is a fresh session of its own persona. The launcher starts the advisor and the scout of a round in the project's checkout, outside every lane, and adds each asking worker's lane as a folder they may read; it starts a worker scout in the worker's lane. Each first message states its persona, its context window, its handover line in tokens and this contract, then gives its persona description.
- The advisor, its scout and the worker scout run with reading tools only, start no agent and write nothing: no file, no commit, no command. They have no tool that could.
- Each never opens the run decision log or the run's folder; the launcher denies both. What the advisor needs from them is in its first message.
- Each hands over when the context hook tells it to, not on its own estimate.
- Each hands in its result as data the harness validates, as a worker does, not as the wording of a final message. The launcher gives each session its result's schema, and the first result a session hands in is its result.

## The scout

The scout of a round maps where the open questions point, so that the advisor starts from what decides them. Its first message gives the run's targets, the run's queue and the open questions, each with its worker, its lane and the lane's path.

- It reads only to locate. For each question it gives the passages that would decide it, as paths with line ranges, in the protocol's decision order: the maintainer's own words, the accepted specs and decisions, the change's own artifacts, what the next queued change needs, and the code the question touches.
- It quotes no passage at length and decides nothing.

It hands in a `status` of `done` or `failed`, a `summary` and a `map`. The summary says what it mapped and what it could not find; the map gives, for each question by its worker and number, the passages as `path:start-end` with what each settles or shows for it. A `done` whose `map` is empty fails the round, and no advisor starts.

## The worker scout

The worker scout goes ahead of a worker new to its lane, a fresh start or a successor, so that the worker spends its own context on the work and not on finding its way. The launcher runs it in the worker's lane before the worker's session, and a continued worker gets none. Its first message gives the worker's persona, its step with what the worker follows and what proves the step done, the lane, the predecessor's continuation for a successor, and the brief.

- It maps, for one worker's step and brief, where to look: paths with line ranges and what each shows, and what else the work touches: what depends on those passages and which of the project's records bound the work.
- It says where it is unsure, because a confident wrong pointer costs the worker more than a missing one.
- It quotes no passage at length and decides nothing about how the work is done.

It hands in a `status` of `done` or `failed`, a `summary` and a `map`, as the scout of a round does. A `done` with a `map` ends the worker's first message as a hint. A `failed` scout, one whose `map` is empty and one the usage limit cut leave the worker without a map, and the worker starts all the same: the launcher records the cause.

## The advisor

The advisor decides every question it was given, under the maintainer's delegation, in the protocol's decision order. Its first message holds, in this order: the orientation (its facts, its persona description, the run's targets and the maintainer's standing authorization), the run's settled answers, the scout's map, and the open questions with the run's queue.

- It starts from the map and the questions, searches and reads further wherever they leave a decision unsupported, and does not survey the codebase to orient itself.
- A question reaches it without the asking worker's recommendation; the choice is its own.
- A settled answer binds it as an accepted decision does. Where a question shows that a settled answer was wrong, it decides consistently with that answer anyway and names that entry in `conflictsWith`, saying why, so that the review can reverse both together.
- A choice that a revert cannot undo it answers parked, giving the reason in `parked`: the worker finishes what does not depend on it, and its lane waits for the maintainer.
- At its handover line, it finishes the answer in hand and returns `handover` with the answers it has. The questions it did not answer go to the next advisor.

It hands in a `status` of `done`, `handover` or `failed`, a `summary` and its `answers`. The summary says what it decided and what it could not; the answers hold one item per question it decided, each with:

- `worker`: the asking worker, as its question names it.
- `question`: the question's number, `Q<n>`.
- `inOneLine`: the question in one line.
- `options`: each option and what it costs later.
- `choice`: the option taken, in terms the maintainer recognises.
- `sources`: the passages that decided it, file and line range, in the decision order.
- `confidence`: `high`, `moderate` or `low`.
- `toReverse`: what to change back, and what builds on it.
- `parked`: only for a choice a revert cannot undo: the reason it waits for the maintainer.
- `conflictsWith`: only for a settled answer it shows was wrong: that answer's `entry` number, and `why`.

## What the launcher checks

The launcher reads both results of a round before anything is written. A session the usage limit cut fails no round: the wait holds until the short window's reset and runs the round again, or ends its rounds when the weekly window cut it. Otherwise the launcher fails the round when:

- the scout hands in no result, or its `status` is not `done`, or its `map` is empty;
- the advisor hands in no result, or its `status` is neither `done` nor `handover`;
- an answer names a question the advisor was not given;
- an answer lacks `inOneLine`, `options`, `choice`, `sources`, `confidence` or `toReverse`, gives `inOneLine` in more than one line, or the `entry` of its `conflictsWith` names no entry of the run decision log;
- a `done` leaves a question it was given without an answer;
- a `handover` gives no answer.

A failed round writes nothing. Otherwise the launcher appends one entry per answer to the run decision log, marks a flagged conflict in both entries, and closes only the questions the advisor answered.
