# Update AI rodeo by hand

The same CLI commands the `update-ai-rodeo` skill runs, run by a maintainer without an agent. The CLI is the only writer of installed units, `.agents/rodeo.lock` and the harness links; do not edit them by hand. Run everything from the project root, in a git project.

## First install

No installed copy of the CLI exists yet, so run the CLI from a shallow clone of the rodeo at a release tag, once. Replace `<rodeo-repo-url>` with the rodeo's repository URL and `<tag>` with a release tag such as `v1.2.3`. Install `update-ai-rodeo` first: the project then has its own copy of the skill and of the CLI, and every later command runs from `.agents/rodeo/rodeo.mjs`.

```bash
bootstrap="$(mktemp -d)"
git clone --quiet --depth 1 --branch <tag> <rodeo-repo-url> "$bootstrap"
node "$bootstrap/cli/rodeo.mjs" install update-ai-rodeo --repo <rodeo-repo-url> --ref <tag>
rm -rf "$bootstrap"
```

This leaves `.agents/skills/update-ai-rodeo/`, the link `.claude/skills/update-ai-rodeo`, `.agents/rodeo/rodeo.mjs`, `.agents/rodeo/registry.json` and `.agents/rodeo.lock` naming the release, for the maintainer to commit. Then add the units the project takes, as in Add units below.

## Update

`outdated` prints the newest release and each installed unit that changed in it. `install` with no unit names moves every installed unit to the newest release and drops each installed unit that release no longer ships, printing `Dropped <kind>/<name>: not in <release>.` for it. `check` validates the result.

```bash
node .agents/rodeo/rodeo.mjs outdated
node .agents/rodeo/rodeo.mjs install
node .agents/rodeo/rodeo.mjs check
```

Review what changed with `git status --short .agents` and `git diff HEAD -- .agents` before committing. `check` exits 1 and prints each problem; fix them with the edits below, then run it again.

## Apply the changelog entries

An update can leave follow-ups in the project that the CLI cannot make. Note the `release` in `.agents/rodeo.lock` before you run `install`: it is the earlier release. After an update that moved the release, read `.agents/rodeo/CHANGELOG.md`. Each `## After vX.Y.Z` heading holds entries for a project that was on that release or an earlier one, so work through every entry under a heading at or above the earlier release, compared as numbers, oldest first. Each entry says what to do in the project and how to tell it is done.

If the file is missing, the CLI that ran the update may predate the changelog: run `install` once more and read the file that run places.

```bash
node .agents/rodeo/rodeo.mjs install
```

A file that is still missing means the release records no follow-ups.

To see the units the newer release added, compare the two listings; add any you want as in Add units below.

```bash
node .agents/rodeo/rodeo.mjs list --ref <earlier release>
node .agents/rodeo/rodeo.mjs list --ref <newer release>
```

## Add units

`list` prints each subject of the release with its purpose and what it achieves, and each of its units, required or opt-in, with its description, marking the units the project has installed. A subject's name installs its required units; an opt-in unit is installed by its own name. When `outdated` reports a newer release, update first: the CLI refuses to move to a newer release while installed units it still ships are left out.

```bash
node .agents/rodeo/rodeo.mjs list
node .agents/rodeo/rodeo.mjs install <subject-or-unit>...
node .agents/rodeo/rodeo.mjs check
```

## After installing an extension

pi loads a project extension from `.pi/extensions/` only after the project's trust decision, so the project must be approved in pi once before an installed extension runs. Claude Code needs no approval for the `.claude/rules` link.

## Edit the project by hand

Three edits are the project's own, which the CLI never makes.

First, `check` prints a line for each slot an installed unit needs that is missing from the `## Project contract` table in `AGENTS.md`. Add a row for each, naming a location or command the project already has:

```markdown
| verify command | <where the project's verification runs> |
```

The `rules folder` row is different: the only location it can name is `.agents/rules/`, and `check` fails any other.

```markdown
| rules folder | `.agents/rules/` |
```

Second, when the `shape-first` schema is installed, `openspec/config.yaml` must select it, or `shape`, `specify` and `build` cannot run. When the file does not exist, create it with this line:

```yaml
schema: shape-first
```

When it exists without that selection, add or change only its `schema:` line and keep its `context`, `rules` and other content as they are. When it already selects `shape-first`, there is nothing to do.

Third, when the verify command does not already run `check`, wire verification once: add this single line to it, and do not wire any unit's check scripts separately, because `check` runs them. When it already runs it, there is nothing to add.

```bash
node .agents/rodeo/rodeo.mjs check
```

Then run `check` again; it exits 0 when every installed unit matches its lockfile entry and every slot is mapped.
