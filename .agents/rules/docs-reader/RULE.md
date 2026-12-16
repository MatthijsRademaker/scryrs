---
name: docs-reader
description: Makes an agent read the project's docs site through its llms.txt one slice at a time, and only the pages it needs.
metadata:
  subject: "project-docs"
---

# Read the docs site progressively

Start at the built `docs/doc_build/llms.txt`, choose the one slice the question needs and read only the pages it needs. If that output is missing or stale relative to its sources, run `bun run build` in `docs/` first. If the build fails, report that and read only the targeted source pages.

Use source files for edits and for a decision's status: generated pages drop the frontmatter, and a source decision, not a rendered copy, decides whether a citation is active.

Do not read whole transcripts or `llms-full.txt` for orientation. Read a bounded transcript passage only when a current question needs it.
