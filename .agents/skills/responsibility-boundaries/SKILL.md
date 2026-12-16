---
name: responsibility-boundaries
description: Assess and improve the responsibility boundaries a change touches, namely contracts, invariant ownership, naming, readability, foldering and navigation. Use whenever code is written or changed, with or without OpenSpec.
metadata:
  subject: "development-toolbox"
  opt-in: "true"
---

# Responsibility-Boundary Assessment

Use this for the structure a change affects. The approved request or active change sets the scope. Preserve behavior unless the approved request or active change explicitly changes it.

## Required investigation

1. Read `AGENTS.md` and the guidance it routes to, including the stack and test instructions that apply. The project's guidance owns policy, boundaries, naming and review triggers.
2. Trace the requested flow from entry to exit, its consumers, the owners of its state and invariants, and the order of its effects, failures and cancellations. Done when every caller of the changed code and every owner of the state and invariants it touches is named.
3. Identify the affected files, contracts and tests, and place each in exactly one of behavior-preserving restructuring, approved behavior change and unrelated finding. Done when each affected file, contract and test sits in exactly one of the three groups.
4. Map `current owner -> burden/invariant -> intended owner` in proportion to the work. Small work may use a short rationale; larger ownership work needs the relevant flow and responsibility matrix.
5. Apply the project's review triggers. Weigh reuse, consolidation, local helpers or simplification, justified retention and extraction together. Determine each part's actual reason to change and whether its lifecycle is independent, rather than making a class per private phase.
6. Give each module a name that says what it does and what it is responsible for, and assess readability inside a function. Treat the length of a file, class or function as a signal to examine its responsibilities, never as a rule to split it: split a module only where you find two reasons to change. Limits on size, complexity or nesting depth belong in the project's linter configuration.
7. Before adding a seam, state or rule, search the appropriate existing owners; on the third occurrence, compare semantics, failure and concurrency behavior, and reasons to change. Explain the consolidation, or why the occurrences are genuinely independent and are retained apart.
8. Inspect navigation across the whole affected flow. Remove meaningless pass-through chains; justify any retained seam by its real boundary, its consumers and the knowledge it hides. When you find shallow modules or a pass-through chain, read `references/deepening.md` first. Fewer lines, files or branches are not success by themselves.
9. Work within the approved request or active change. Agree any material expansion of scope or behavior before implementing; crossing files, folders or interfaces alone, whatever their number, does not require a proposal or OpenSpec. In read-only mode, report findings without edits or paperwork.
10. Leave the code and structure the change affects better than you found it: restructure only while every test passes, and leave unrelated cleanup alone.
11. Implement in coherent steps, with focused build, behavior and boundary verification after each relevant ownership change, not only after an extraction. Migrate contracts, callers and tests and remove replaced paths together.
12. Review the whole affected flow and its cleanup before completion; apply the project's evidence rules. Update tasks or review records only when an OpenSpec change is active, not for every ordinary request.

## Preserve test intent

Identify the guarantee each affected assertion gives: behavior, public contract, dependency, provider isolation or state owner. Replace incidental private helper names, files or exact call shapes with equivalent effective checks; do not replace one incidental string pin with another or keep dead forwarding for green tests. Names that are real integration or architecture contracts stay protected.

Keep effective positive and negative architectural guards. When a private helper's shape blocks consolidation, test the equivalent accepted and rejected behavior and verify that the forbidden dependency still fails, with a disposable negative mutation when proportional. Do not delete meaningful protection or broaden exceptions. Apply the project's compatibility and composition rules; production fallbacks and legacy test adapters are not migration fixes.

## Review output

For a small request, report concrete findings, the affected invariant and owner, the rationale for simplification or retention, and the relevant evidence and its limits. Do not manufacture a full architecture report.

For a larger ownership change, report the relevant flow, the responsibility matrix, the most coupled owners, misleading names and folders, the target structure, the dependency and rescope order, and the cohesive owners intentionally retained. Use a diagram only when it improves understanding. For implementation, report the current checks, their results and their limits; for read-only review, never claim findings were implemented.
