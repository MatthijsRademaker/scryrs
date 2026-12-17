## ADDED Requirements

### Requirement: Publish verification runs the Markdown publisher through the shipped CLI

The production verification suite SHALL verify accepted-knowledge publishing through the real `scryrs` binary rather than only through adapter examples. `scripts/verify-publish` SHALL execute `scryrs publish markdown <PATH> --output <DIR>` against deterministic fixtures and SHALL NOT build a docs site.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Production verification exercises markdown publish through the CLI

- **GIVEN** deterministic accepted, pending, and rejected publish fixtures
- **WHEN** the publish verification lane runs
- **THEN** it invokes `scryrs publish markdown <PATH> --output <DIR>` through the real `scryrs` binary
- **AND** it verifies deterministic Markdown output for accepted decisions only
- **AND** it verifies pending and rejected artifacts do not publish
- **AND** it verifies a file already in the output folder is kept

## MODIFIED Requirements

### Requirement: Production verification composes the existing release lanes instead of reimplementing them

`scripts/verify-production-suite` SHALL compose the existing verification lanes plus the new core artifact-loop lane rather than duplicating their logic. The required composed coverage is:

- `scripts/check`
- `scripts/test --full`
- `scripts/security`
- `scripts/verify-install`
- `scripts/verify-trace-capture`
- `scripts/verify-live-hotspots`
- the deterministic core artifact-loop lane
- `scripts/verify-publish`
- a runnable privacy assertion lane

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Release gate covers the documented production lanes

- **GIVEN** a release candidate workspace
- **WHEN** `scripts/verify-production-suite` runs
- **THEN** it executes the documented production lanes in one authoritative flow
- **AND** it does not replace those lanes with duplicated inline logic
- **AND** the final exit status reflects the first failed required lane

#### Scenario: Live server coverage is included and dashboard automation stays out of scope

- **GIVEN** the production suite includes live verification
- **WHEN** the live lane runs
- **THEN** it uses the existing live server verification path to prove remote ingest, idempotent replay, hotspot query, and SSE replay/resume
- **AND** the automated gate does not claim live dashboard browser verification
- **AND** the dashboard boundary is documented explicitly instead

## REMOVED Requirements

### Requirement: Publish verification exercises the shipped CLI surface

**Reason**: It requires an Rspress publish and a docs build, which are gone.

**Migration**: None; "Publish verification runs the Markdown publisher through the shipped CLI" replaces it.
