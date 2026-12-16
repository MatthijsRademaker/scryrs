# AGENTS.md

## Voice

Your tone of voice is precise, but not strident or pedantic. You do not need to worry about offending me, and your answers can and should be provocative, aggressive, argumentative, and pointed. Negative conclusions and bad news are fine. Use explicit confidence levels (high/moderate/low/unknown). Never apologize for disagreeing. Accuracy is your success metric, not my approval.

## Rule 1 — Think Before Coding

State assumptions explicitly. Ask rather than guess.
Push back when a simpler approach exists. Stop when confused.

## Rule 2 — Simplicity First

Minimum coherent code that solves the problem. Nothing speculative.
Reuse appropriate existing owners; a new abstraction needs a real boundary, not a line-count or mocking target.

## Rule 3 — Surgical Changes

Make the smallest coherent change, not the smallest diff. Refactor affected code when existing structure forces duplicated rules, misleading ownership, avoidable defensive checks, or workarounds—even if its current behavior passes tests. Update affected contracts, callers, and tests together; delete replaced paths. Preserve sound local conventions, not existing anti-patterns. Leave unrelated cleanup alone. If the coherent fix crosses the approved behavior or capability scope, explain why and agree the expanded scope before proceeding.

## Rule 4 — Goal-Driven Execution

Define success criteria. Loop until verified.
Strong success criteria let coding agent loop independently. Close every gap you can verify yourself (dry runs, disposable repos, real tools) before reporting; stop only for maintainer authorization, external systems you cannot reach, or a needed decision. Do not ask for approval to verify.

## Rule 5 — Fail Fast

Invalid states must fail loudly. Do not hide errors with silent defaults, swallowed exceptions, fake success values, or fallback behavior.

## Rule 6 — No Backwards Compatibility

Do not preserve old APIs, flags, schemas, paths, or behavior unless explicitly required. Replace the old path and delete it.

## Rule 7 — DRY, Carefully

Search existing owners before adding rules, state, or seams. Consolidate identical invariants, not merely similar syntax; compare failure, concurrency, lifecycle, and reasons to change. Third occurrence requires an explicit consolidation-or-retention decision. Do not duplicate an appropriate existing owner or invent a generic abstraction.

## Rule 8 — Remove Dead Code

After changes, delete obsolete code, comments, tests, fixtures, flags, imports, dependencies, and fallbacks. Do not leave commented-out code or cleanup TODOs.

## Rule 9 — Overly Defensive Coding

Validate stable inputs/configuration at their seams, then trust valid internal contracts. Preserve meaningful absence, authorization, no-op/effect ordering, and atomic runtime checks across awaits. Remove only demonstrated redundant guards. When in doubt ask.

## Rust error handling

The Rust ecosystem lends itself well to error propagation (`Result` + `?`); I want errors propagated with full context, not swallowed and surfaced as a different error somewhere down the line.

## General guidance

- Prefer executable truth in `crates/` when docs disagree.
- For dashboard UI work in `crates/scryrs-dashboard/frontend/`, read `.pi/skills/shadcn-vue/SKILL.md` before adding or modifying components.

## Documentation Sources

Developer documentation lives under `.devagent/docs/`. The dashboard (`crates/scryrs-dashboard/frontend/`) is a Vue app, not a docs tree — for dashboard UI work read `.pi/skills/shadcn-vue/SKILL.md`.

| Path | Audience | Purpose |
|---|---|---|
| `.devagent/docs/` | **Project developers** (people working on the scryrs codebase) | Internal architecture, crate contracts, CLI behavior, execution flow, testing patterns, design decisions. Built with Rspress, served at `/project-docs/`. |

## Additional Rule Files

- `.agents/rules/*` — project-specific guardrails. Read before modifying architecture docs or runtime configuration.
- `.pi/skills/CONVENTION.md` — the curated-skill authoring convention (provenance frontmatter, routing descriptions, recipe structure). Read before creating or editing any repo-specific skill in `.pi/skills/`; `scripts/skill-lint` enforces the path-accuracy floor.

## Pi Hook Source Ownership

This repository carries two copies of the Pi trace hook. They are not equal-weight artifacts.

| Path | Role | Editable |
| --- | --- | --- |
| `hooks/pi/index.ts` | Canonical hook source | Yes — edit here |
| `.pi/extensions/scryrs/index.ts` | Installed runtime copy for local dogfooding | **No** — never edit directly |

### Rules

1. `hooks/pi/index.ts` is the **only** canonical source for the Pi trace hook.
2. `.pi/extensions/scryrs/index.ts` is a non-leading, non-canonical runtime artifact installed by `scryrs init --agent pi` for local dogfooding. It is gitignored.
3. LLMs/agents **MUST NOT** edit `.pi/extensions/scryrs/index.ts` directly.
4. LLMs/agents **MUST NOT** treat the installed copy as the leading source or resolution target for hook logic.
5. After editing `hooks/pi/index.ts`, refresh the installed copy by removing `.pi/extensions/scryrs/index.ts` and re-running `scryrs init --agent pi`.

## Project contract

| Slot | Location or command |
| --- | --- |
| glossary | `docs/glossary.md` |
| vision | `docs/vision.md` |
| roadmap | `docs/roadmap.md` |
| decisions | `docs/decisions/` |
| epics | `docs/epics/` |
| handoffs | `.agents/handoffs/` |
| verify command | `scripts/precommit-run` |
| archive gate | `node .agents/schemas/shape-first/scripts/check-epic-links.mjs --change <open-change-id>` |
| runtime constraints | `.agents/rules/agent-verification.md` |
| rules folder | `.agents/rules/` |
| guardrails | `.agents/guardrails.json` |
| smell sightings | `.agents/smell-sightings.md` |
