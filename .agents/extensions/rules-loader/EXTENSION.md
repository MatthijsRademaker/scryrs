---
name: rules-loader
description: Loads the project's rules into pi. Always-on rules join the system prompt on every run, and a path rule is added once per session to the result of the first tool call on a matching file.
metadata:
  subject: "rodeo-consumption"
  opt-in: "true"
  slots: "rules folder"
---
# Rules loader

pi reads only `AGENTS.md` as project guidance, so this extension gives it the rules folder that Claude Code loads natively. It reads every `.md` file under the contract's `rules folder`, `.agents/rules/`, on each run and on each tool result, so a rule edited during a session applies at once.

- A rule without `paths` in its frontmatter is always-on: its text, without the frontmatter, is added to the system prompt's context files on every run.
- A rule with `paths` is added once per session, as an extra text item on the result of the first tool call whose string `path` input resolves inside the project and matches one of its globs. Any tool counts, not only pi's own. A new session starts again.
- `paths` is a block list of quoted globs; any other form of it makes the loader fail loudly, naming the file, rather than skip the rule.

pi loads a project extension only after the project's trust decision, so approve the project in pi once before this runs.
