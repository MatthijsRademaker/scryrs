# Roadmap

The order in which this project's epics are delivered, towards the [vision](./vision.md). Each row's first cell links its epic's page.

## Milestone

- **Version:** Agents find their way
- **Done when:** on the same set of real tasks in one of the maintainer's projects, agents with scryrs use fewer tokens than agents without it, and their results are no worse. If scryrs does not win, the vision is revised before e03 starts.
- **Epics:** [e01](./epics/e01-agents-use-scryrs.md), [e02](./epics/e02-map-of-the-code.md)

## Epics

| Epic | Status | Delivers | Done when |
|---|---|---|---|
| [e06 One set of docs and skills](./epics/e06-one-set-of-docs-and-skills.md) | shaping | One docs site and one set of workflow skills for this project, and a CLI that no longer has the old docs folder built in. | `.devagent/` is gone, nothing outside the change archive names it, and the verify command passes. |
| [e01 Agents use scryrs](./epics/e01-agents-use-scryrs.md) | unshaped | A skill and a nudge that bring agents to scryrs in real sessions, and a way to compare the same tasks with and without it. | Agents consult scryrs in real sessions, the questions it cannot answer are visible, and a first comparison has run. |
| [e02 A map of the whole code](./epics/e02-map-of-the-code.md) | unshaped | A map built from the code's structure, untouched code included, extended step by step where agents' questions go unanswered. | The milestone's comparison is won. |
| [e03 Approval with or without the maintainer](./epics/e03-approval.md) | unshaped | Review in the dashboard, or by a connected LLM that approves continuously or in batches. | A proposal is approved by either route, shows its reason and can be reversed in the dashboard. |
| [e04 Areas named by responsibility](./epics/e04-named-responsibilities.md) | unshaped | Notes that working agents leave on what an area is responsible for, which group the map once approved. | An agent finds an area by its responsibility, under a name another agent gave it. |
| [e05 Core and confusing code](./epics/e05-core-and-confusing.md) | unshaped | Two separate signals from agents' work, with the rules and docs that core code earns. | An agent that asks about an area is told whether it is core and which rules apply, and the project's checks can read the core list. |

## Not planned yet

- Serving other teams' agents.
- What happens to the existing live server and docs publishing: no further work on them, or on the dashboard, until an epic needs it.
