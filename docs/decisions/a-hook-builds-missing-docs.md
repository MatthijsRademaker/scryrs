---
epic: e06
status: active
---

# A scryrs hook builds the docs when `llms.txt` is missing

## Choice

scryrs ships a hook that runs when a session starts. It looks for the project's `llms.txt` and, when it is missing, runs the build command the project names in `scryrs.json`. `scryrs init` installs it beside the trace hook. Without a build command, or when the build fails, the session continues and scryrs says why the docs are missing. Outside the hook, scryrs only reads `llms.txt`.

## Why

A docs build writes `llms.txt`, and Git often ignores it, so a fresh checkout has none and the map would leave docs out. Every project that uses scryrs meets this, and each docs site builds differently, so the hook is shared and the command is a setting.

The hook acts only on a missing file. After the docs change, the map can miss recent pages until the next build.

## Rejected

- Leave the build to each project's checkout setup: every project has to solve it again, and a forgotten build gives a map without docs.
- A hook for this project only: the same gap stays open in every other project.
