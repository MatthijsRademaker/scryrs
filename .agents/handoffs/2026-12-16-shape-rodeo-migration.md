# Handoff: migrate scryrs to the rodeo's docs and skills

## Original task

- **Source:** maintainer's request in the install session of 2026-12-16.
- **Task:** move to the AI rodeo setup: skills come from the rodeo, and the docs in `.devagent/` are ported to the rodeo's default docs site in `docs/`.

## Goals

- `docs/` is the only docs site; `.devagent/` is gone.
- Each workflow skill the rodeo offers replaces the project's own version.
- Every open OpenSpec change is finished, converted or dropped.

## Non-goals

- Replacing skills that describe scryrs itself; the rodeo has no counterpart.
- Editing installed units under `.agents/`. `rodeo.mjs` is their only writer.

## Current state

- **Branch:** `main`, based on `4aab9d8`.
- **Uncommitted work:** the rodeo v0.42.0 install, unless the maintainer has committed it since.
- **Done:** `docs/` holds the rodeo's scaffold with stub pages, and its build passed before the vision and roadmap slots were mapped. `openspec/config.yaml` selects `shape-first`. `scripts/precommit-run` runs the rodeo check. `scripts/skill-lint` skips linked skills.
- **Expected failures until `/vision` has run:** `node .agents/rodeo/rodeo.mjs check`, and so `scripts/precommit-run`, and `bun run build` in `docs/`: both need `docs/vision.md`.
- **Not run:** `scripts/check` and `scripts/test`.

## Plan

### 1. Vision and roadmap

The maintainer runs `/vision`. Use `.devagent/docs/docs/vision.md` (241 lines) and `roadmap.mdx` (361 lines) as source material. Do not copy them: the rodeo wants a short vision page, and a roadmap that is a table of epics. The skill reads other documents only on the maintainer's yes, so point it at those two files.

Then add the relative symlinks `docs/content/vision.md` and `docs/content/roadmap.md`, link both from `docs/index.md`, and add `node .agents/rodeo/rodeo.mjs check` to `stop` in `.agents/guardrails.json`.

### 2. Port the pages

| Current page in `.devagent/docs/docs/` | Proposed destination |
| --- | --- |
| `vision.md`, `roadmap.mdx` | rewritten in step 1 |
| `architecture.mdx` | `docs/reference/architecture.mdx`, see the diagrams question |
| `cli-v0-contract.md`, `trace-hook-contract.md`, `graph.md`, `hotspots.md`, `live-hotspots.md`, `proposals.md`, `route-manifests.md` | `docs/reference/` |
| `live-server-setup.md`, `production-suite.md` | `docs/reference/` |
| `reconciliation-2026-07.md` | drop; it is a dated record and stays in git history |
| `index.md`, `_nav.json` | replaced by `docs/index.md` |

The scaffold has no place for reference pages. Add a `reference` mount in `docs/content/`, its name in `mounts` in `docs/scripts/verify.mjs`, and a `reference` slice with prefix `/reference/` in `docs/rspress.config.ts`. Give each page prose between its H1 and first H2, since the slices use it as the description. Fill `docs/glossary.md` from the terms these pages define. Move settled choices to `docs/decisions/` only where a page records one.

### 3. Change the code that knows the old path

This is a product change, so specify it as an OpenSpec change of its own.

- `crates/scryrs-cli/src/graph.rs:53` reads `.devagent/docs/docs`.
- `crates/scryrs-cli/src/doctor.rs:20-28` checks three pages there.
- `crates/scryrs-cli/src/help_text.rs:205` shows it as the example `--docs-root`, which the help snapshots repeat.
- `crates/scryrs-adapter-rspress/src/lib.rs:210` builds `/project-docs/` links and writes `_nav.json`. The old site sets `base: '/project-docs/'`; the rodeo's site sets no base.
- `project-docs/<slug>` is also the form of route references, in `scryrs-runtime/src/lib.rs:289` and `scryrs-cli/src/route.rs:269`.
- `crates/scryrs-dashboard/frontend/src/views/AboutView.vue:35` links to `/project-docs/roadmap`.
- `scripts/verify-docs-publish` builds the old site with npm, and both CI and `scripts/check` run it. The new site builds with bun, and fails on any page outside a slice, so `accepted-knowledge/` needs a mount and slice too.
- Tests and fixtures in those crates, and the living specs in `openspec/specs/` that name `.devagent`. Find them with `rg -l --hidden '\.devagent' crates scripts hooks openspec/specs .pi`.

