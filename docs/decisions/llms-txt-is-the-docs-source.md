---
epic: e06
status: active
---

# scryrs finds docs only through `llms.txt`

## Choice

`llms.txt` is the guide to where a project's docs are. scryrs looks for it in the docs folder, follows the indexes it links to, and takes the pages, groups and descriptions from them. A project without an `llms.txt` gets a map without docs and a message that says how to add one.

## Why

`llms.txt` is written for agents and gives groups and descriptions, which folder names do not. One way of reading docs keeps it clear where the docs on a map came from.

## Rejected

- The `_nav.json` menu file: only one kind of docs site has it.
- Reading every Markdown page in the folder: it loses the groups and descriptions.
- Markdown pages as a fallback: two ways of reading docs to maintain, and no telling which one made a map.
