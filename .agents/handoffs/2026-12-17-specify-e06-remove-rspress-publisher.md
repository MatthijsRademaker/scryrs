# Handoff: specify e06-remove-rspress-publisher

## Original task

- **Source:** [epic e06](../../docs/epics/e06-one-set-of-docs-and-skills.md), change 1.
- **Task:** remove the Rspress publisher; Markdown stays the only way to publish approved knowledge.

## Goals

- An approved OpenSpec change for the removal, ready for `review-spec`.

## Non-goals

- The docs folder setting, reading `llms.txt`, file-path references and the docs-build hook: change 2.
- Moving pages to `docs/` or deleting `.devagent/`.
- Where approved knowledge is kept; e03 settles that.

## Current state

- **Branch:** `main`, ahead of `origin/main`; nothing pushed.
- **Commits:** the commit that adds this handoff, on top of `1018d99`.
- **Uncommitted work:** none.
- **Verification commands and results:** `node .agents/rodeo/rodeo.mjs check` passes. `scripts/precommit-run` was not run; this round changed no code.

Places that know the publisher, found by search and not yet read in full:

- `crates/scryrs-adapter-rspress/`, with its test and example, and its entries in `Cargo.toml` and `crates/scryrs-cli/Cargo.toml` (the `rspress` feature is in `default` and `full`).
- `crates/scryrs-cli/src/`: `publish.rs`, `publish_tests.rs`, `help_text.rs`, `help_json.rs`, `doctor.rs` and the help snapshots.
- `scripts/verify-docs-publish`, which `scripts/check` and `.github/workflows/ci.yml` run. It also checks `publish markdown`; keep that coverage somewhere.
- Living specs: `rspress-publishing-adapter`, `publishing-cli`, `markdown-publishing-adapter`, `production-verification-suite` and others that name `_nav.json` or `publish rspress`.
- `.devagent/architecture/*.c4` and `architecture.mdx`, which draw the publisher, with the generated `likec4-webcomponent.js`.
- Skills `crate-map`, `add-adapter` and `docs-writer`, and `README.md`.

`crates/scryrs-cli/src/graph.rs` also reads `_nav.json`, but that is the docs reader, which change 2 replaces.

## Decisions made

- [markdown-is-the-only-publisher](../../docs/decisions/markdown-is-the-only-publisher.md): the reason for this change.

## Assumptions

- Nothing outside this repository uses `scryrs publish rspress`. **Confidence:** medium. **What would change this:** a project of the maintainer's that runs it.

## Next step

- **Skill:** `specify`
- **Target:** `e06-remove-rspress-publisher`
- **Action:** read the living specs listed above and decide which requirements are removed and which change.
