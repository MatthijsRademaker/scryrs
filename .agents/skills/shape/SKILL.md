---
name: shape
description: Shape an epic before specifying changes. Use when destination, scope, terminology or design decisions are still open, or a later phase needs a new decision.
metadata:
  subject: "task-workflow"
  slots: "decisions, epics, glossary, handoffs, roadmap, vision"
---

# Shape

Settle direction with the maintainer before looking for facts. The epic page is the shape map; a change implements a subset of it.

## Inputs

Read the `## Project contract` in AGENTS.md and resolve the **decisions**, **epics**, **glossary**, **handoffs**, **roadmap** and **vision** slots. Read the selected epic and only the decision files it needs, with their frontmatter. Use the vision and the roadmap as its horizon, not a transcript as authority.

Small understood work goes straight to build without a formal change, unless an unresolved decision returns it to shape.

## Question loop

1. State the destination and summarize what is settled, open and unclear.
2. Maintain these sections on the epic page: destination, decision index, open questions, unclear areas, out of scope, and ordered changes. Keep broad uncertainty under unclear until it is sharp enough to ask about. On the first round for an epic, replace the `unshaped` status on the epic page and set the status of the epic's roadmap row.
3. Ask before research, in plain chat, one question at a time, the question whose answer would change direction most first. A question states the problem and what it costs, then the recommendation, then what the recommended answer commits the maintainer to: what they will do or live with from then on. Word it so **yes accepts the recommendation**. Lay it out as a heading that names the decision, not the recommendation; the problem and its cost as plain text; a quoted block with one line under the bold lead "Recommended" and one under the bold lead "You commit to"; and the question itself as the last line.
4. Wait for the answer before you ask the next. Facts are the agent's job; decisions are the maintainer's. Look up only facts the current question needs, after its direction is accepted. Use no question tool and start no agent.
5. A settled choice becomes a decision file only when it constrains changes beyond the current one, a real alternative was rejected and a later reader could not derive it from the code or the specs. Record it immediately in the decisions slot as `<slug>.md`: frontmatter `epic: <id>` and `status: active`; body with the choice, why and rejected alternatives. The slug is immutable. Index it on the epic page as its slug link with no summary. Record any other settled choice, such as sequencing or one change's scope, as a line on the epic page under its ordered changes or out of scope. A session that works without the maintainer returns its questions in its result. For it, a choice that passes that threshold is a stop: it returns it as a question and writes no decision file before its answer, and records the answer it gets as the decision file. A smaller choice it settles itself, notes on the epic page and lists in its result.
6. Update a settled term in the glossary slot immediately. Challenge conflicting vocabulary and use concrete boundary scenarios to clarify overloaded terms. Keep the glossary to vocabulary.
7. Recompute the open questions and their dependencies, then ask the next question. Stop when the next change can be specified without inventing decisions. Leave unrelated uncertainty on the epic, not in the next change's scope.

To change a decision, write a new file with `supersedes: <old-slug>` and mark the old source frontmatter `status: superseded`, unless a living spec still cites it: then it stays `active` until the epic-link check asks for that edit. Never rewrite the old decision, why or rejected text. Update the relevant epic indexes and surface open changes that cite the old decision; they must reconcile the drift rather than silently inherit a new design.

## Check

A round that wrote a decision file or changed an epic page ends by running `node .agents/rodeo/rodeo.mjs check` from the project root, and is done when the output holds "Epic-link check passed". Repair a failure in this session's own outputs and run the check again. On any other failure, report it to the maintainer, say this session's outputs are not yet proven, and repair nothing outside them.

## Next step

If open questions still block the route to the next change, ask the next question. When a change can be specified without inventing decisions, name the next change, write a handoff for specifying it through the `handoff` skill, which owns the handoff format, and the `handoffs` slot, and offer to start `specify` for it. Once the check passes, make one commit on the current branch of what this session produced, its handoff included, with a drafted message, staging nothing else; when it does not pass, commit nothing and name the uncommitted work in the handoff. Wait for the maintainer's yes before starting `specify`, pushing or publishing. Keep the epic as the shape map: do not create a change-local map or design document, implement or archive as a side effect of shaping.
