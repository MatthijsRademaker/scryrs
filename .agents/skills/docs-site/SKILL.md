---
name: docs-site
description: Opt a project into a docs site, the rspress app in docs/ that publishes its glossary, epics, decisions and brainstorms and builds llms.txt, or write or archive a brainstorm.
metadata:
  subject: "project-docs"
---

# Docs site

`assets/` has the layout a project's `docs/` gets: the app (`package.json`, `bun.lock`, `rspress.config.ts`, `scripts/verify.mjs`, `.gitignore`), the `content/` symlinks that mount the pages, and a stub for every default page and section page.

## Opt in

Run from the project root. `<skill>` is this skill's folder.

1. Copy everything from `assets/` that `docs/` doesn't have yet, symlinks as symlinks, without overwriting anything:
   - GNU: `mkdir -p docs && cp -a --update=none <skill>/assets/. docs/`
   - macOS and BSD: `mkdir -p docs && cp -a -n <skill>/assets/. docs/` (recent macOS exits 1 when it skips an existing file; the rest is still copied)
2. Check with `git status` that the copy only added files and modified none.
3. For each of the **vision** and **roadmap** slots that the project's `## Project contract` maps, add the mount `docs/content/vision.md` or `docs/content/roadmap.md`, a relative symlink to the slot's file, and a link to that page on the home page. Leave an unmapped slot without a mount.
4. In `docs/`, run `bun install --frozen-lockfile`, then `bun run build`.
5. Replace the stubs the copy added with the project's own pages.
6. For the project contract section of the project's `AGENTS.md`, tell the maintainer to run the `agents-md` skill. A project without it can install it with the rodeo.

An app file the project already had is kept as it is. If the build then fails, compare that file with its version in `assets/`.

## Contract slots

The layout gives these slots of the project contract their locations:

| Slot | Location |
|---|---|
| glossary | `docs/glossary.md` |
| decisions | `docs/decisions/` |
| epics | `docs/epics/` |

## Build

`bun run build` in `docs/` runs `verify.mjs mounts`, the rspress build and `verify.mjs output`, and stops at the first failure. Each failure names the mount, page or link at fault.

- `verify.mjs mounts` reads the vision and roadmap rows of the `## Project contract` in `AGENTS.md` beside `docs/`. A mapped slot needs its file and a `content/` symlink to it; an unmapped slot must have no mount. A missing `AGENTS.md`, section or row leaves a slot unmapped.
- Only what `content/` links to is published. A new page in a mounted folder is picked up; anything else needs a mount, which is a relative symlink in `content/`, plus its name in the mounts of `scripts/verify.mjs` and a prefix in a slice in `rspress.config.ts`.
- Every page belongs to exactly one `llms.txt` slice: `project`, `epics`, `decisions` or `brainstorms`.
- Give each page prose between its H1 and its first H2: the slices other than decisions use it as the page's description.
- Folder links such as `./epics/` are normalized to the section's `index.html` and `index.md` in the generated outputs.
- Source and generated Markdown links are checked, including reference-style links. Links to excluded transcripts and archive pages are allowed but their targets are not published.
- `doc_build/` is output: edit the files it is built from, and treat only those as sources.

## Brainstorms

To write or archive a brainstorm, read [references/brainstorms.md](references/brainstorms.md).
