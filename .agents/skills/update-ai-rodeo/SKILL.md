---
name: update-ai-rodeo
description: Install rodeo units into a project, update them to a newer release, or set up their verification.
metadata:
  subject: "rodeo-consumption"
  slots: "verify command"
---

# Update AI rodeo

Guide a project's maintainer through the rodeo's installer CLI: the first install, later updates and the project-specific follow-up the CLI must not guess. The CLI places, pins and validates units; this skill runs it, explains what changed and reconciles the project's contract and verification, asking the maintainer only where it would guess. Ask the maintainer in plain text, use no question tool and start no agent.

Before the first install or edit, record the paths `git status --porcelain --untracked-files=all` lists. A run that changed files ends by naming the paths the run wrote and proposing one commit of exactly those, on the current branch, with a drafted message. They are the paths the bootstrap and `install` placed, which are the installed units, `.agents/rodeo.lock`, the CLI, changelog and registry copies under `.agents/rodeo/` and the harness links, and the files your edits and the setups you carried out wrote. The CLI is the only writer of the paths it places, so they go into the commit even when the record lists them, as it lists the bootstrap's paths when the bootstrap ran before this skill started. Leave out every other path the record lists, even when the run also wrote it, and report each such path the run wrote as left to the maintainer. Commit only after the maintainer's yes, or without asking when the project's own guidance already authorizes that commit. Stage the paths by name, never with a command that stages the whole tree, such as `git add -A` or `git add .`. On a decline, commit nothing and report the paths left uncommitted.

## Resolve inputs

Read `## Project contract` in the project's `AGENTS.md`. Resolve the `verify command` slot before wiring any verification. If the slot is missing and the project already has a verify command, add its row as the reconciliation below says. If it has none, or the row points to an unavailable location, report it and ask the maintainer where the project's verification runs; do not guess a location, and do not write a guessed row.

## Run the CLI

Run only the CLI's own subcommands, as `node .agents/rodeo/rodeo.mjs <subcommand>` from the project root: `list` to see what a release offers, `outdated` to see what changed, `install` to place or update units and `check` to validate the result. Install only units and subjects the maintainer named or accepted in an offer. Never edit an installed unit, `.agents/rodeo.lock` or a harness link by hand; the CLI is their only writer. If a subcommand exits nonzero, stop and report the CLI's message; do not retry another way.

## First install

Guide the first install when the CLI is not installed, or `.agents/rodeo.lock` lists no unit besides `update-ai-rodeo`. A request to install the rodeo names no subject or unit: the offers decide what is installed.

1. When `.agents/rodeo/rodeo.mjs` does not exist, run the bootstrap in `references/manual.md` first, then go straight on to step 2: the first message after the bootstrap is the first offer. The bootstrap installs `update-ai-rodeo` first, so the project keeps its own copy of this skill and of the CLI.
2. Run `node .agents/rodeo/rodeo.mjs list` and offer the subjects it prints one subject at a time, in the order `list` prints them: each offer is a message about one subject alone that ends with its question, and the next offer waits for the maintainer's answer. The step is done when every subject `list` printed has had its own offer and answer. Begin each offer with the line `Offer <n> of <m>: <subject>`, where `<m>` counts the subjects you offer. Each offer gives the subject's purpose, what it achieves, and its required and its opt-in units that are not installed, each with its description, and asks whether to take the subject's required units and which of its opt-in units to take. Offer a subject with no required unit left to install as its opt-in units alone. A subject whose every unit is installed is not offered.
3. After the last subject is answered, run `install` once, naming each subject whose required units the maintainer accepted and each accepted opt-in unit. Then summarise, run `check` and reconcile the contract, the verification and `openspec/config.yaml`, as after every install.
4. Once step 3's edits are made and each question it asked is answered, offer, one at a time, the setups other skills carry out for the units now installed; each setup offer is a message of its own that ends with its question: a docs site when `docs-site` is installed, carried out by the `docs-site` skill, then the `AGENTS.md` sections when `agents-md` is installed, carried out by the `agents-md` skill, and start each only after the maintainer's yes. Read a skill installed during this session from `.agents/skills/<name>/SKILL.md`.
5. Last, offer the setups only the maintainer starts, each in a message of its own once every offer of step 4 is answered: the vision session when `task-workflow` is installed and, after it, the orchestration setup when `orchestration` is installed. For an accepted one, tell the maintainer that typing the skill's command starts it (`/vision` and `/orchestrate` in Claude Code), the `vision` skill's command before the `orchestrate` skill's, and that each runs best in a fresh session on a large model. Start neither. When `task-workflow` is installed, say that `check` fails on the missing vision page until the vision session has run.
6. End once every offer has been accepted or declined, reporting each declined offer and each open edit, with the one commit of the paths the run wrote that the start of this file describes; it covers the files the setups you carried out wrote.

## Install and update

