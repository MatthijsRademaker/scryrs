---
name: specify
description: Specify a change of a shaped epic as an OpenSpec proposal, spec deltas and task groups. Use when the decisions the change needs are settled.
metadata:
  subject: "task-workflow"
  slots: "archive gate, decisions, epics, glossary, handoffs, runtime constraints, verify command"
---

# Specify

Translate settled decisions into a testable spec.

## Inputs

Read the `## Project contract` in AGENTS.md and resolve the **archive gate**, **decisions**, **epics**, **glossary**, **handoffs**, **runtime constraints** and **verify command** slots. Read the epic, its selected active decision files and relevant living specs; use the glossary's terms.

If a boundary, trade-off, test seam or requirement is undecided, **stop and return to shape**. After the maintainer settles and records it, resume specification. Do not hide a new decision in a task or a scenario.

## Artifacts

Use the project's `shape-first` OpenSpec schema. Check `openspec schema which shape-first` and `openspec status --change <id> --json`; for a new change run `openspec new change <id>`. If the schema is unavailable, report the setup blocker rather than falling back to a stock workflow.

Write the artifacts in dependency order: **epic**, **proposal**, **specs**, **tasks**. For each, obtain `openspec instructions <artifact> --change <id>` and follow its instruction and template, which own the artifact's format. Keep the change a bounded slice of the epic that one build works through. There is no design artifact or change-local map; decision files carry design. Do not use OpenSpec's stock explore or proposal prompts or an issue tracker. Use no question tool and start no agent.

## Validate

Run `openspec validate <id> --strict` and inspect `openspec status --change <id> --json`. Resolve validation errors until strict validation passes, without changing a decision or silently altering scope. Then run the **archive gate** command for the change; it checks the epic link, ID prefix, listing and cited decisions, which strict validation does not. Repair a failure in the change's own artifacts and run the gate again. On any other failure, stop and report it, say the artifacts are not yet proven, and repair nothing outside them.

Report the artifacts, validation and gate results, task-group order and blockers. Do not implement or archive during specification.

## Next step

Write a handoff for a fresh `review-spec` session for the change through the `handoff` skill, which owns the handoff format, and the `handoffs` slot. Once strict validation and the archive gate pass, make one commit on the current branch of what this session produced, its handoff included, with a drafted message, staging nothing else; when they do not pass, commit nothing and name the uncommitted work in the handoff. Wait for the maintainer's yes before pushing or publishing.
