---
name: handoff
description: Write or pick up a handoff. Use when ending a session with work left, resuming work, or asking what's next.
metadata:
  subject: "task-workflow"
  slots: "handoffs"
---

# Handoff

A handoff is working state for continuing work in a fresh session, not a record of completed work. It carries the original task, goals, boundaries, verified state, decisions, assumptions and one concrete next step. Link to source files instead of restating them.

## Resolve inputs

Read the `## Project contract` in AGENTS.md and resolve the `handoffs` slot before reading or writing handoffs. If it is missing or points to an unavailable location, report the missing slot and stop; do not guess a path. Read `epics` and `decisions` only when the contract maps them; an unmapped one does not stop the skill.

## Write a handoff

1. Write one when the session ends with unfinished work or the maintainer asks for a handoff. Identify the original request and the smallest next bounded target; do not invent a new goal.
2. Fill in [the template](template.md). Link the original request to its source: the epic, change and task group, or the maintainer's request. State goals and non-goals, then record the current state: branch, relevant commits, uncommitted work, and each verification command with its result. Do not report an unrun check as passed.
3. Cite decisions by immutable slug, and link to their sources when the `decisions` slot is mapped. If this session made a choice that is not a recorded decision, flag it as needing a shape round instead of presenting it as settled.
4. List assumptions separately. Give each a confidence of **high**, **medium** or **low**, and one line on what evidence would change it.
5. Name the next skill and its target. Save the handoff in the resolved `handoffs` slot as `YYYY-MM-DD-<next-skill>-<target>.md`, using the date, next skill and a concise target slug so the latest handoff for that target is apparent. Refresh an existing same-name handoff rather than creating an ambiguous duplicate. There is no fixed line cap; the template's sections bound the content.

## Pick up work

1. Identify the target from the request or current work and resolve the `handoffs` slot. When the request names no target and the slot holds handoffs, list them, each with its next skill and target, and ask the maintainer which to pick up. Use no question tool and start no agent. Read the latest dated handoff for the target.
2. Recheck its stated branch, commits, uncommitted work and verification results against the current working tree before acting. Recheck assumptions from lowest confidence to highest: low, then medium, then high. If state or evidence has drifted, report the difference before continuing. If the target is an open change, one that is specified and not yet archived, and the contract maps the **archive gate** slot, run its command for the change; if it fails, stop and report it. Do not run it for a change that is planned or archived: the gate fails on both by design. An unmapped archive gate slot does not stop the skill.
3. If there is no handoff for the target, say so rather than inventing state. When the `epics` slot is mapped, use the epic's ordered changes to identify its next unfinished change and the workflow skill that starts it. When it is not mapped, ask the maintainer which target to pick up; do the same if the target or epic is unclear, instead of guessing.

## Remove handoffs

- Delete a handoff when the step it names is done: the session that picked it up deletes it when it finishes that step, or replaces it with the handoff for the next step or for continuing the same one. A target has one handoff at a time.
- Delete a handoff for a shape round once the epic page holds what the round settled.
- When close archives a change, delete the handoffs left for it; do not move them to an archive folder.
- For small work with no formal change, the session that picks it up deletes its handoff once that work is committed. If the work is still uncommitted when the session ends, keep or replace the handoff.