1. First install: follow the section above.
2. Update: read `release` from `.agents/rodeo.lock` and keep it as the earlier release, then run `outdated`, then `install` with no unit names, which moves every installed unit to the newest release and drops each one that release no longer ships, printing a `Dropped` line for it. Then read `.agents/skills/update-ai-rodeo/SKILL.md` again, the whole file and not a diff of it, and follow that text's steps after `install`, because the text you loaded before `install` is the earlier release's. Offer the units the newer release adds and apply the changelog entries the update skipped, as below.
3. Add a unit: run `node .agents/rodeo/rodeo.mjs install <unit>` naming the unit. When `outdated` reports a newer release, update first; the CLI refuses to move to it while installed units it still ships are left out.
4. After every install, run `check` and report each problem it prints.
5. After an install that adds an extension, tell the maintainer that pi loads a project extension from `.pi/extensions/` only after the project's trust decision, so the project must be approved in pi once before the extension runs; `references/manual.md` says the same.

## Summarise the changes

After `outdated` or `install`, give the maintainer a summary with one line per unit the install touched or `outdated` named: installed, updated, dropped or unchanged, with the counts of its changed lines. Derive the lines from `git status --short .agents`, `git diff --stat HEAD -- .agents`, `git diff HEAD -- .agents/rodeo.lock`, which shows the lockfile before and after, and the outdated notice. Add the outdated notice's lines for units you did not update, including local installs it reports as unreleased. Run no other `git diff` of `.agents`: read a unit's full diff only when the maintainer asks about that unit. Take no copy of the lockfile: before `install`, read only its `release`.

## Reconcile the contract and verification

The request that started this skill authorizes every edit below whose content you can work out: make it without waiting for the maintainer's yes and report it, because each edit is local and uncommitted and shows in the diff before the commit. Ask only where this section says to ask, where you would otherwise guess.

After an install, read the slot problems `check` prints. For each slot an installed unit needs that is not mapped in `## Project contract`, add a row naming a location the project already has. When the project has no location for a slot, ask the maintainer where it is and never write a guessed row; when the maintainer names none, report the slot as open.

The `rules folder` slot is the exception, because its location is fixed: add the row `.agents/rules/`, and do not ask for a location or add another (see `references/manual.md`).

When the verify command does not already run `node .agents/rodeo/rodeo.mjs check`, add that single line `node .agents/rodeo/rodeo.mjs check` to it; when it already runs it, leave the verify command unchanged. Do not wire any unit's check scripts individually; `check` runs them.

When `.agents/rodeo.lock` lists the `shape-first` schema, also read `openspec/config.yaml`, OpenSpec's fixed location and not a contract slot; without a config selecting that schema, `shape`, `specify` and `build` cannot run.

When the file is missing, write it containing `schema: shape-first`. When it has no `schema:` line, add the one line `schema: shape-first` and leave its `context`, `rules` and other content as they are. When it already selects `shape-first`, change nothing. When its `schema:` line names another schema, show the edit that changes that line and make it only after the maintainer's yes; a declined edit leaves the file unchanged and is reported as open. The CLI never writes `openspec/config.yaml`; the manual reference gives the edit.

After your edits, run `check` again and report the result.

## Offer the added units

After an install that moves the project to another release, list both releases, `node .agents/rodeo/rodeo.mjs list --ref <earlier release>` and `node .agents/rodeo/rodeo.mjs list --ref <newer release>`, taking the earlier release as the changelog step below takes it. Offer each unit that the newer listing prints and the earlier does not, that is not installed and whose subject has an installed unit, with its description and whether it is required or opt-in. Install an accepted unit by its name and report a declined one. A unit both listings print is not offered, so a unit the maintainer declined before stays declined.

## Apply the changelog entries

An update can leave follow-ups in the project that the CLI cannot make: open changes, a copied docs app, living specs. The rodeo lists them in `.agents/rodeo/CHANGELOG.md`, which `install` places beside the CLI copy. This applies after an install that moves the project to another release; a first install has no earlier release and no entries.

1. Read `.agents/rodeo/CHANGELOG.md` after the install. Take every entry under a `## After vX.Y.Z` heading whose version, compared as numbers, is at or above the earlier release, oldest first. Skip entries under lower headings.
2. The earlier release is the `release` in `.agents/rodeo.lock` as it was before `install` ran. When it cannot be read or is not a release version, ask the maintainer which release the project had before.
3. For each entry, say what it asks. Apply an entry you can apply as written without waiting for the maintainer's yes, report the edit and run the check the entry names as its proof, reporting its result.
4. Ask the maintainer about an entry that offers a choice or needs a judgment the entry does not settle, and act on the answer; a declined entry leaves the project unchanged and is reported as open.
5. When the file is missing after an update, the CLI that ran the update may predate the changelog, so run `node .agents/rodeo/rodeo.mjs install` once more and read the file that run places. When it is still missing, report that the release records no follow-ups.
6. Do not fetch release notes from the network; the installed changelog is the only source.
