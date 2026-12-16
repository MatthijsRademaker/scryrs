---
name: propose-candidate
description: Propose an improvement found in this project to the rodeo as a candidate pull request. Use when a project's agent has found a skill, rule or other unit worth sending back to the rodeo and the maintainer wants it proposed.
metadata:
  subject: "rodeo-consumption"
  opt-in: "true"
---

# Propose a candidate

Send one unit of this project (the source project) to the rodeo as a candidate: a folder of raw files and a note, in a pull request that the rodeo's maintainer reviews. Stripping, generalizing and releasing happen later, inside the rodeo.

Invoking this skill does not authorize a push. Step 7 asks first.

Throughout: ask one plain question at a time in text, use no question tool and start no agent. Edit, stage, commit and push nothing in the source project. Keep a step log of every command run, every file touched and in which repository, and everything you had to look up and where.

## 1. Find the rodeo

Read `source` in the source project's `.agents/rodeo.lock`; this skill holds no repository of its own. If the file is missing, or `source` is `null`, stop before cloning anything: say which of the two you found and ask the maintainer, in plain text, for the rodeo's repository.

Run `git status --short` and `git log -1` in the source project and keep the output for the final report.

## 2. Identify the unit

The maintainer names the unit. Its slug is the unit's folder name and its kind is `skill`, `rule`, `extension`, `schema` or `hook`. If the unit exists in more than one harness folder of the source project, compare the copies with `diff -r` and choose one; note which and whether they differ. The source project's name is its repository name unless the maintainer says otherwise.

## 3. Clone and branch

Make a scratch folder outside the source project, clone `source` into it and create the branch `candidate/<slug>`. Read the clone's `AGENTS.md` for its verification command and its scratch-folder variables, and find its commit-message rule in its commit-lint configuration. List its `candidates/` folder: if a candidate with the same slug or evidently the same improvement exists, say so at the stop.

## 4. Write the candidate

Create `candidates/<slug>/` and copy every file of the unit into it unchanged, with `SKILL.md` directly beside `CANDIDATE.md` for a skill. Do not strip, generalize, rename or reword anything. Compare each copy with its source by bytes (`cmp`).

`CANDIDATE.md` starts with this frontmatter and no other key:

```
---
source: <the source project's name>
kind: <the unit kind>
status: proposed
---
```

`source` must equal the denylist key of step 5 exactly, case included. The body has a title line naming the slug, one line saying which copy was taken and whether the copies differ, and these four sections:

- **What it does**
- **Why it may generalize**
- **What is project-specific**: state what in the files belongs to this project, such as names, paths, ports and references to files that do not exist elsewhere. State it, do not remove it.
- **Denylist entries**: the terms of step 5 with what each matches.

Change nothing in the clone except `candidates/<slug>/` and `sanitize-denylist.json`.

## 5. Suggest the denylist terms

The rodeo's gate rejects a unit file that contains a denylist term, case-insensitively. Propose at least one literal term: the source project's name, plus each project-specific string you find in the copied files. Search the copied files for each term and note the file it matches, or "no match, guard only" when none holds it. Do not judge whether a term is long or specific enough; the gate decides that.

Add the proposed list to the clone's `sanitize-denylist.json` as one key, the project's name, whose value is the array of terms. Keep the file's style, put the new key on its own line, and leave other keys unchanged. The gate requires the key before it accepts the candidate, so the proposal is written now and the maintainer's edits are applied after the stop.

## 6. Verify in the clone

Run, in the clone, the verification command its `AGENTS.md` describes with its scratch-folder variables set to a scratch folder, then `node cli/rodeo.mjs sanitize --check` and `node cli/rodeo.mjs registry --check`. Install dependencies first if the clone's `AGENTS.md` says to. Capture each command's exit status; do not report a check as passed without it.

Choose the pull request title as `docs: propose <slug> as a candidate` (`chore` is allowed) and check it against the clone's commit-message rule. Never use `feat`, `fix` or `perf`: those cut a release.

If a check fails, stop. Report the failing stage and its output, push nothing, weaken no check, edit no unit, skip no stage, and ask the maintainer how to proceed.

## 7. Ask before pushing

Show, in one plain message:

1. The candidate's `source` and `kind`, and the copy used.
2. The paths changed in the clone (`git status --short`).
3. The denylist terms, each with its file or "no match, guard only".
4. The pull request title.
5. Each verification command and its result.

Then ask whether to push and open the pull request, with your recommendation, and wait. A plain yes accepts everything shown; the maintainer may edit terms or the title first. Do not push or open anything before the answer.

If the answer is no, push nothing, open nothing, and report that the branch stays in the scratch clone and where.

## 8. Push and open the pull request

Apply the maintainer's edits. After an edit to the terms, rerun `node cli/rodeo.mjs sanitize --check` and report it. Commit with the title as the message, push `candidate/<slug>` and open one pull request against `main`. If pushing or opening fails, report the output and stop.

The body states what the candidate does, which copy was used, the denylist terms with their matches and the verification results. Name no project except the source project. Do not merge the pull request, cut a release or change anything else in the rodeo.

## 9. Report

Finish with the pull request URL and the step log. Run `git status --short` and `git log -1` in the source project again and say whether they match step 1.
