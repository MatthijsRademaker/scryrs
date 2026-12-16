---
name: orchestrate
description: Set up an orchestrator in a project, which the maintainer starts to work a queue unattended through worker sessions of agreed personas, or change a project's personas.
disable-model-invocation: true
metadata:
  subject: "orchestration"
  setup-command: "/orchestrate"
  setup-file: ".agents/orchestrate/orchestrate.json"
---

# Orchestrate

Set up a project so the maintainer can start an orchestrator that works a queue unattended. The orchestrator works each task through the project's workflow steps, each in a fresh worker session of an agreed persona, through a launcher the project owns, within a budget, and leaves a record the maintainer reviews afterwards.

The rules of a run are in `references/protocol.md`, what a worker returns is in `references/worker-contract.md`, how the advisor decides a worker's questions from its scout's map is in `references/advisor-contract.md`, and where a run keeps its files is in `references/conventions.md`. The templates under `assets/` become files the project owns once the setup places them; the project adapts them from then on.

## Setup

Run it from the project root. Use no question tool and start no agent.

1. Run the question round that agrees the personas with the maintainer, in the form of `shape`'s question loop, given here so the setup needs no other skill: in plain chat, one question at a time, the question whose answer would change the outcome most first, and wait for the answer before you ask the next. A question states the problem and what it costs, then the recommendation, then what the recommended answer commits the maintainer to: what they will do or live with from then on. Word it so that yes accepts the recommendation, and lay it out as a heading that names the decision, not the recommendation; the problem and its cost as plain text; a quoted block with one line under the bold lead "Recommended" and one under the bold lead "You commit to"; and the question itself as the last line. A question that offers a value says whether it is the rodeo's default or what you found in the project or on the machine.
   - The round offers the reference personas from `assets/reference/personas/`, each with its default pin, its persona description and its reason. The base set is the developer, the lead developer, the business analyst, the advisor, the scout and the worker scout; the dreamer comes as a further offer for a trial beside the lead developer on the step that shapes work. The maintainer accepts, adapts or rejects each. A further persona the project needs is agreed with its default model and effort, its persona description and its reason.
   - A persona names no epic, change or queue and no workflow step or skill: the test for a proposed persona is whether it fits the next epic unchanged. How much a task demands is graded by the difficulties of a step's offers, not by a persona per grade. A model is the full model id the session reports, not an alias, because the launcher fails a worker whose session reports another.

   The same round agrees:
   - the steps a task takes in this project, in order, each with what a session follows on it, what proves it done and its offers: the personas that may take it, each at one or more named difficulties, an offer with a model and effort of its own where it differs from the persona's default. The round proposes the steps and the maintainer corrects them: from the reference workflow `assets/reference/workflow.json` when `.agents/rodeo.lock` lists a skill for each of its step names, and otherwise drafted from the project's AGENTS.md, where it has one, and its installed skills;
   - the reserved personas `advisor`, `scout` and `worker-scout`, which the launcher runs itself: the advisor, which decides the workers' questions in the launcher's advisor rounds and so carries the run's judgement; the scout on a lighter model than the advisor, since it only maps where a question points; and the worker scout, which the launcher runs before every new worker session, on a pin of its own;
   - the orchestrator's own model and effort. The round recommends the pin that the shipped `orchestrate.json` carries, which can be lighter than the advisor's because the orchestrator decides no question;
   - the context window in tokens of every model a persona or an offer names. The windows that the shipped `orchestrate.json` holds serve for the reference personas' models;
   - the shipped defaults, offered unchanged: a worker threshold of 40 and an orchestrator threshold of 20 percent of the context window, each threshold shown in tokens of the windows it applies to, beside its percentage; the parallel-worker cap of 3; the free-disk floor of 20 GB; and the short-window line at 90 percent of the five-hour window;
   - one question about the host: whether the project's full gate holds something parallel workers cannot share, such as a fixed port, a simulator, a database or most of the machine's memory. On a yes, the round offers a lower cap;
   - whether the maintainer's status line may be changed for the usage sensor, since it lives outside the project;
   - the maintainer's standing authorization for a run: what an unattended run may commit, merge, push or open, and the intent an advisor should weigh when a worker's question reaches it.
2. Only after that round, write one `.agents/orchestrate/personas/<persona>.md` per agreed persona, `advisor.md`, `scout.md` and `worker-scout.md` among them. A persona taken from a reference persona starts from that file, with the round's adaptations; any other starts from the persona template `assets/persona.md`. Record the round in `.agents/orchestrate/personas/README.md`, starting from `assets/project/.agents/orchestrate/personas/README.md` when the project has none:
   - each persona, with the reference persona it came from, if any, and its reason;
   - the maintainer's reason for each offered pin or description that the round changed;
   - each rejected persona and why;
   - the steps with their offers, and whether the steps were proposed from the reference workflow or drafted, and the maintainer's corrections;
   - the context windows and the orchestrator's pin;
   - the defaults, with each threshold in tokens;
   - the answer to the host question.
