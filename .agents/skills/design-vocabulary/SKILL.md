---
name: design-vocabulary
description: Vocabulary for a module's design. Use whenever code is written or changed, such as designing a module's interface or deciding where a seam goes.
metadata:
  subject: "development-toolbox"
  opt-in: "true"
---

# Design vocabulary

Say a design, a review finding or a test plan in these words, each in the one sense given here.

## Terms

- **Module**: anything with an interface and an implementation, at any scale: a function, a class, a package or a whole service.
- **Interface**: everything a caller must know to use the module correctly, which is more than its signature: the invariants it keeps, the order its calls must come in, the ways it fails, the configuration it needs and how fast it answers.
- **Implementation**: what is inside the module, the code a caller never has to read.
- **Depth**: how much behaviour sits behind the interface. A module is **deep** when much behaviour sits behind a small interface, and **shallow** when its interface is nearly as complex as its implementation.
- **Pass-through**: a module that adds an interface and hides nothing.
- **Seam**: a place where behaviour can be altered without editing in that place.

## How the terms relate

A module has one interface. A module's depth is measured against its interface, so a module stays deep however many small parts its implementation has, as long as its callers never learn of them. A seam is where an interface lives: choosing the place is one decision, and choosing what sits behind it is another.

Owner is a relation: the module that owns a responsibility or an invariant is its owner.

## Judging a module and a seam

Imagine a module deleted to see what it is worth. Where its complexity vanishes with it, the module was a pass-through; where the complexity reappears in its callers, the module earned its place.

A seam is real only when at least two things vary across it. With one it is indirection: an interface to learn and nothing to swap.
