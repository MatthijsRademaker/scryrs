# e06 — One set of docs and skills

- **Status:** shaping

This project has two docs sites and two sets of workflow skills. This epic leaves one of each, so that an agent working on any later epic finds one answer.

## Destination

`docs/` is the only docs site and `.devagent/` is gone. Each workflow skill the rodeo offers has replaced the project's own version. The CLI works with a project's docs without the old folder built in. The inventory of pages, skills and code to move is in the migration handoff, `.agents/handoffs/2026-12-16-shape-rodeo-migration.md`.

## Decisions

- [docs-folder-is-a-setting](../decisions/docs-folder-is-a-setting.md)
- [llms-txt-is-the-docs-source](../decisions/llms-txt-is-the-docs-source.md)

## Open questions

- What happens to the Rspress publisher, which needs a `_nav.json` that the new site does not have?
- Do the architecture diagrams and the roadmap diagram stay?
- How do routes refer to docs pages, now that the new site has no `/project-docs/` base?

## Unclear areas

- How pages get a useful description in `llms.txt`: an epic page now shows only its status there.
- Which scryrs-specific verification steps in the old docs-writing skill have to survive its removal.
- Whether the project's skill-curation skill and convention still add anything beside the rodeo's own.

## Out of scope

- Skills that describe scryrs itself, which the rodeo has no counterpart for.
- Where knowledge that scryrs learned and the maintainer approved is kept, and whether it is committed; e03 settles that.
- Installed units under `.agents/`, which only `rodeo.mjs` writes.

## Ordered changes

None yet. The nine open changes from the handoff are settled and archived.
