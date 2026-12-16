# Scryrs — Vision

Why this project exists, how far it could go, and the principles that steer it. The order of its epics lives in the roadmap.

## North star

> An autonomous agent that picks up a task finds the code that matters, and how it relates, without grepping the entire codebase.

## Why it exists

Scryrs is mostly used by autonomous agents; what the maintainer gains is a by-product. When an agent picks up a task, it quickly navigates a graph of grouped routes and responsibilities, and formulates coherent reasoning and tasks without grepping the entire codebase. In the long run that saves tokens and keeps the agent's context manageable.

## Horizon

Beyond finding their way, agents learn which parts of the code are its core: the files that work keeps returning to. Those parts are documented well, held to the highest coding standards and given rules of their own. Scryrs could come to serve other teams' agents as well.

## Principles

- Agents come first; a surface for the maintainer exists to support them.
- The agents' work decides what is core; the code's structure supplies the map.
- Core code and confusing code are two separate signals, never one score.
- Agents ask through the CLI, and a skill teaches them how.
- A hook nudges an agent towards scryrs only when its session has not used scryrs yet.
- Plain facts about the code update themselves; groups, rules and docs need approval.
- Approval works with or without a person: the maintainer in the dashboard, or an LLM the maintainer connects.
- The agents that work in an area name what it is responsible for.
- Scryrs tells and never blocks; the project's own checks enforce.
- The map grows from what agents ask and it cannot answer.
