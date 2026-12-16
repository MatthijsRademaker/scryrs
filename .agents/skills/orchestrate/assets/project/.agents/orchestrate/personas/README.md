# Personas

The record of the question rounds that agreed this project's personas and the steps a task takes. The launcher starts only a persona that has a file in this folder; this file is not a persona. A persona names no epic, change or queue and no workflow step or skill: the test for one is whether it fits the next epic unchanged.

## Round of <date>

| Persona | From | Model | Effort | Why it exists |
| --- | --- | --- | --- | --- |
| `<persona>` | <the reference persona it came from, or none> | `<model id>` | `<effort>` | <the reason, from the round> |

Changed offers: <each offered pin or description the round changed, with the maintainer's reason, or none>.

Steps, in `../workflow.json`: <proposed from the reference workflow or drafted from the project's AGENTS.md and installed skills>, with the maintainer's corrections: <the corrections, or none>. <Each step in order, with the personas it offers and the difficulties it offers them at, and why>.

Context windows, in `../orchestrate.json`: `<model id>` <tokens>, for every model a persona or an offer names.

The orchestrator: `<model id>` at `<effort>`. Defaults: workers hand over at <percent>% of their window, <tokens> tokens on `<model id>`, and the orchestrator compacts at <percent>%, <tokens> tokens. Parallel-worker cap: <n>. Free-disk floor: <n> GB. Short-window line: <percent>%.

The host: <the answer to the host question: what the project's full gate holds that parallel workers cannot share, and the cap that follows, or nothing>.

### Rejected

- `<persona>`: <why it was rejected>.
