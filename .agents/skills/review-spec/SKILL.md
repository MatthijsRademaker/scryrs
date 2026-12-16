---
name: review-spec
description: Review a specified change's specification in a fresh session before build. Use after specify, or when picking up a review-spec handoff.
metadata:
  subject: "task-workflow"
  slots: "archive gate, decisions, epics, glossary, handoffs, roadmap, runtime constraints, vision"
---

# Review spec

Check a specified change against what shape settled before anyone builds it. Review in a **fresh session**, independent of the one that specified the change: if this is the session that wrote the change's artifacts, write a handoff for a fresh `review-spec` session, unless the handoffs slot already holds one, and stop without reviewing.

## Inputs

Read the `## Project contract` in AGENTS.md and resolve the **archive gate**, **decisions**, **epics**, **glossary**, **handoffs**, **roadmap**, **runtime constraints** and **vision** slots. Read:

- the vision page's guardrails, principles and exclusions;
- the change's epic's row in the roadmap;
- the epic page's destination, out of scope and the change's own entry in its ordered changes;
- the decisions the change cites, and the epic's active decisions it does not cite;
- the glossary;
- the change's `epic.md`, proposal, spec deltas and tasks;
- the living specs the change modifies, and a living spec that a task or the proposal relies on, whether or not the change modifies it.

Read no source code beyond confirming that a test seam the tasks name exists.

## Review

Look for:

1. A requirement, scenario or task with no source in a decision or an epic line, which is a hidden decision.
2. A contradiction with a decision, the epic's out of scope or a vision exclusion.
3. An epic line for the change with no requirement or task.
4. Scope beyond the change's entry on the epic page.
5. A term used against the glossary.
6. An untestable scenario.
7. A partially copied MODIFIED block.
8. A task or requirement that cannot be done or checked as written.

Repair what you find in the change's `epic.md`, proposal, spec deltas and tasks, most severe first, following `openspec instructions <artifact> --change <id>` for their format. Bring a line of the epic page or the glossary that an active decision contradicts in line with that decision, never with the change under review, and never edit a decision other than as `shape`'s decision rules direct for an answered question. Re-review what the repairs touched as a fresh reviewer, not from the repair's own conclusion, and repeat repair and re-review until a pass finds nothing.

Settle from your sources, without asking the maintainer, whether a choice derives from an active decision or an epic line, and whether a choice the specify session flagged passes `shape`'s decision threshold.

**The review has exactly two stops, and a stop does not end the pass.** The first is a finding that only a decision file written or changed resolves and whose question the maintainer sends to shape instead of answering: do not repair it; it returns to shape. The second is the same finding surviving two repair attempts. Repair everything else, finish the pass and report every such finding together.

Leave a finding that only a decision file written or changed resolves unrepaired during the pass. Once the pass is finished, ask each such decision in `shape`'s question loop, and ask the maintainer no other question. On an answer, follow `shape`'s decision rules: write the decision file, or a new one that supersedes the old, index it on its epic, bring the epic page, the change's entry included, and the glossary in line with it, and repair the change against it. The finding then counts as repaired; re-review what the answer touched. Never turn a choice of your own into a decision.

Record each finding as one line in the change's `evidence.md`, creating the file when it does not exist: the finding's location and its repair or stop. A review that finds nothing records one line saying so. A choice settled from the sources is one line that names the source. After the repairs, run `openspec validate <id> --strict` and the **archive gate** command for the change; it checks the epic link, ID prefix, listing and cited decisions, which strict validation does not. A failing check is a finding like any other, repaired or ended by a stop. When every finding is repaired and both checks pass, record one closing line saying the change is ready for build; after a stop, record no closing line.

Report each requirement with the decision or epic line it derives from, then the findings with their repairs or stop, and the validation and gate results. Do not implement or archive. Use no question tool and start no agent.

## Next step

After a review whose findings are all repaired and whose checks pass, say that the change is ready for build and write the build handoff for the change. After a stop, report every finding that stopped the review with its evidence; when a decision is needed, write a handoff for a fresh `shape` session that carries every such finding. Write handoffs through the `handoff` skill and the `handoffs` slot. Once strict validation and the archive gate pass, make one commit on the current branch of what this session produced, its handoff included, with a drafted message, staging nothing else; when they do not pass, commit nothing and name the uncommitted work in the handoff. Wait for the maintainer's yes before starting build, pushing or publishing.
