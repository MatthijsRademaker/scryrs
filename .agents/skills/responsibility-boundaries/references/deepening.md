# Deepening a cluster of shallow modules

Before merging a cluster of shallow modules into a deep one, classify each of the cluster's dependencies. The class sets how the deepened module is tested across its seam.

## Dependency classes

1. In-process computation or state, with no I/O: merge the modules and test through the new interface.
2. A dependency with a local stand-in, such as an in-memory filesystem or an embedded stand-in for a database: test with the stand-in running in the test suite. The seam stays inside the module, and the interface shows nothing of it.
3. A remote service the project owns: keep the logic in the deep module and put the transport behind an interface at the seam, with one implementation for production and an in-memory one the tests use. The logic then sits in one module although it is deployed across a network.
4. A service the project does not control: take it in at the seam as an injected dependency and substitute it in the tests.

## Internal seams

A deep module may keep seams inside its implementation for its own tests. Its internal seams stay out of its interface, even when its tests use them.

## Replace the tests, do not layer them

Write the new tests at the deepened module's interface. Once tests at the deepened interface exist, delete the shallow modules' tests instead of keeping them beside the new ones.
