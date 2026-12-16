---
name: writing-for-agents
description: Write documents an agent reads. Use when creating or editing a skill, or editing an AGENTS.md or CLAUDE.md.
metadata:
  subject: "development-toolbox"
  opt-in: "true"
---

# Writing for agents

These levers apply to every document an agent reads: a skill, an `AGENTS.md` or `CLAUDE.md`, or a page another document points to. A document written with them sends the agent down the same path on every run. The work is done when every lever has been checked against every section of the document.

The project's own guidance owns the scope of a piece of guidance and the order of triggers; read it before deciding where new guidance goes.

When the document is a skill, also read [skill mechanics](references/skill-mechanics.md) for who can start it and when it is command-only.

## Pointers

A pointer is a line in the agent's context that names material not yet in it: a skill's description, or a line in any document that names another document. When the agent reaches the material depends on the pointer's wording, not on its target. A description is always-on: it costs every session whether it fires or not, so it is pruned harder than the body.

- Name one case per distinct case that should reach the material. Two names for one case are one case; keep the stronger.
- Put the leading word first; it is the word the agent matches against the task.
- Say nothing the body already says.

When the agent misses material it needs, sharpen the pointer before moving the material into the file.

## Placement

A document holds steps, the actions the agent takes in order, and reference, the rules and facts it consults when they apply. What every path through the document needs stays in the file. What only some paths need moves to a reference file behind a pointer, which keeps the steps in view. A concept's definition, rules and caveats stay together under one heading, so reading one part brings the others along.

Moving too little out buries the steps; moving too much hides material the agent needs. A file can grow too long while each of its lines is still live; split it the same way, along the paths through it.

## Completion criteria

Each step ends on a completion criterion: a condition that tells done from not done and says how much the step requires. "Understand the module" has no end; "every caller of the changed function is listed" does. A vague criterion lets the agent stop early, drawn by the steps it can see ahead, so sharpen the criterion first. Only when it cannot be sharpened and the agent is seen stopping early, move the later steps behind a real context boundary, such as a handoff to a fresh session.

How much a criterion demands sets how far the agent digs, without a step for the digging. Demand binds reference as well as steps: "every finding names a file and a line" sets the bar for a whole list of review rules.

## Leading words

A leading word is a compact word a model already knows, repeated as a word, that replaces a restated sentence: *green* for a change whose tests pass, *one owner* for a meaning kept in one place. Each use adds to what the word means here, so one word steers a whole region of behaviour. Prefer a word the model already knows to a coined one, which brings no meaning of its own and costs a definition. Use the same word in the description, the body and the project's other documents, so the agent connects them.

Look for an idea spelled out at several sites, or a sentence spent gesturing at one thing, and replace it with its word.

## Negation

State the behaviour you want: "keep each commit to one change" rather than a ban on mixed commits. Naming a forbidden behaviour puts it in the agent's context and makes it more likely, not less. Keep a prohibition only as a guardrail for a behaviour that cannot be phrased positively, and place it beside the behaviour you want.

## Pruning

- Each meaning has one owner, so changing a behaviour is one edit. A meaning stated twice costs tokens and upkeep, and weighs more than it should.
- A document that restates what a command or a file already says holds a copy that goes stale; leave that lookup to the command or the file. Write down what looking cannot find: an unwritten convention, the reason for a choice, a trap no configuration shows.
- A sentence that does not change the agent's behaviour against its default is a no-op: delete the sentence whole rather than trimming its words. Whether a sentence is a no-op depends on the model, so settle a disagreement by running the document. A leading word that changes nothing against the default is a no-op as well; pick a stronger word.
- Check that each line still bears on what the document does. Sediment is the stale layers that settle because adding felt safer than removing; cut them when the behaviour they describe changes.
