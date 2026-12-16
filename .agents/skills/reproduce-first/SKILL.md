---
name: reproduce-first
description: Reproduce a bug before any theory or fix. Use when someone describes a bug, or on a failure nobody can explain.
metadata:
  subject: "development-toolbox"
  opt-in: "true"
---

# Reproduce first

Work the six steps in order. Redact every secret from each command, output and captured artifact you show, and say so when the redacted output is not enough to work with.

## 1. One failing command

Before any theory about the cause and before any fix, get one command that fails on this bug. Ways to make one, in order of preference:

- a failing test at a seam that reaches the bug;
- a scripted request against a running instance of the service;
- a command-line run on a fixture input, compared with output known to be good;
- a headless browser script that drives the page and asserts on what it renders;
- a captured request, payload or event trace replayed through the code path;
- a throwaway harness that calls the code path with only the parts of the system it needs;
- a loop over generated inputs, for output that is wrong only sometimes;
- a bisection run between a state without the bug and a state with it;
- the same input run through the old and the new version, with the outputs compared.

Then tighten the command. Make it faster: cut the setup the bug does not need. Make its signal sharper: assert the reported symptom, not the absence of a crash. Make its verdict deterministic: pin the clock, seed randomness, isolate the filesystem and the network. For an intermittent bug, raise how often it fails by repeating the trigger, running it in parallel or adding load.

When no way yields a failing command, stop: say what you tried, and go on to no theory and no fix.

Done when you have run the command and it:

- exercises the bug's code path and asserts the reported symptom, so it fails on this bug and passes once the bug is fixed;
- gives the same verdict on every run, or for an intermittent bug fails often enough to work against;
- runs in seconds;
- runs unattended.

## 2. Shrink

Keep the unshrunk case for step 5. Remove one thing at a time, an input, a caller, a setting, a piece of data or a step, and run the command after each removal; whatever makes the command pass goes back in.

Done when every remaining element is needed: removing any one makes the command pass.

## 3. Hypotheses

Rank a few hypotheses before testing any. Each states a prediction that can fail: if this is the cause, changing that makes the symptom disappear, or makes it worse. Sharpen or drop a hypothesis that predicts nothing.

State the ranked list, each hypothesis with its prediction, and continue with step 4.

## 4. Probe

Change one variable at a time, each probe tied to one prediction. Give every line of debug output one unique marker, so that cleanup can find it. For a performance regression, measure a baseline before changing anything.

Done when one prediction has held and the probes have ruled out the other hypotheses.

## 5. Fix

Where a seam reaches the bug, so that a test there fails as the first command does, write the regression test first, from the shrunk reproduction, and see it fail. Where no seam reaches it, say so in your report. Then apply the fix, see the regression test pass, and run the first command again on the unshrunk case.

Done when the first command passes on the unshrunk case.

## 6. Clean up

Done when the first command no longer fails, the marked debug output and every throwaway harness are removed, and your report states the confirmed cause.
