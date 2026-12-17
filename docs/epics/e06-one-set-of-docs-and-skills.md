# e06 — One set of docs and skills

- **Status:** shaping

This project has two docs sites and two sets of workflow skills. This epic leaves one of each, so that an agent working on any later epic finds one answer.

## Destination

`docs/` is the only docs site and `.devagent/` is gone. Each workflow skill the rodeo offers has replaced the project's own version. The CLI works with a project's docs without the old folder built in. The inventory of pages, skills and code to move is in the migration handoff, `.agents/handoffs/2026-12-16-shape-rodeo-migration.md`.

## Decisions

- [docs-folder-is-a-setting](../decisions/docs-folder-is-a-setting.md)
- [llms-txt-is-the-docs-source](../decisions/llms-txt-is-the-docs-source.md)
- [markdown-is-the-only-publisher](../decisions/markdown-is-the-only-publisher.md)
- [docs-pages-are-file-paths](../decisions/docs-pages-are-file-paths.md)
- [a-hook-builds-missing-docs](../decisions/a-hook-builds-missing-docs.md)

## Open questions

None.

## Unclear areas

- Where the LikeC4 sources live and how the new site shows the diagrams: the maintainer expects the next rodeo release to ship LikeC4 in its docs setup.
- How pages get a useful description in `llms.txt`: an epic page now shows only its status there.
- Which scryrs-specific verification steps in the old docs-writing skill have to survive its removal.
- Whether the project's skill-curation skill and convention still add anything beside the rodeo's own.

## Out of scope

- Skills that describe scryrs itself, which the rodeo has no counterpart for.
- Where knowledge that scryrs learned and the maintainer approved is kept, and whether it is committed; e03 settles that.
- Installed units under `.agents/`, which only `rodeo.mjs` writes.

## Changes

1. `e06-remove-rspress-publisher`: remove the Rspress publisher and the check that publishes into the old docs site; the Markdown publisher stays.
2. `e06-find-docs-through-llms-txt`: the docs folder setting, reading docs from `llms.txt`, docs pages as file paths, and the hook that builds missing docs.

After these two, still to be planned: move the pages and diagrams to `docs/`, replace the workflow skills, and remove `.devagent/`.

The LikeC4 diagrams and the `likec4-dsl` skill stay. The diagrams are up to date in the old site, and move to the new one once the rodeo release that ships LikeC4 is installed.

The nine open changes from the migration handoff are settled and archived.
