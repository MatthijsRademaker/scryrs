## 1. Publish check without a docs site

Blockers: none.
Test seams: the publish check, run through the real binary (`scripts/verify-publish`).

- [ ] 1.1 Rename `scripts/verify-docs-publish` to `scripts/verify-publish`, and reduce it to the Markdown publisher: keep the accepted, pending and rejected fixtures and the pre-existing file, and drop the Rspress publish, the copy into `.devagent/docs/`, the docs build and the `llms.txt` assertions.
- [ ] 1.2 Point `scripts/check`, `scripts/verify-production-suite`, `.github/workflows/ci.yml` and `scripts/verification/README.md` at the new name.
- [ ] 1.3 Run `scripts/verify-publish` and record one evidence line: command, result and known gaps.
- [ ] 1.4 One-off criterion: `rg -n --hidden 'verify-docs-publish' scripts .github` finds nothing.

## 2. The CLI without the Rspress publisher

Blockers: 1, because the old check calls the command this group removes.
Test seams: `run_with_writers` in `crates/scryrs-cli/src/publish_tests.rs` and `dispatch_tests.rs`, the help snapshots, and `scryrs doctor --json` in `doctor.rs`. Scoped command: the single-crate run in the `testing-this-repo` skill for `scryrs-cli`.

- [ ] 2.1 Write failing tests: `publish rspress` exits 2 as an unknown subcommand and writes nothing; help and `--help-json` name no `rspress` mode; doctor reports no `rspress` feature.
- [ ] 2.2 Remove the subcommand from `publish.rs`, `dispatch.rs`, `help_text.rs`, `help_json.rs` and `doctor.rs`, with the `rspress` feature and dependency in `crates/scryrs-cli/Cargo.toml`. Delete the two Rspress publish tests.
- [ ] 2.3 Raise `SURFACE_VERSION` from `0.20.0` to `0.21.0`, with the three tests that assert it, and regenerate the help snapshots.
- [ ] 2.4 Delete `crates/scryrs-adapter-rspress`, its two entries in the workspace `Cargo.toml` and its entry in `Cargo.lock`.
- [ ] 2.5 Run the scoped tests and record one evidence line: command, result and known gaps.
- [ ] 2.6 One-off criterion: `rg -n -i 'rspress' crates Cargo.toml Cargo.lock` finds only the tests that assert the mode and feature are absent.

## 3. Docs, diagrams and skills

Blockers: 2.
Test seams: the LikeC4 validation and the old docs site's build, both run by hand; `scripts/skill-lint`.

- [ ] 3.1 Update the pages in `.devagent/docs/docs/` that describe the publisher as shipped: `cli-v0-contract.md`, `proposals.md`, `production-suite.md`, `architecture.mdx` and the Phase 7 text and M10 row of `roadmap.mdx`. Update `README.md` too. Leave `vision.md`, which `docs/vision.md` replaced.
- [ ] 3.2 Remove the publisher and the docs source and built site it wrote to from `.devagent/architecture/*.c4`, and regenerate `likec4-webcomponent.js` with the LikeC4 version that `.devagent/docs/package-lock.json` pins. The `node_modules` there can hold Linux binaries; install into a scratch folder when it does.
- [ ] 3.3 Update the skills `crate-map`, `add-adapter`, `docs-writer` and `testing-this-repo`. `add-adapter` loses its layered example and its claim that there is no `scryrs publish` command.
- [ ] 3.4 Run `likec4 validate .devagent/architecture`, build the old docs site, and check in a browser that the changed diagrams draw. Run `scripts/skill-lint`. Record one evidence line: commands, results and known gaps.
- [ ] 3.5 One-off criterion: `rg -n 'publish rspress|adapter-rspress|adapter_rspress' README.md .pi .devagent/architecture .devagent/docs/docs -g '!vision.md' -g '!reconciliation-2026-07.md'` finds nothing.

## 4. Whole-project check

Blockers: 1, 2, 3.
Test seams: the project's verify command.

- [ ] 4.1 Run `scripts/precommit-run` and record one evidence line: command, result and known gaps.
