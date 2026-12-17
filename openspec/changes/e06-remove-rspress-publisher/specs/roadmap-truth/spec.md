## MODIFIED Requirements

### Requirement: Phase 7 narrative includes partial delivery marker for publishing adapters

Phase 7 of `roadmap.mdx` SHALL include a partial-delivery note naming the shipped `scryrs publish markdown` command.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Shipped publish commands are named

- **GIVEN** `crates/scryrs-cli/src/publish.rs` exposes `scryrs publish markdown`
- **WHEN** `roadmap.mdx` Phase 7 narrative is read
- **THEN** it SHALL name the shipped publish command and no Rspress publisher
- **AND** it SHALL state the remaining gap (broader docs-surface targets beyond Markdown)

### Requirement: Near-term milestones mark shipped items as delivered

Near-term milestones M7, M9, and M10 in `roadmap.mdx` SHALL be marked as delivered (✅ Shipped) since the corresponding commands are shipped.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: M7 review loop beta is marked delivered

- **GIVEN** `scryrs proposals list|accept|reject` is shipped
- **WHEN** the near-term milestones table is read
- **THEN** milestone M7 (Review loop beta) SHALL be marked as delivered with ✅ Shipped

#### Scenario: M9 runtime explain beta is marked delivered

- **GIVEN** `scryrs route explain --query` is shipped
- **WHEN** the near-term milestones table is read
- **THEN** milestone M9 (Runtime explain beta) SHALL be marked as delivered with ✅ Shipped

#### Scenario: M10 adapter suite beta is marked delivered

- **GIVEN** `scryrs publish markdown` is shipped
- **WHEN** the near-term milestones table is read
- **THEN** milestone M10 (Adapter suite beta) SHALL be marked as delivered with ✅ Shipped
