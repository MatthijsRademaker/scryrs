# Brainstorms

How to write and archive a brainstorm in `docs/brainstorms/`. A brainstorm is an exploratory session kept where it can be read: the question, the paths rejected, and how confident each claim is. It is a source, not a decision.

## Header

Every brainstorm states these fields before its first section:

- **Question:** what the session set out to answer.
- **Status:** `open`, `converged`, or `superseded by NNN`, where NNN is the number of the brainstorm that replaces it.
- **Graduation candidates:** what should become canonical, each with where it should land.
- **Confidence:** for each claim that is not obvious.

```markdown
# NNN — Title

What the session explored, in one paragraph.

> **Non-canonical.** This page binds nothing.

- **Question:** ...
- **Status:** open
- **Graduation candidates:** ...
- **Confidence:** ...
```

## Rules

- Rejected paths and their reasons stay in the file. A changed conclusion gets an explicit supersession or a new brainstorm, never a silent rewrite.
- Links go one way. Canonical pages stand alone and cite no brainstorm; a brainstorm names where its candidates landed.
- `transcripts/` holds sessions word for word. Each transcript has a brainstorm page beside it, in `docs/brainstorms/`, that summarizes it.
- When every graduation candidate has landed, the page moves to `archive/` with one added `**Incorporated into**` line, and nothing else changes.
- `transcripts/` and `archive/` stay out of the site and `llms.txt`. The build excludes both folders, and `verify.mjs output` fails if a page from either one is built.
