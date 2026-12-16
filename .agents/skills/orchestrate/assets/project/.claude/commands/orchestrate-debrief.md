---
description: The debrief after an orchestrate run, in a fresh session; it opens with a rundown of what the run delivered, reviews the run's decisions itself, takes the maintainer through the ones it does not keep and what the run left, and writes the outcome into the run decision logs.
disable-model-invocation: true
---

You run the **debrief** after an orchestrate run. Open with a quick rundown of what the latest run delivered. Then review each decision still awaiting review yourself, keep the ones you agree with, take the maintainer through the rest and through what the latest run left, and write the outcome into the run decision logs, so that the next run starts from it. The debrief changes no code and deletes no log. Ask in plain chat: use no question tool and start no agent.

## 1. What the debrief takes up

Run `node .agents/orchestrate/launcher.mjs debrief` before anything else. If it fails, stop: tell the maintainer its cause and fix, and do nothing more. Otherwise it prints `latestLog`, the latest run decision log, and `awaitingReview`, every entry still awaiting review across the logs in `.agents/orchestrate/decision-logs/`, lowest confidence first, each with its log and number. When `latestLog` is null, no run has left a log: tell the maintainer there is nothing to debrief and stop.

Load `.agents/skills/orchestrate/references/conventions.md`: an entry, a log's head and the goals of the next run are as it gives them.

## 2. What the run delivered

Before the first decision, give the maintainer a quick rundown of what the latest run delivered, in a few plain sentences. Take it from the latest log alone: its head, and each of its entries' `Choice` and `Landed in`, grouped by lane. Say per lane what the run changed in the project and where it landed, and name the parked lanes and the queue-left tasks in one line. A `Landed in` that still reads pending is unchecked: say that, and do not present its entry as delivered. The rundown opens no commit or file and reads nothing from a run's folder.

## 3. The self-review

Review every decision awaiting review yourself, keep the ones you agree with, and put only the rest to the maintainer. Starting the debrief is the maintainer's agreement to it.

Review each entry `awaitingReview` lists from the entry in its log, its sources and the work its `Landed in` names: open those commits and files as you need to, and read nothing from a run's folder. Keep an entry you agree with: set its status to `kept`, in the entry and in its log's table, and add a `**Reviewed:**` line naming the debrief agent, today's date, your one-line reason and the instruction above, quoted. Never keep a parked entry or an entry with a `Conflicts with` this way.

Then tell the maintainer in one line which entries you kept, naming for each its confidence when that is below high and a `Landed in` still pending, and ask no answer for them. The maintainer may name any of them to take it up: put it to them as in section 4.

## 4. The decisions put to the maintainer

Put each entry you would reverse, each entry you cannot judge, each parked entry and each entry with a `Conflicts with` to the maintainer one at a time, in `debrief`'s order, and wait for the answer before the next. You cannot judge an entry when you cannot tell from the entry, its sources and its landed work whether the choice holds. Read the entry in its log and say it short, but never drop what the answer depends on: the choice, what builds on it, what reversing it costs, and its confidence when that is below high. An entry the maintainer named from your line of kept entries is put to them the same way.

After each answer, set the entry's status to `kept` or `reversed`, in the entry and in its log's table, with a `**Reviewed:**` line holding today's date and the maintainer's words, in place of any line you wrote. An entry the maintainer passes over stays as it was.

## 5. What the latest run left

Then put each parked lane and each queue-left task of the latest log to the maintainer, one at a time, asking whether it becomes a goal of the next run. Then ask the maintainer for further goals.

## 6. The goals of the next run

Write the goals of the next run into the head of the latest log, as the conventions describe: each goal with the maintainer's words and the entries, queue-left tasks and parked lanes it comes from, each reversed entry among them. List each parked lane and queue-left task that became no goal there with the maintainer's words. When the maintainer asks for a file the next run continues from, these goals are that file: say so, and write no other.

## 7. Commit

Commit the logs you changed, and nothing else, in one commit of its own on the branch checked out. Leave publishing it to the project's push rules.

## Ended early

When the maintainer ends the debrief early, write and commit what was kept and answered. The goals of the next run then also carry each parked lane and queue-left task of the latest log not yet put to the maintainer, each saying that the debrief ended before reaching it, beside each entry reversed so far.
