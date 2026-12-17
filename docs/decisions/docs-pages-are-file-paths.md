---
epic: e06
status: active
---

# scryrs points to a docs page by its file path

## Choice

A reference to a docs page is the path of its Markdown source file in the repository, such as `docs/glossary.md`, the same form as a code file. A page that `llms.txt` lists but that has no file in the repository stays off the map, and scryrs says so. The `project-docs/<slug>` form goes without a transition; existing route files are generated again.

## Why

An agent can open a file path straight away. `project-docs/<slug>` is an address from this project's old docs site, which the new site and other projects do not use.

## Rejected

- Keep `project-docs/<slug>`: the agent has to guess which page is meant.
- The page's address on the docs site: it needs a running site, and each site has its own base.
