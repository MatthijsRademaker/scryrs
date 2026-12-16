---
name: guardrails
description: Runs the project's guardrail commands on every file the agent edits, at the end of its turn and before its git commit, sends it back with the errors on the lines it changed and blocks a commit that makes a counted metric worse.
metadata:
  subject: "harness-guardrails"
  slots: "guardrails"
  events: "edit, stop, commit"
  enforcement: "scripts/check-guardrails.mjs"
---
# Guardrails

On each edit, this hook runs the project's own checks on the edited file and blocks the agent when they report errors on lines it changed since the base branch, or warns it for a check marked as a warning. When the agent ends its turn, the hook runs those warning checks again on every changed file and the project's whole-project checks, and sends the agent back while any of them fails. Old problems on lines it did not touch stay quiet. Before the agent's `git commit` runs, the hook counts the project's escape hatches or other debt with the project's counting commands, blocks the commit when a count is worse than the baseline committed in the repository, and tightens that baseline in the same commit when a count improves.

## The guardrails file

The contract's `guardrails` slot maps a JSON file, such as `.agents/guardrails.json`:

```json
{
  "base": "origin/main",
  "edit": [
    { "command": "npx prettier --write \"$RODEO_GUARDRAILS_FILE\"" },
    { "command": "npx eslint --format unix \"$RODEO_GUARDRAILS_FILE\"", "paths": ["src/**/*.ts"] },
    { "command": "npx tsc --noEmit", "paths": ["src/**/*.ts"], "warn": true }
  ],
  "stop": [
    { "command": "make docs-drift" }
  ],
  "commit": [
    { "command": "git grep -o eslint-disable -- src | wc -l | awk '{ print \"eslint-disable\", $1 }'" }
  ],
  "baseline": ".agents/ratchet.json"
}
```

- `base`: required, a non-empty git ref, such as `origin/main`, or `main` in a repository without a remote. The changed lines are the edited file's working-tree lines added or changed against the merge-base of `HEAD` with it, committed and uncommitted alike; a new untracked file counts whole. A base that does not resolve blocks every edit until it is fixed.
- `edit`: required, an array, possibly empty, of the commands each edit runs, in order. Each entry has `command`, a non-empty shell string, optionally `paths`, a non-empty array of globs in the convention of a rule's `paths`, and optionally `warn`, `true` or `false`; an entry with `paths` runs only for an edited file one of them matches. An entry with `"warn": true` is a warn entry: what it finds warns on an edit and blocks at the end of the turn. `false` is the same as no `warn`.
- `stop`: optional, an array, possibly empty, of whole-project commands the end of each turn runs, in order. Each entry has exactly `command`, a non-empty shell string. Without `stop` the turn end runs only the warn entries.
- `commit`: optional, an array, possibly empty, of counting commands each agent `git commit` runs, in order. Each entry has exactly `command`, a non-empty shell string. Without `commit` a commit runs no command.
- `baseline`: the file, by a path relative to the project root that stays inside it, that keeps the counts. It is required when `commit` is non-empty and refused otherwise.
- No other key is allowed, so a moment this hook does not run, such as `push`, is refused rather than left unrun.

## How an edit is judged

Each matching command runs with `sh -c` from the project root, with `RODEO_GUARDRAILS_FILE` set to the edited file's path relative to the root and `RODEO_GUARDRAILS_BASE` to the merge-base commit.

- Exit 0 passes and shows nothing, so a formatter fixes the file silently.
- Otherwise, an output line names a location in the edited file when it holds the file's relative or absolute path followed by `:` and a line number, as `--format unix` and most compilers print. Lines that name a changed line block the edit with exactly those lines; locations only on unchanged lines pass.
- A failing command whose output names no location in the file blocks with its whole output and exit status, so a crashed or unparseable tool never reads as a pass.
- What a warn entry finds is a warning, not a block. When only warn entries find something, the edit goes on and the agent gets the warnings in its context. When another entry blocks the same edit, the block lists the blocking findings first and then each warning, marked as one.

## How a turn end is judged

When the agent ends its turn, the hook takes the changed files: every file whose working-tree content differs from the merge-base, committed and uncommitted alike, and every untracked file git does not ignore; a deleted file is not one.

- Each warn entry runs again, in the file's order, on each changed file its `paths` admits, exactly as on an edit of that file, and what it finds blocks. No other `edit` entry runs.
- Then each `stop` command runs once, in order, with `sh -c` from the project root, `RODEO_GUARDRAILS_BASE` set to the merge-base commit and `RODEO_GUARDRAILS_FILE` unset. Exit 0 passes silently; any other exit blocks with the command, its whole output and its exit status.
- The turn end is blocked with every finding, and it blocks again each time the agent tries to end its turn while one remains.

## How a commit is judged

Before an agent's Bash command that runs `git commit` goes ahead, the hook runs each `commit` command once, in order, with `sh -c` from the project root, `RODEO_GUARDRAILS_BASE` set to the merge-base commit and `RODEO_GUARDRAILS_FILE` unset.

- A command prints its counts on stdout, one `<metric> <count>` line each: a metric without whitespace, one space and a whole number, such as `eslint-disable 3`. Its stderr is shown only when it fails. A command that exits otherwise than 0, any other line, an empty one or empty output included, and a metric printed twice, by one command or by two, block the commit naming the command and the cause, and change nothing.
- The counts are compared with the baseline file as committed at `HEAD`, a JSON object of metrics to counts; the working tree's and the index's copies do not count. A count above its baseline blocks, naming the metric, the old and the new count; a baseline metric no command printed blocks, naming it. One block names all of them. `HEAD` without a baseline file means an empty baseline, and a baseline at `HEAD` that is not such an object blocks.
- Before writing anything, a baseline file in the working tree or the index that differs from both its `HEAD` version and the counts just printed blocks, naming the file and telling the agent to restore its `HEAD` version, so an agent cannot loosen the baseline by hand.
- On a pass where a count went down or a new metric appeared, the hook rewrites the baseline file with every printed metric, keys sorted, two-space indented and ending in a newline, and stages it with `git add`, so the tighter baseline lands in the same commit. Commit the baseline the first commit writes. On any other pass the baseline file and the index stay as they were.

What the commit check does not cover: a commit run as `git -C <dir> commit` and a person's own commits are not judged, since the hook runs only before the agent's Bash commands that start `git commit`; a commit that names its paths leaves a tightened baseline staged for the next commit; and the guardrails file is read from the working tree, so an agent that removes its `commit` and `baseline` keys, or edits a counting command, turns the ratchet off.

A missing `AGENTS.md`, contract section or `guardrails` row, a missing or invalid guardrails file and an unresolvable base block every edit, every turn end and every commit with the problem to fix, and run no command.

## Checks

`rodeo check` fails when the `guardrails` slot is unmapped, and this unit's `scripts/check-guardrails.mjs` fails when the mapped file is missing or invalid, naming the file and the key.
