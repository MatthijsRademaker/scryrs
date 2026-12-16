---
name: vision
description: Start a project, or revise its vision, from a product idea, before shape.
disable-model-invocation: true
metadata:
  subject: "task-workflow"
  slots: "epics, roadmap, vision"
  setup-command: "/vision"
  setup-slot: "vision"
---

# Vision

Spar with the maintainer about the product idea, then leave a vision page, a roadmap and an epic stub for each epic.

## Inputs

Read the `## Project contract` in AGENTS.md and resolve the **epics**, **roadmap** and **vision** slots. When the vision slot's page exists, the session is a revision; otherwise it is a first session. In a revision, also read the vision page, the roadmap and the epic pages.

These are the session's whole reading. Read no code and no other project document, also when you propose epics: an epic is a long-term goal under the vision, not a slice of the code. Once the why is stated, offer once to read the repository, and say that what you read may steer the vision. Read it on the maintainer's yes, or whenever the maintainer asks.

## Stance

The session asks whether this is the right idea before anyone builds it. The existing architecture, stack and implementation are open, not given. Once the why is stated, each proposal of a principle, a limit or an epic sets an unconventional option beside the conventional one, with what each gives up, and recommends one, saying so when the conventional one is the better.

## Opening

Open on the product idea. A product idea the maintainer wants to build is a valid start; a problem, a frustration or a scenario is one way in, not a requirement.

Ask open questions about the idea, one at a time and without a recommendation: what it is for, who it is for, what it changes for them and how far it could go. Phrase each with a technique from `references/techniques.md`, picked by what the vision still lacks. Keep asking until the maintainer has stated the why in their own words: who the project is for and what changes for them. This opening is the one exception to the rule that a question carries a recommendation.

## Sparring session

Once the why is stated, run the session with `shape`'s question loop, with the product idea in place of an epic, until the principles and limits that steer the project, and which epics lead to its horizon in what order, are settled. Settled direction goes on the vision page and the roadmap; write no decision, open question or change on any epic page.

Once the epics are agreed, ask whether there is a first version to name as the milestone: the version, its one done-when and the epics it takes. Write the roadmap's milestone section only when the maintainer names one; otherwise leave it out.

Use no question tool and start no agent.

## Vision page

Write each section of the vision page as follows:

- **North star:** one sentence that is true when the project has succeeded.
- **Why it exists:** who the project is for and what changes for them, in the maintainer's words.
- **Horizon:** how far the project could go beyond its first version.
- **Principles:** principles about the product, each deciding between two plausible designs, one line each with no reason attached. State a direction the maintainer rules out as the principle it leaves, such as "one trip, done well".

## First session

1. Write the vision page at the vision slot's location from `assets/vision.md`.
2. Write the roadmap at the roadmap slot's location from `assets/roadmap.md`: the milestone section when the maintainer named one, then one table row per epic in delivery order, whose first cell links that epic's page and nothing else. Ideas too unclear to place go in a list outside the table.
3. Write one stub per epic in the epics slot from `assets/epic-stub.md`, with status `unshaped` and a sentence or two on what the epic is for.

Write nothing else.

## Revision

Open on what changed, with open questions as in the opening, and work from that rather than from a blank page. When the vision page does not yet say why the project exists and for whom, reach that first, before you propose any epic. Update the vision page and the roadmap. When the roadmap's milestone has been met, replace it with the next one the maintainer names, or remove it. Write a stub only for an epic that is new to the roadmap. Never rewrite an epic page whose status is no longer `unshaped`: its epic has been shaped, and a change of direction reaches it through `shape`. For an epic the revision drops, delete the stub and its roadmap row together when the page's status is still `unshaped`; keep the page and the roadmap row of an epic whose status is no longer `unshaped` until a `shape` round retires it.

## Check

After a first session or a revision has written its outputs, run `node .agents/rodeo/rodeo.mjs check` from the project root. The session's writing is done when the output holds "Epic-link check passed". The epic-link check fails while the vision page is missing, or while an epic page is on no roadmap row or a row links no epic page. A failure that names the vision page, the roadmap or an epic page is in this session's outputs: repair it there and run the check again. On any other failure, report it to the maintainer, say this session's outputs are not yet proven, and repair nothing outside them. Once the output holds that phrase, make one commit on the current branch of what this session wrote, with a drafted message, staging nothing else; when the check did not pass, commit nothing.

## Next step

In a first session only, tell the maintainer that if a skill that lays out a new project is installed, they can run it now, before `shape` and while the project has no code. Name no skill and start none, and read nothing to find out whether one is installed. A revision gives no such hint.

Offer to start `shape` for one epic the maintainer picks, and wait for the maintainer's yes before starting it. Do not shape an epic or implement as a side effect of this session.
