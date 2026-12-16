---
name: test-driven-development
description: Test-driven development. Use when writing a test, or when building or fixing behaviour test-first.
metadata:
  subject: "development-toolbox"
  opt-in: "true"
---

# Test-driven development

These rules hold on each cycle of the red-green loop, from the first test to the last.

## A good test

A test checks behaviour through a module's interface, not its implementation, so it survives a refactor that keeps the behaviour.

## Where tests go

Tests go at the seams the work agreed. Where the work agreed none, pick the seam yourself, say in one line what a test there catches and what it misses, and continue.

Mock only what the project does not control, such as a remote service, the clock or a source of randomness, and never the project's own modules: those run for real in the test.

## Anti-patterns

- **Coupled to the implementation.** The test mocks a part inside the module, calls something private or reads the result through a side channel instead of the interface. The tell: it breaks on a refactor that kept the behaviour.
- **Tautological.** The expected value is computed the way the code computes it, so the test agrees with the code even when the code is wrong. The tell: the assertion repeats the code's own calculation. The cure: every expected value comes from an independent source, such as a literal known to be right, a worked example or the specification.
- **Horizontal slicing.** Writing every test before any implementation, which tests behaviour as imagined, before the code has taught anything. The tell: more than one new test is red at once. The cure is vertical slices: one test, its implementation, then the next, each test chosen with what the last cycle showed.

## The loop

- **Red before green.** Start each cycle with a failing test and see it fail on the missing behaviour, then write only enough code to pass it.
- **One slice per cycle.** One cycle holds one seam, one test and one minimal implementation.
- **Restructure on green.** Restructure only while every test passes, as a step of its own, never inside the step that makes a test pass. A restructuring step ends with every test still passing.