3. Copy every file from `assets/project/` to the same path under the project root when the project does not have it yet, never overwriting a file it has. Then:
   - write the agreed values into `.agents/orchestrate/orchestrate.json`: `orchestratorModel` and `orchestratorEffort`, `contextWindows` with the window of every model a persona or an offer names, and no other, and any default the round changed;
   - write the agreed steps into `.agents/orchestrate/workflow.json`, in order, each as its `name`, `follows`, `provenBy` and `offers`, and each offer as its `persona` and `difficulty` and, where it has a pin of its own, its `model` and `effort`;
   - on a yes to the host question, write what the gate holds into the section `The host` of the project's run command, adding that section from the template when the command has none;
   - write the standing authorization, in the maintainer's words and dated, into the standing authorization section of the project's run command, in place of its placeholder paragraph.
4. Merge `assets/claude-settings.json` into the project's `.claude/settings.json`, keeping every existing entry: add `Agent` to `permissions.deny` and the two `SessionStart` entries when they are not there yet, and create the file when the project has none.
5. Add `.agents/orchestrate/runs/` to the project's `.gitignore` when it is not there yet.
6. Wire the usage sensor into the maintainer's status line, as the round agreed, by running `node .agents/orchestrate/launcher.mjs install-sensor`. It copies `assets/statusline-sensor.mjs` to `~/.claude/statusline-sensor.mjs` and puts `node ~/.claude/statusline-sensor.mjs | <the existing command>` in front of the status line command in `~/.claude/settings.json`, or makes `node ~/.claude/statusline-sensor.mjs > /dev/null` the status line when there is none. It is once per machine and wires nothing a second time, so a project on a machine that has the sensor runs it again harmlessly. The sensor writes `~/.claude/rate-limits.json`, which the launcher reads, whenever a session's status line renders. Skip this when the round did not agree to change the status line, and tell the maintainer the launcher then refuses a run until they wire it.
7. Run `node .agents/orchestrate/launcher.mjs check` and fix what it names until it passes.
8. Run `node .agents/orchestrate/launcher.mjs prove`, which starts one minimal session per pin. When it fails on a pin, agree a corrected pin with the maintainer and run it again. Its failure carries the session's own answer: when that says the account cannot run the pin's model, tell the maintainer so and offer to repin it.

Then tell the maintainer how a run starts, `node .agents/orchestrate/launcher.mjs start [--budget <percent>] [--parallel <n>] [<target>...]`, and that `/orchestrate-debrief`, in a fresh session after a run, reviews its decisions and takes them through the ones it does not keep. Say that a target is the maintainer's words for the work, which the orchestrator interprets against the project. Propose the first run's targets from what the setup read in the project, and give the exact `start` command with them, such as `node .agents/orchestrate/launcher.mjs start "<first target>" "<second target>"`, to run once the setup is committed. Leave committing the setup to the maintainer.

## Changing the personas or the steps

Adding, changing or removing a persona or a step later follows steps 1, 2, 7 and 8 for the personas and steps in question: a question round about them, their persona files and a new round in `personas/README.md`, the changed steps in `workflow.json` and the changed context windows in `orchestrate.json`, the launcher's `check` and its `prove`. It changes no other file.

## What a run uses

- `.agents/orchestrate/launcher.mjs`: starts the run and every worker at its pin, refuses what the run may not start, and audits each session's stream. Its `wait` runs the advisor and its scout for a worker that returns `question`, and writes their answers into the run decision log. Its `prove` starts one minimal session per pin and fails one that differs.
- `.agents/orchestrate/hooks/worker-context.mjs`: tells a worker, a scout or an advisor to hand over at its handover line. The launcher registers it for each session it starts.
- `.agents/orchestrate/hooks/run-state.mjs`: puts the run's budget, cap and recorded wrap-up and then the run state back in front of the orchestrator after a compaction or a resume.
- `.claude/commands/orchestrate-run.md`: the orchestrator's command, which the launcher's `start` sends as the session's first prompt.
- `.claude/commands/orchestrate-debrief.md`: the debrief, which the maintainer starts in a fresh session after a run. It reviews the run's decisions and takes the maintainer through the ones it does not keep and what the run left, and writes the outcome and the goals of the next run into the run decision logs.
- `.agents/orchestrate/orchestrate.json`, `.agents/orchestrate/workflow.json` and `.agents/orchestrate/personas/`: the run's settings with each model's context window, the steps a task takes with their offers, and the agreed personas.
