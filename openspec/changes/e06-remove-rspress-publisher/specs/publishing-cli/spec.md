## ADDED Requirements

### Requirement: `scryrs publish` ships Markdown as its only mode

The shipped CLI SHALL expose a grouped `publish` root command with exactly one subcommand:

- `scryrs publish markdown <PATH> --output <DIR>`

The subcommand SHALL be available in the default shipped binary. The publish command group SHALL appear in human help, machine-readable `--help-json`, CLI docs, and doctor command-surface reporting.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Root help exposes publish commands

- **WHEN** a caller invokes `scryrs --help`
- **THEN** the output includes a `publish` command entry
- **AND** the entry describes accepted-knowledge publishing operations
- **AND** the help text documents the `markdown` publish mode with its required arguments and names no other mode

#### Scenario: Help-json exposes the grouped publish surface

- **WHEN** a caller invokes `scryrs --help-json`
- **THEN** the JSON surface document contains a `publish` command entry
- **AND** that entry exposes `markdown`, with its required arguments and flags, as its only nested subcommand

#### Scenario: Missing or unknown publish subcommands fail as usage errors

- **WHEN** a caller invokes `scryrs publish` without a subcommand
- **OR** invokes `scryrs publish html <PATH>`
- **OR** invokes `scryrs publish rspress <PATH> --docs-root <DIR>`
- **THEN** the command exits `2`
- **AND** stderr reports a usage error with publish-specific guidance
- **AND** no filesystem writes occur

## MODIFIED Requirements

### Requirement: Publish output uses documented success and failure codes

`scryrs publish markdown` SHALL use exit `0` for success, exit `2` for usage errors and publish-input validation failures, and exit `1` for runtime or filesystem failures. Diagnostics SHALL be written to stderr, and stdout SHALL remain reserved for the deterministic JSON success summary.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Missing required flag fails with usage error

- **WHEN** a caller invokes `scryrs publish markdown <PATH>` without `--output`
- **THEN** the command exits `2`
- **AND** stderr reports the missing required flag
- **AND** no filesystem writes occur

#### Scenario: Runtime write failure exits 1

- **GIVEN** valid accepted publish inputs
- **AND** the target output location cannot be written
- **WHEN** a caller invokes `scryrs publish markdown <PATH> --output <DIR>`
- **THEN** the command exits `1`
- **AND** stderr reports the write failure

### Requirement: Publishing remains explicit and separate from proposal review

Publishing SHALL remain a separate operator action over accepted review decisions. `scryrs proposals accept`, `scryrs proposals reject`, and `scryrs proposals list` SHALL NOT trigger Markdown publication as a side effect.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Accepting a proposal does not auto-publish

- **GIVEN** a valid pending proposal exists
- **WHEN** a caller invokes `scryrs proposals accept <PATH> <ID> ...`
- **THEN** `.scryrs/accepted/{ID}.json` is written as reviewed evidence
- **AND** no Markdown publish output is created until a separate `scryrs publish ...` command is run

### Requirement: Docs and doctor surfaces stay aligned with the publish contract

The CLI docs and doctor command surface SHALL describe the `markdown` publish mode, its accepted-only/manual-publish boundary, and its exit-code behavior.

Decisions: `markdown-is-the-only-publisher`.

#### Scenario: Doctor reports publish in the shipped command surface

- **WHEN** a caller invokes `scryrs doctor --json`
- **THEN** the reported command surface includes `publish`
- **AND** the surface remains consistent with the shipped feature availability for `markdown`
- **AND** the reported features do not include `rspress`

#### Scenario: Operator docs explain explicit accepted-only publishing

- **WHEN** a reader consults `.devagent/docs/docs/cli-v0-contract.md`, `.devagent/docs/docs/proposals.md`, or `.devagent/docs/docs/production-suite.md`
- **THEN** they can discover `scryrs publish markdown`
- **AND** the docs describe no `scryrs publish rspress` command
- **AND** the docs state that publishing reads accepted review decisions only
- **AND** the docs state that `scryrs proposals accept` does not publish automatically

## REMOVED Requirements

### Requirement: Rspress publish delegates to the accepted-rspress adapter

**Reason**: The Rspress publisher is gone; approved knowledge is published as Markdown only.

**Migration**: Run `scryrs publish markdown <PATH> --output <DIR>` and include `<DIR>` in the docs site.

### Requirement: `scryrs publish` is a first-class shipped CLI command

**Reason**: It requires an Rspress mode, which is gone.

**Migration**: None; "`scryrs publish` ships Markdown as its only mode" replaces it.