### 4. Replace the skills

| Remove from `.pi/` | Rodeo replacement |
| --- | --- |
| `skills/tdd` | `test-driven-development` |
| `skills/openspec-explore` | `shape` |
| `skills/openspec-propose` | `specify` |
| `skills/openspec-apply-change` | `build` |
| `skills/openspec-archive-change` | `close` |
| `skills/project-docs` | `docs-reader` rule |
| `skills/docs-writer` | `docs-site`; first keep any scryrs-specific verification steps it holds |
| `prompts/opsx-*.md` | the skills above, with `review-spec` for `opsx-validate` and `close` for `opsx-code-review` |

- Remove the `openspec-*` skills and `opsx-*` prompts only after step 5, because the open changes use the old schema.
- Keep the skills about scryrs: `add-adapter`, `add-cli-command`, `crate-map`, `dashboard-ui`, `graph-core-changes`, `pi-hook-changes`, `testing-this-repo`.
- Keep the tool skills, which the rodeo does not offer: `ccc`, `frontend-design`, `likec4-dsl`, `mcp-builder`, `playwright-cli`, `shadcn-vue`.
- `curate-skills` and `CONVENTION.md` overlap with `writing-for-agents`. Compare them before removing either.
- Then fix references to removed skills in `AGENTS.md`, `CONVENTION.md`, `testing-this-repo`, `graph-core-changes` and `curate-skills`.

### 5. Settle the nine open changes

All nine name the old `spec-driven` schema. Counts are tasks done and open in `tasks.md`.

| Change | Done | Open | Proposal |
| --- | --- | --- | --- |
| `live-dashboard-proposals` | 21 | 0 | verify and archive |
| `live-dashboard-sessions-events` | 15 | 0 | verify and archive |
| `task-12579118-…` | 51 | 0 | verify and archive |
| `live-dashboard-routes` | 15 | 3 | finish, then archive |
| `live-signal-feed-motion` | 18 | 3 | finish, then archive |
| `trace-signal-fidelity` | 41 | 3 | finish, then archive |
| `public-binary-and-image-distribution` | 20 | 4 | finish, then archive |
| `agent-skill-surface` | 0 | 54 | place under an epic and specify again, or drop |
| `task-b67c22eb-…` | 0 | 13 | check whether #88 already shipped it, then archive, specify again or drop |

### 6. Remove the old site

Delete `.devagent/` once nothing outside `openspec/changes/archive/` names it. Update the documentation sections of `AGENTS.md` and `CLAUDE.md`, and the `.devagent` prefix in `scripts/skill-lint`. Done when `scripts/precommit-run` passes and that search is empty.

## Decisions made

- The default `docs/` site replaces `.devagent/docs/`, and skills come from the rodeo. The maintainer chose both on 2026-12-16; neither is a recorded decision yet.
- **Needs a shape round:** does the CLI's built-in docs path become `docs/`, or a setting? A setting suits other projects that use scryrs; a fixed path is simpler.
- **Needs a shape round:** do the four architecture diagrams and the roadmap diagram stay? They need LikeC4 code generation and `theme/ClientOnly.tsx`, which the scaffold lacks. If they stay, `.devagent/architecture/` needs a new home.
- **Needs a shape round:** do route references keep the form `project-docs/<slug>`?

## Assumptions

- The three changes with no open tasks are really finished. **Confidence:** medium. **What would change this:** a spec in the change that the code does not meet.
- The reference pages are current enough to move without a rewrite. **Confidence:** medium. **What would change this:** a contradiction with `crates/`, which wins over the docs.

## Next step

- **Skill:** `shape`, after the maintainer has run `/vision`.
- **Target:** an epic for this migration.
- **Action:** settle the three open questions above, then specify step 3 as its first change.
