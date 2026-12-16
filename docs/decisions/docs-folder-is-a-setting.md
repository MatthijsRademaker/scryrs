---
epic: e06
status: active
---

# The docs folder is a setting that defaults to `docs/`

## Choice

A project can name its docs folder in `scryrs.json`. Without that setting scryrs uses `docs/`. When the setting names a folder that does not exist, the command fails with a clear error. When nothing is set and there is no `docs/`, the map leaves docs out and says so.

## Why

scryrs has to work in projects other than this one, and most of them keep their docs in `docs/`. The default saves those projects any setup, and the setting serves the rest.

## Rejected

- One fixed folder: a project that keeps its docs elsewhere gets a map without them.
- A setting without a default: every project has to configure something that is usually `docs/`.
- scryrs' own dot folder: people's docs would move out of sight of their readers and their docs site, or exist twice.
