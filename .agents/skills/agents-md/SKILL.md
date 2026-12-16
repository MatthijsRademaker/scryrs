---
name: agents-md
description: Add, merge or update the portable sections of a project's AGENTS.md, or scaffold one, and create the CLAUDE.md that imports it.
metadata:
  subject: "rodeo-consumption"
  opt-in: "true"
---

# AGENTS.md sections

Put the portable sections of [references/AGENTS.template.md](references/AGENTS.template.md) into a project's `AGENTS.md`. The template has three optional sections, each found by its heading: `## Voice`, the rules (from `## Rule 1` through Rule 9) and `## Project contract`. The template's comment line marks the docs-conditional section for you and stays in the template.

After a merge the text belongs to the project: record it nowhere, neither in the lockfile nor as a marker in the file.

Throughout: ask in plain text, use no question tool and start no agent. Write only an edit you showed in full and got the maintainer's yes to; a decline leaves the file byte-identical and is reported as open.

## Steps

1. Read the project's `AGENTS.md` if it exists, and its line count. Read `.agents/rodeo.lock`: when it is missing or lists no `docs-site` unit, offer and add no `## Project contract`.
2. If the maintainer named no sections, ask which to add, listing only the offered sections the file does not already hold identically.
3. Compare each chosen section with the file:
   - No `AGENTS.md`: propose a new file holding only the chosen sections.
   - Section absent: propose adding it after the file's existing content, changing none of its existing lines.
   - Section present under its heading: diff it against the template's current text. Report an identical section as unchanged and show one diff per differing section. The maintainer's yes to a differing section's diff selects that diff into the edit and writes nothing: step 4 counts the edit and step 6 writes it. A declined section stays as it is and the other diffs are still offered.
   - Project text that duplicates or contradicts a chosen section without the template's heading, such as its own version of a rule or of the voice paragraph: name that text and offer to keep, merge or replace it. Change or delete project text only in an edit with the maintainer's yes.
   - `## Project contract` already present: propose only the template rows the table lacks, and leave every other row as it is.
4. Count the lines the file would have after the edit. Above 150, blank lines included, stop before writing anything: report the resulting count and the lines the edit adds, propose no trimming of the project's text, and let the maintainer choose fewer sections.
5. Look for `CLAUDE.md` and `.claude/CLAUDE.md` in the project root. When neither exists, offer to create `CLAUDE.md` holding only the line `@AGENTS.md`, as its own edit separate from the `AGENTS.md` edit, saying that current Claude Code reads `AGENTS.md` without one and that the file is for a Claude Code that does not. Create it only after the maintainer's yes to that offer; a declined offer creates nothing. When one exists with no `@AGENTS.md` line, report that Claude Code reads it and not `AGENTS.md`, and propose that import line as its own exact edit, separate from the `AGENTS.md` edit. When the import is already there, say nothing about it and offer no new file. Never read or write `CLAUDE.local.md`.
6. Show each exact edit, the `AGENTS.md` edit, the import edit and the new `CLAUDE.md` as separate ones, and wait for the maintainer's yes to each. Write no other file: not the lockfile, an installed unit or a rules file.
7. Report what was written, what was declined and is open, and which sections were unchanged.
