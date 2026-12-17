# Handoff: build the replacement of the workflow skills

## Original task

- **Source:** [epic e06](../../docs/epics/e06-one-set-of-docs-and-skills.md), item 3 under its changes.
- **Task:** remove the project's own workflow skills that the rodeo's skills replace, and the skill-refresh machinery.

## Goals

- Delete `.pi/skills/` `tdd`, `openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-archive-change` and `curate-skills`, the file `.pi/skills/CONVENTION.md`, and `.pi/prompts/opsx-*.md`.
- Remove the `metadata` block (`curated`, `sources`, `last-verified`, `verified-commit`) from the seven remaining curated skills: `add-adapter`, `add-cli-command`, `crate-map`, `dashboard-ui`, `graph-core-changes`, `pi-hook-changes`, `testing-this-repo`.
- Remove the `sources` glob check and the mentions of the convention from `scripts/skill-lint`. The path check stays.
- Fix what names the removed files: `AGENTS.md` (Additional Rule Files), `.pi/README.md`, and the description of `testing-this-repo`, which should name `test-driven-development`. `AGENTS.md` then states the rule of the decision below in the convention's place.

## Non-goals

- `docs-writer` and `project-docs`: they leave with the old docs site.
- Other claims in the remaining skills. The publisher removal, `e06-remove-rspress-publisher`, corrects `add-adapter`, `crate-map`, `docs-writer` and `testing-this-repo`.
- `.pi/prompts/investigate.md` and the tool skills.
- Installed units: the links in `.pi/skills/` that point into `.agents/`.

## Current state

- **Branch:** `main`, ahead of `origin/main`; nothing pushed.
- **Commits:** the commit that adds this handoff, on top of `234211c`.
- **Uncommitted work:** none.
- **Verification commands and results:** `node .agents/rodeo/rodeo.mjs check` passes. `scripts/skill-lint` and `scripts/precommit-run` were not run; no code changed.

## Decisions made

- [changes-keep-skills-true](../../docs/decisions/changes-keep-skills-true.md): why the refresh skill, its convention and the notes go.

## Assumptions

- The rodeo's skills cover everything the project needs from the old ones. **Confidence:** medium; they were matched by purpose, not compared line by line. **What would change this:** a scryrs-specific step in an old skill or prompt that no rodeo skill or rule has. Read each before deleting it.

## Next step

- **Skill:** `build`, as small work without a formal change.
- **Target:** item 3 of the epic.
- **Action:** read the old skills and prompts for scryrs-specific steps. Done when `scripts/precommit-run` passes and `rg -n --hidden 'opsx|openspec-(propose|explore|apply|archive)|skills/tdd|tdd skill|curate-skills|CONVENTION|last-verified|verified-commit' .pi .agents/rules AGENTS.md CLAUDE.md README.md scripts` finds nothing.
