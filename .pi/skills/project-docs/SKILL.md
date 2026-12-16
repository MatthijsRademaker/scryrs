---
name: project-docs
description: Consume project documentation and architecture as a structured knowledge base. Use whenever you need to understand how the project works, what conventions exist, where code lives, or what architectural decisions were made. Trigger on questions about project structure, component architecture, data flow, domain models, or when implementing a feature that requires cross-cutting understanding. Use before reading large amounts of source code — docs give you the map before you walk the terrain.
---

# Project Docs

Prose documentation about architecture, conventions, and development guides lives in `.devagent/docs/docs/` (Rspress). LikeC4 architecture sources live in `.devagent/architecture/`.

## Index first, deep-dive second

**Never bulk-load all docs at once.**

1. List the pages: `ls -R .devagent/docs/docs`.
2. Search for your topic: `rg -il '<topic>' .devagent/docs/docs`.
3. Read only the 1-2 pages relevant to your task.
4. Then go to the source code, now that you know where to look.

## Docs or code

Docs explain the "why" and "where"; code is the truth for exact signatures and behavior. If a page disagrees with `crates/`, trust the code and note the stale page.

To write or fix docs, use the docs-writer skill.
