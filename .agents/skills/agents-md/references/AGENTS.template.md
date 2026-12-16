<!-- Template for the portable sections of a project's AGENTS.md. Three optional sections: Voice, the rules (from `## Rule 1` through Rule 9) and Project contract. Comment lines are markers for the skill and are not copied into a project. -->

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

<!-- docs-conditional: offered only when `docs-site` is installed -->

## Project contract

| Slot      | Location           |
| --------- | ------------------ |
| glossary  | `docs/glossary.md` |
| decisions | `docs/decisions/`  |
| epics     | `docs/epics/`      |
