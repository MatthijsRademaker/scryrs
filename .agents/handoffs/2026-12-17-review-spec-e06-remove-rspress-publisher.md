# Handoff: review-spec e06-remove-rspress-publisher

## Original task

- **Source:** [epic e06](../../docs/epics/e06-one-set-of-docs-and-skills.md), change 1, specified in [the change](../../openspec/changes/e06-remove-rspress-publisher/proposal.md).
- **Task:** remove the Rspress publisher; Markdown stays the only way to publish approved knowledge.

## Goals

- A reviewed specification that is ready for `build`.

## Non-goals

- Building the change.
- How `scryrs graph` reads docs and how routes refer to docs pages: the epic's change 2.

## Current state

- **Branch:** `main`, ahead of `origin/main`; nothing pushed.
- **Commits:** the commit that adds this handoff, on top of `8cbd57d`.
- **Uncommitted work:** none.
- **Verification commands and results:** `openspec validate e06-remove-rspress-publisher --strict` passes. The archive gate, `check-epic-links.mjs --change e06-remove-rspress-publisher`, passes. A trial archive in a copy of the repository succeeded. `scripts/precommit-run` was not run; no code changed.

## Decisions made

- [markdown-is-the-only-publisher](../../docs/decisions/markdown-is-the-only-publisher.md): the reason for this change.

Smaller choices made while specifying, for the reviewer to challenge:

- The publish check is renamed to `scripts/verify-publish`, because it no longer builds docs.
- The surface version goes to `0.21.0`, a minor step: the format of the `--help-json` document does not change. The policy in `cli-v0-contract.md` does not mention removed commands.
- Three requirements are removed and added under a new name instead of modified, because OpenSpec refuses a modified requirement that drops a scenario.
- `.openspec.yaml` sets `retire_capabilities: true`, so archiving deletes the empty `rspress-publishing-adapter` spec.

## Assumptions

- Nothing outside this repository uses `scryrs publish rspress`. **Confidence:** medium. **What would change this:** a project of the maintainer's that runs it. The maintainer was asked and named none.
- No required GitHub check depends on the name of the CI step that runs the publish check. **Confidence:** medium. **What would change this:** the branch protection settings of `main`.

## Next step

- **Skill:** `review-spec`
- **Target:** `e06-remove-rspress-publisher`
- **Action:** read the change's spec deltas against the living specs they change.
