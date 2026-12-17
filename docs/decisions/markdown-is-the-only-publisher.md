---
epic: e06
status: active
---

# Approved knowledge is published as Markdown only

## Choice

scryrs publishes approved knowledge as plain Markdown pages in a folder the caller names. The Rspress publisher goes. A docs site that wants to show the pages includes that folder itself.

## Why

The Rspress publisher adds only a menu file, `_nav.json`, and links under `/project-docs/`. The new docs site has neither. Rebuilding it now would settle where approved knowledge belongs before e03 does.

## Rejected

- Rebuild the Rspress publisher for the new site: work on one kind of docs site that e03 may undo.
- Keep it as it is: it writes a menu file that this project's own site does not read.
