---
name: build
description: Implement a specified change. Use when an approved change is ready to build, when continuing a build handoff, or for small understood work that needs no formal change.
metadata:
  subject: "task-workflow"
  slots: "archive gate, decisions, epics, glossary, handoffs, runtime constraints, smell sightings, verify command"
---

# Build

Build the agreed spec, not a new design. One build implements a whole change, its epic's slice: work through every task group in `tasks.md` in dependency order without stopping for approval between groups.

## Resolve inputs and check drift

Read the `## Project contract` in AGENTS.md and resolve the **archive gate**, **decisions**, **epics**, **glossary**, **handoffs**, **runtime constraints**, **smell sightings** and **verify command** slots.

For a formal change, read its `epic.md`, proposal, spec deltas and tasks, and its `evidence.md`. When that file is missing or holds no closing line of a clean spec review, one saying the change is ready for build, stop before editing and say that the closing line is missing. Before the first task group, run the **archive gate** command for the change; it checks the epic link, ID prefix, listing and cited decisions, and a failure stops the build before editing. Inspect `openspec status --change <id> --json` and `openspec instructions apply --change <id> --json`; stop on missing artifacts or blockers. Do not follow stock fallback suggestions to switch workflows. When continuing from a build handoff, pick it up through the `handoff` skill and resume at the first unticked task.

Check yourself for the drift the gate cannot see: an unexplained working-tree change and a scenario the implementation cannot meet. A drift finding is not permission to improvise; report it before editing. If a decision is needed, return to shape; once it is recorded, obtain authorization for any spec change it needs. Never rewrite a decision's body or weaken a scenario to make implementation pass.

Before your first edit to a formal change, record the commit you start from as one line in the change's `evidence.md`; a continued build keeps the line already there and adds no second one.

Read the **smell sightings** file before the first task group; a mapped file that does not exist yet holds no known smell. Fix a smell only when it matches an entry there by its smell name, the maintainer has not accepted that entry, it sits in code the change already touches, and the tests are green before and after the fix. Name the fix in that task group's evidence line, delete the sighting you fixed, and the entry with its last sighting. Add no entry or sighting.

For small understood work with no formal change, skip OpenSpec artifacts and invented paperwork. Still use the project contract, check drift and test the behavior. Report the evidence in the final message, write a handoff only when work is left and end on one commit on the current branch. It gets no `close` session: there is no change to validate, gate or archive. Unresolved decisions still return to shape.

## Each task group

1. Select the earliest dependency-ready task group and its agreed test seams. Preserve unrelated maintainer changes. Do enabling refactors before the dependent behavior; keep broad migrations green through expand, migrate and contract.
2. Add or run a failing test at the agreed highest useful seam before changing executable behavior. Before you write the test, use a relevant skill the project has for writing tests, whatever its name, and carry on without one. Then implement the smallest coherent end-to-end result and run it green. For prose or configuration, use meaningful structural or real-tool checks; do not claim they prove an agent will obey the prose.
3. Use scoped verification while iterating, following the runtime constraints and the **verify command**. Name exactly which checks ran; scoped evidence is not a full-review result. Run the full **verify command** when the group's tasks require it. When a failure needs diagnosing, use a relevant skill the project has for diagnosing failures, whatever its name, and carry on without one.
4. Tick only tasks whose work is implemented and verified. Record evidence in the change folder's `evidence.md` as the apply instruction gives it: one line per task group, no narrative. A command not run is not passed; later edits invalidate affected evidence.
5. Continue with the next dependency-ready group until every task is ticked. Then run the full **verify command** and record its result in `evidence.md`. Do not archive or begin close in this session.

## Stopping early

Stop before the change is complete only for a missing closing line of a clean spec review, a drift finding, a needed decision, a spec change that needs authorization, a failure you cannot fix within the agreed scope, or when the maintainer stops the session, for example because its context is running full. Report what stopped the build and record the evidence for the work done so far.

Use no question tool and start no agent.

## Next step

Once the full **verify command** passes after the last task group, summarize the change: changed files, commands/results and unresolved gaps. Then write a handoff for a fresh `close` session and make one commit on the current branch of what this session produced, its handoff included, with a drafted message, staging nothing else. Where the project's release or commit-lint configuration shows conventional commits, or failing that a consistently conventional history, type the commit by what it delivers, never by the step's name: `feat` or `fix` when the change or small work alters what the project's users get, otherwise a non-releasing type such as `docs`, `test`, `refactor` or `chore`. After an early stop, commit nothing and write a handoff that continues the change and names the uncommitted work: for a fresh `shape` session when a decision is needed, for a fresh `review-spec` session when the spec review's closing line is missing, for a fresh build session otherwise. Write handoffs through the `handoff` skill, which owns the handoff format, and the `handoffs` slot. Wait for the maintainer's yes before pushing or publishing.
