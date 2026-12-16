# Run conventions

Where a run keeps its files and what they hold. The rules that use them are in `protocol.md`.

## The run folder

A run's folder is `.agents/orchestrate/runs/<run-id>/`, ignored by git. The launcher's `start` makes it, and the run's id is its start time. It holds:

- `run.json`, the run's values, which the launcher alone writes: the start time, the branch, the targets, the run's budget, its cap and a recorded wrap-up with the maintainer's words. `start` writes it, the maintainer's word changes the budget, the cap or the wrap-up through the launcher's `run` operations, and every operation that gates a start reads it.
- `state.md`, the run state. The launcher writes its frontmatter with the status `running` at the start. The orchestrator owns the body and the status: the queue with the step each task has reached, each lane's base and state, each worker with its persona, step and difficulty and the reason for them, what is parked and why, and the waits pending. It writes the file at every transition and sets the status to `done` when the queue is done or parked, or `stopped` when the run ends early. After a compaction or a resume the file is put back in front of the orchestrator.
- `events.log`, one line per launcher event, warnings included.
- `workers/<worker-id>/`, one folder per worker the launcher started: its first message, its stream, its hook settings, what the hooks recorded and, once it was waited on, the data of its result and its record. A worker new to its lane has a `scout/` folder as well, holding its worker's scout's first message, stream, hook settings, what the hooks recorded, the data of its result and its record.
- `advisors/<round-id>/`, one folder per advisor round a wait ran: a `scout/` and an `advisor/` folder with each session's first message, stream, hook settings, what the hooks recorded, the data of its result and its record, and the round's own record of the questions it took, the entries it wrote and why it failed, when it did. The run's advisor lock sits beside the folders while a round runs.

## Run decision log

The run decision log is `.agents/orchestrate/decision-logs/<run-id>.md`, tracked, one per run, created at the run's first decision, or at its end when it made none. A log is also made when the orchestrator writes its head at the maintainer's request during the run, as the protocol's file to continue from describes. It is what the maintainer reviews afterwards, so it stands without the orchestrator's conversation. The launcher appends each advisor's answer as an entry and the orchestrator appends its own, each numbered on from the log's highest entry. Each decision is an entry:

```markdown
## <n>. <the question in one line>

- **Status:** awaiting review
- **Question:** who asked and where: the worker, its lane and the question's number, or the artifact and its line
- **Options:** each option and what it costs later
- **Choice:** the option taken, in terms the maintainer recognises
- **Sources:** the sources consulted, in the protocol's decision order, file and heading; the next change it serves
- **Confidence:** high | moderate | low
- **Landed in:** the lane, branch and commit that carry it, and the files it changed; pending until the orchestrator has checked the claim that carries it
- **To reverse:** what to change back, and what later decisions or changes build on it
- **Decided by:** the advisor round by its id, or the orchestrator
- **Parked:** only for a choice that waits for the maintainer: the reason
- **Conflicts with:** only for an answer that conflicts with another entry: that entry's number, in both entries
- **Reviewed:** only once a debrief reviewed it: the debrief's date and either the maintainer's words or, for an entry the debrief agent kept, the debrief agent, its one-line reason and the debrief command's self-review instruction
```

An entry's status is `awaiting review`, `kept` or `reversed`. The launcher and the orchestrator write `awaiting review`; the maintainer sets `kept` or `reversed` through a debrief, and the debrief's self-review sets only `kept`. During the run the orchestrator changes only an entry's `Landed in` and adds its own entries, reading the log again right before each edit. At the end of the run the orchestrator opens the log with its head: a table of its decisions, lowest confidence first, with each decision's number, its lane, its confidence and its status; the parked lanes with their reasons; and the queue left under a section `## Queue left`, each task a list item with the step it has reached and its lane:

```markdown
## Queue left

- <the task>: at the step <step>, in lane <lane>
```

Every run ends by writing the log with that head, also when it made no decision or left nothing, so that the latest log carries the queue the latest run left. The latest log is the one whose run id sorts last. The orchestrator commits the log on the run's branch, and the project's own push rules publish it; nothing waits on its review. When a project turns on the review gate, the launcher refuses the next run while any entry in any log still awaits review.

### The debrief's outcome

A debrief, in a fresh session after a run, opens with a rundown of what the latest run delivered, then reviews every entry awaiting review across the logs itself and takes the maintainer through the rest and through the latest log's parked lanes and queue left. A debrief sets each entry the maintainer reviewed to `kept` or `reversed`, and each entry its agent kept in its self-review to `kept`, in the entry and in its log's table, with its `**Reviewed:**` line; only the maintainer reverses an entry. It adds the goals of the next run to the head of the latest log, in a section `## Goals of the next run` that lists the goals before a `Not goals:` line. Each goal gives the maintainer's words, or that the debrief ended before reaching it, and the entries, queue-left tasks and parked lanes it comes from, and a reversed entry becomes a goal. Each parked lane and queue-left task that became no goal is listed there with the maintainer's words:

```markdown
## Goals of the next run

- <the goal in the maintainer's words, or: the debrief ended before reaching it> (from: entry <n> of <log>, queue-left task <task>, parked lane <lane>)

Not goals:

- <the parked lane or queue-left task>: <the maintainer's words>
```

A run started without targets resumes from the goals of the next run in the latest log, or from its queue left when no debrief wrote goals. A debrief changes no code and deletes no log.

### A log's deletion

A log stays tracked until everything in it is done. At its end, a run deletes each earlier log in which every entry is `kept` or `reversed` and every task the log handed on is done: its goals once a debrief wrote them, otherwise its queue left and its parked lanes. It commits the deletion with its own log.

## Learnings log

The learnings log is `.agents/orchestrate/learnings.md`, tracked, newest entry first. It carries what one run teaches the next. Each entry:

```markdown
## <date>: <what was observed, in one line>

- **Observed:** what happened, with its evidence: the run, the worker, the file or the log line
- **Runs:** how many runs showed it
- **Suggests:** the change it suggests, and the file that owns that rule
- **Status:** open | promoted | dropped
```

An entry seen in two runs is promoted into the file that owns the rule: the run command, a persona file, the workflow file, the launcher or the project's own guidance. Its status then becomes `promoted`, naming where it went. A rule this reference set owns is proposed back upstream instead of being edited in the project's installed copy.

## Lanes

A lane is a git worktree at `<lanesDir>/<lane>` on a branch named after the lane, made by the launcher from the base the orchestrator names. A lane keeps its worktree while it is parked, and the launcher removes it only when it is clean, idle and holds no commit that is on no other branch or remote.
