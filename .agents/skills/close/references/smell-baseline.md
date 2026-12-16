# Smell baseline

Twelve code smells that apply to the code of a change even when the project documents no standard. Match each against the diff.

- A documented standard overrides the baseline: where the project's standard endorses a construct a smell names, report no sighting.
- Each smell is a judgement call, a possible smell and never a hard violation: report it as "possible <smell>" with its place quoted; a new entry for it takes the smell's name as headed here.
- Skip what tooling enforces.

### Mysterious Name

**What it is.** A function, variable or type whose name does not say what it does or holds.

**Fix.** Rename it. When no honest name comes, the design is unclear: say so.

### Duplicated Code

**What it is.** The same logic shape appears in more than one place in the change.

**Fix.** Extract the shared shape and call it from each place.

### Feature Envy

**What it is.** A method that works on another object's data more than on its own.

**Fix.** Move the method onto the data it works on.

### Data Clumps

**What it is.** The same few fields or parameters travel together wherever they go, a type waiting to exist.

**Fix.** Bundle them into one type and pass that.

### Primitive Obsession

**What it is.** A bare number or string stands in for a domain concept.

**Fix.** Give the concept its own small type.

### Repeated Switches

**What it is.** The same `switch` or `if` cascade on the same value recurs at several sites.

**Fix.** Replace the cascades with polymorphism, or with one map the sites share.

### Shotgun Surgery

**What it is.** One logical change forces small edits across many files.

**Fix.** Gather what changes together into one module.

### Divergent Change

**What it is.** One file or module is edited for several unrelated reasons.

**Fix.** Split it so each module changes for one reason.

### Speculative Generality

**What it is.** An abstraction, parameter or hook added for a need the spec does not state.

**Fix.** Delete it and inline the code until a real need appears.

### Message Chains

**What it is.** A caller walks a long chain such as `a.b().c().d()` and depends on every link.

**Fix.** Hide the walk behind one method on the first object.

### Middle Man

**What it is.** A class or function that only passes calls on to another.

**Fix.** Remove it and call the real target directly.

### Refused Bequest

**What it is.** A subclass or implementer that ignores or overrides most of what it inherits.

**Fix.** Drop the inheritance and use composition.
