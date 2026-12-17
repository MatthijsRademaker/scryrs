## Why

The Rspress publisher writes a menu file and links that only this project's old docs site has. While it exists, the old site cannot go, because the publish check builds that site on every pull request. The epic's decision is to publish approved knowledge as Markdown only.

## What Changes

- **BREAKING:** `scryrs publish rspress` is gone and fails as an unknown subcommand, with exit code 2. `scryrs publish markdown` behaves as before.
- **BREAKING:** the `rspress` Cargo feature and the `scryrs-adapter-rspress` crate are gone. `scryrs doctor --json` no longer reports the feature.
- Help text and `--help-json` list `markdown` as the only publish mode, under a new surface version.
- The publish check covers the Markdown publisher through the real binary and no longer builds a docs site. It is renamed from `scripts/verify-docs-publish` to `scripts/verify-publish`, because it no longer verifies docs.
- The docs, architecture diagrams and skills stop describing the Rspress publisher.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `rspress-publishing-adapter`: every requirement is removed, and the capability with them.
- `publishing-cli`: `markdown` is the only publish mode.
- `markdown-publishing-adapter`: it assumes no docs site, and the docs name it as the only publisher.
- `production-verification-suite`: the publish check covers Markdown only, under its new name.
- `roadmap-truth`: the old roadmap page names only the Markdown publisher.

## Impact

- **Code:** `crates/scryrs-adapter-rspress` (deleted), `crates/scryrs-cli`, the workspace `Cargo.toml` and `Cargo.lock`.
- **Checks:** `scripts/check`, `scripts/verify-production-suite`, `scripts/verify-publish` and `.github/workflows/ci.yml`. Pull requests no longer build the old docs site; a broken page there is found only by building it by hand.
- **Users:** anyone who runs `scryrs publish rspress` moves to `scryrs publish markdown` and includes the output folder in their own site.
- **Not in this change:** how `scryrs graph` reads docs, including its use of `_nav.json`, and `project-docs/` references to docs pages. The epic's next change replaces both.
