# Worker contract

How a worker works beside the orchestrator and the other lanes. The orchestrator's side is `protocol.md`; the advisor's side is `advisor-contract.md`.

## One persona, one step, one lane

- A worker is a fresh session of one persona on one step of the project's workflow. The launcher started it in its lane, which is its working directory, and its first message states its persona, its step and the difficulty it takes it at, its context window, its handover line in tokens and this contract, then gives its persona description, what it follows on this step and what proves the step done, then the orchestrator's brief, and a scout's map when it gave one. It follows what its first message gives for that step.
- A map that ends its first message is a scout's hint and a starting point: the worker checks a passage before relying on it, and its brief and the code win over the map.
- The project's own instructions bind a worker as they bind any session. Its step says what it is there for; it does not narrow what it may read, load or run for that step.
- A worker starts no agent. It never calls the harness's agent tool: the launcher starts it without that tool and marks a worker failed when its record shows a call.
- It edits files and runs repository commands only in its lane. Reading elsewhere is fine. It never merges into, pushes to or rewrites the main branch; what it commits and pushes in its lane is what its step and brief say. What its brief allows it to commit and push in its lane holds over a step's own instruction to wait for the maintainer's yes before pushing.
- It makes no paid call without a budget its brief states; it returns that as a question instead.

## Questions go to the advisor

Nobody waits on the maintainer during a run, so a worker never asks the maintainer. Its questions go to an advisor, a fresh session that decides them from the sources.

- It settles what its own workflow lets it settle, with evidence, and does not return that.
- It returns `question` for what its workflow makes a stop. It leaves every file consistent and does not weaken a requirement to get past the stop.
- Each question is one item of its result's `questions`, numbered by its place there from Q1, with three parts:
  - `stop`: the stop, in one line.
  - `options`: each option, and what it costs later.
  - `sources`: the files and headings it would cite for each option.
- A question carries no recommendation, even where the project's instructions or the workflow's own question loop ask for one: a worker's verdict would steer the advisor, and the choice is the advisor's.
- Answers arrive as its next message: its entries from the run decision log, each with its number. The worker records each where its workflow records decisions, with its wording and number, and carries it through the change. An answer marked parked stops work on that point; the worker finishes what does not depend on it.

## Handing over

A worker hands over when the context hook tells it to, not on its own estimate. A headless session sees no context figure, and a worker that guesses stops long before its line. The hook measures the context after every tool call and, at the handover line the first message names, tells the worker to hand over.

When it does, the worker finishes the step in hand, leaves every file consistent, starts nothing new, and returns `handover` with a `continuation`. A stop it reaches when it hands over goes into its handover's `questions` in a question's form, and its successor starts with the answers. It is not continued: a fresh worker of its persona on its step, in its lane, starts from the continuation. So the continuation holds only what that successor cannot get from the lane and its records, in six parts:

- `editNext`: `path:start-end`, and what the next task changes there; one line each, ranges rather than whole files.
- `runFirst`: the one command that proves the tree.
- `evidence`: the headings of the change's artifacts the next task needs, and nothing else.
- `doneAndProven`: the tasks finished, each with the command and result that prove it.
- `next`: the next actions, in order, with their files.
- `hazards`: what was tried and failed, and why; the traps a successor would otherwise find again.

The launcher checks it. A `handover` whose `editNext`, `runFirst`, `doneAndProven`, `next` or `hazards` is missing or empty is refused as the start of a successor, with the missing parts named, and the orchestrator continues the worker to complete it.

## The result

A worker hands in its result as data the harness validates, not as the wording of a final message. The launcher gives the session the result's schema, and the orchestrator checks the result against the lane before it counts. The result has:

- a `status` of `done`, `question`, `handover`, `blocked` or `failed`;
- a `summary`: what was done and what it showed, in plain words;
- its `questions`, with `question`, or with `handover` for a stop it reached as it handed over, in the form above;
- its `verification`: each command with its exit code and counts, saying whether it was scoped or full;
- with `handover` only, a `continuation`, in the six parts above.

The statuses:

- `done`: the step's work reached its own completion in this turn.
- `question`: the worker needs a decision before it can go on.
- `handover`: the context hook told it to hand over, or it is stuck where a fresh session would see better.
- `blocked`: something outside the lane stops it; the summary names the cause and the cheapest unblock.
- `failed`: the work cannot be done as briefed; the summary says what was tried and learned.

A worker runs every command in the foreground and waits for it within its turn: its session has no background tasks, and a single command may run for 60 minutes, so a long gate is one command it waits on. The first result it hands in is its result, and nothing it hands in after that counts. A worker that hands in no result fails, whatever its last message says.
