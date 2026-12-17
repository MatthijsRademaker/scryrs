## ADDED Requirements

### Requirement: Project docs name Markdown as the only publisher of reviewed evidence

Project documentation SHALL state that generic Markdown publishing consumes accepted review decisions from `.scryrs/accepted/` rather than raw proposal inbox files, and that Markdown is the only publishing surface: a docs site that shows the pages includes the output folder itself.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Proposals docs explain accepted-only publishing

- **WHEN** a reader consults `.devagent/docs/docs/proposals.md`
- **THEN** it describes `.scryrs/accepted/` as the Markdown publishing input
- **AND** it does not describe `.scryrs/proposals/` as automatically publishable adapter input

#### Scenario: Production suite docs name Markdown as the only publisher

- **WHEN** a reader consults `.devagent/docs/docs/production-suite.md`
- **THEN** the publishing milestone describes reviewed knowledge leaving `.scryrs/` through the generic Markdown adapter
- **AND** it names no other publishing surface

## MODIFIED Requirements

### Requirement: Markdown publishing remains framework-agnostic behind a reusable library boundary

The Markdown publishing capability SHALL expose `publish_accepted_markdown()` from `crates/scryrs-adapter-markdown` as the reusable rendering boundary for generic accepted-knowledge Markdown. Callers, including the shipped `scryrs` CLI, SHALL invoke this library API rather than re-implementing accepted-artifact loading, `ProposalReviewDecision` validation, `proposalId` sorting, Markdown rendering, or target-path derivation.

The adapter SHALL NOT assume any docs site's folder layout, routes, menu files, or frontmatter conventions, and SHALL continue to render plain generic Markdown at caller-selected output roots.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: CLI markdown publish reuses the library boundary

- **GIVEN** accepted Markdown-backed review decisions and a writable output directory
- **WHEN** a caller invokes `scryrs publish markdown <PATH> --output <DIR>`
- **THEN** the CLI delegates rendering to `publish_accepted_markdown()`
- **AND** the written files remain plain generic Markdown under the caller-selected output root
- **AND** the CLI does not duplicate adapter rendering logic

#### Scenario: Non-CLI callers keep the same generic Markdown boundary

- **GIVEN** any non-CLI caller that needs accepted Markdown output
- **WHEN** it invokes `publish_accepted_markdown(repo_root, output_root)` directly
- **THEN** the same deterministic accepted-only Markdown output is produced
- **AND** the adapter remains independent from any docs site's layout or metadata

## REMOVED Requirements

### Requirement: Project docs describe the reviewed-evidence publishing boundary

**Reason**: It places an Rspress publisher after the Markdown one.

**Migration**: None; "Project docs name Markdown as the only publisher of reviewed evidence" replaces it.
