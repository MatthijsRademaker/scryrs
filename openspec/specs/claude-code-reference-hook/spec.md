# claude-code-reference-hook Specification

## Purpose
TBD - created by archiving change task-72f2387e-4233-4295-b113-eac7b839485d. Update Purpose after archive.
## Requirements
### Requirement: Reference hook source lives under hooks/claude-code/

The system SHALL provide a reference hook implementation under `hooks/claude-code/` containing a JavaScript hook module (`scryrs-hook.mjs`), a consumer-facing README, and no committed consumer-side `.claude/` configuration files.

#### Scenario: Hook source is discoverable

- **WHEN** a Claude Code integrator navigates the repository
- **THEN** they find `hooks/claude-code/scryrs-hook.mjs` as the reference hook module
- **AND** they find `hooks/claude-code/README.md` with installation and usage instructions

#### Scenario: No consumer config is committed

- **WHEN** the repository is inspected
- **THEN** no `.claude/` directory, no Claude Code hook configuration file, and no consumer-side installation artifacts are present in the repository

### Requirement: Hook intercepts the supported Claude Code tool events with normalized subjects

The integration SHALL intercept `PostToolUse` and `PostToolUseFailure` events for `Read`, `Bash`, `Grep`, `Glob`, `Edit`, `Write`, `NotebookEdit`, `WebSearch`, and `WebFetch`, and SHALL pass through any other tool event without emitting trace data.

Path subjects (`Read`, `Edit`, `Write`, `NotebookEdit`) SHALL be persisted in canonical repository-relative form per the `trace-hook-contract` normalization requirement. Non-path subjects SHALL NOT be normalized: `Grep`/`Glob` patterns, `WebSearch` queries, `WebFetch` URLs, and `Bash` commands are not repository paths.

`Bash` SHALL remain captured only when `SCRYRS_DEBUG` is set to a non-empty value.

#### Scenario: Supported tool with a path subject is normalized

- **WHEN** a `Read`, `Edit`, `Write`, or `NotebookEdit` event is processed
- **THEN** the persisted subject is in canonical repository-relative POSIX form

#### Scenario: A WebFetch URL is not path-normalized

- **WHEN** a `WebFetch` event carries a URL containing `..` segments
- **THEN** the persisted `doc_ref` is the URL verbatim

#### Scenario: Unsupported tool passes through

- **WHEN** a post-tool event arrives for a tool outside the supported set
- **THEN** no trace event is emitted and the command exits 0

#### Scenario: Bash stays opt-in

- **WHEN** a `Bash` post-tool event arrives and `SCRYRS_DEBUG` is unset or empty
- **THEN** no trace event is emitted

### Requirement: Hook maps Claude Code tools to canonical TraceEvent families

The reference hook SHALL map Claude Code tool names to scryrs `TraceEventType` variants as follows: Read→FileOpened, Bash→CommandExecuted, Grep→SearchRun, Glob→SearchRun, Edit→EditMade, Write→EditMade, NotebookEdit→EditMade, WebSearch→SearchRun, WebFetch→DocRetrieved. Each event SHALL carry `tool_name` set to the original Claude Code tool name.

#### Scenario: Read tool maps to FileOpened

- **WHEN** the hook processes a Read post-tool event
- **THEN** the emitted TraceEvent has `event_type: "FileOpened"`
- **AND** `payload.type: "FileOpened"`
- **AND** `payload.path` contains the file path from the tool input
- **AND** `tool_name` is `"read"`

#### Scenario: Bash tool maps to CommandExecuted

- **WHEN** the hook processes a Bash post-tool event
- **THEN** the emitted TraceEvent has `event_type: "CommandExecuted"`
- **AND** `payload.type: "CommandExecuted"`
- **AND** `payload.command` contains the command string from the tool input
- **AND** `tool_name` is `"bash"`

#### Scenario: Grep tool maps to SearchRun

- **WHEN** the hook processes a Grep post-tool event
- **THEN** the emitted TraceEvent has `event_type: "SearchRun"`
- **AND** `payload.type: "SearchRun"`
- **AND** `payload.query` contains the search pattern from the tool input
- **AND** `tool_name` is `"grep"`

#### Scenario: Glob tool maps to SearchRun

- **WHEN** the hook processes a Glob post-tool event
- **THEN** the emitted TraceEvent has `event_type: "SearchRun"`
- **AND** `payload.type: "SearchRun"`
- **AND** `payload.query` contains the glob pattern from the tool input
- **AND** `tool_name` is `"glob"`

#### Scenario: Edit tool maps to EditMade

- **WHEN** the hook processes an Edit post-tool event
- **THEN** the emitted TraceEvent has `event_type: "EditMade"`
- **AND** `payload.type: "EditMade"`
- **AND** `payload.target` contains the file path from the tool input
- **AND** `tool_name` is `"edit"`

#### Scenario: Write tool maps to EditMade

- **WHEN** the hook processes a Write post-tool event
- **THEN** the emitted TraceEvent has `event_type: "EditMade"`
- **AND** `payload.type: "EditMade"`
- **AND** `payload.target` contains the file path from the tool input
- **AND** `tool_name` is `"write"`

#### Scenario: NotebookEdit tool maps to EditMade

- **WHEN** the hook processes a NotebookEdit post-tool event
- **THEN** the emitted TraceEvent has `event_type: "EditMade"`
- **AND** `payload.type: "EditMade"`
- **AND** `payload.target` contains the file path from the tool input
- **AND** `tool_name` is `"notebookedit"`

#### Scenario: WebSearch tool maps to SearchRun

- **WHEN** the hook processes a WebSearch post-tool event
- **THEN** the emitted TraceEvent has `event_type: "SearchRun"`
- **AND** `payload.type: "SearchRun"`
- **AND** `payload.query` contains the search term from the tool input
- **AND** `tool_name` is `"web_search"`

#### Scenario: WebFetch tool maps to DocRetrieved

- **WHEN** the hook processes a WebFetch post-tool event
- **THEN** the emitted TraceEvent has `event_type: "DocRetrieved"`
- **AND** `payload.type: "DocRetrieved"`
- **AND** `payload.doc_ref` contains the URL from the tool input
- **AND** `tool_name` is `"web_fetch"`

### Requirement: Emitted events conform to canonical TraceEvent schema

Every TraceEvent emitted by the hook SHALL conform to the canonical `TraceEvent` schema defined in `crates/scryrs-types/src/lib.rs`. Each event SHALL carry `schema_version` (the current `SCHEMA_VERSION`), `timestamp` (RFC 3339), `session_id`, `event_type`, `tool_name`, `payload`, and `outcome`.

#### Scenario: Event envelope fields are present

- **WHEN** the hook emits a TraceEvent
- **THEN** the JSON includes `schema_version` matching `"0.1.0"`
- **AND** `timestamp` is an RFC 3339 timestamp
- **AND** `session_id` is a non-empty string
- **AND** `event_type` is a valid TraceEventType variant
- **AND** `tool_name` is the original Claude Code tool name
- **AND** `payload` is a self-describing JSON object with a `type` tag
- **AND** `outcome` is present

#### Scenario: Payload is self-describing

- **WHEN** the hook emits a TraceEvent for any tool type
- **THEN** the serialized payload includes a `type` field matching the `event_type`
- **AND** consumers can identify the concrete payload family from JSON alone

### Requirement: Integration hooks both post-tool events and derives a real outcome

The Claude Code integration SHALL be registered on **both** `PostToolUse` and `PostToolUseFailure`, and SHALL NOT be registered on `PreToolUse`.

`PostToolUse` fires only after a tool call *succeeds*; failures arrive on the separate `PostToolUseFailure` event. Registering on `PostToolUse` alone would make every recorded outcome `Success`, reproducing the `PreToolUse` defect this requirement replaces. The two events are mutually exclusive per tool call, so registering both SHALL NOT double-count.

The outcome SHALL be derived from the payload's `hook_event_name`, not inferred from `tool_response` contents.

`scryrs init --agent claude-code` SHALL write both registrations into `.claude/settings.json` and SHALL remove any scryrs `PreToolUse` registration it previously wrote. Foreign `PreToolUse` entries belonging to other tools SHALL be preserved.

#### Scenario: Successful tool call yields a success outcome

- **WHEN** Claude Code fires `PostToolUse` for a supported tool
- **THEN** `scryrs hook claude-code` emits a TraceEvent with `Outcome::Success`

#### Scenario: Failed tool call yields a failure outcome

- **WHEN** Claude Code fires `PostToolUseFailure` for a supported tool
- **THEN** the emitted TraceEvent carries `Outcome::Failure`
- **AND** the outcome is derived from `hook_event_name`, not from `tool_response`

#### Scenario: A failed read maps to FailedLookup

- **WHEN** a `Read` tool call fails and `PostToolUseFailure` fires
- **THEN** the hook emits a `FailedLookup` TraceEvent with the attempted path as subject
- **AND** it does NOT emit a `FileOpened` event with a failure outcome
- **AND** this matches the Pi adapter's behavior for the same situation

#### Scenario: FileOpened never carries a failure outcome

- **WHEN** any Claude Code tool event is translated
- **THEN** no emitted `FileOpened` event carries `Outcome::Failure`

#### Scenario: init registers both post-tool events and removes PreToolUse

- **GIVEN** a `.claude/settings.json` containing a scryrs `PreToolUse` registration written by a prior install
- **WHEN** `scryrs init --agent claude-code` runs
- **THEN** the settings file contains the scryrs registration under both `PostToolUse` and `PostToolUseFailure`
- **AND** the scryrs `PreToolUse` registration is removed
- **AND** a `PreToolUse` key left holding nothing else is removed entirely

#### Scenario: Foreign PreToolUse entries survive the migration

- **GIVEN** a `PreToolUse` array containing both a foreign hook entry and a scryrs entry
- **WHEN** `scryrs init --agent claude-code` runs
- **THEN** the foreign entry remains
- **AND** the scryrs entry is removed

#### Scenario: No double-counting after migration

- **WHEN** a supported tool runs after migration
- **THEN** exactly one TraceEvent is persisted for that tool call

#### Scenario: init is idempotent across both events

- **WHEN** `scryrs init --agent claude-code` runs twice
- **THEN** each registered event holds exactly one scryrs registration

#### Scenario: doctor reports a stale PreToolUse registration

- **GIVEN** a `.claude/settings.json` still carrying a scryrs `PreToolUse` registration
- **WHEN** `scryrs doctor` runs
- **THEN** it reports the stale registration as a warn finding with an actionable message
- **AND** the exit code is not escalated to an error

#### Scenario: doctor reports a partial registration

- **GIVEN** the scryrs hook is registered on only one of the two post-tool events
- **WHEN** `scryrs doctor` runs
- **THEN** it reports a warn finding naming the missing event

### Requirement: Session IDs are per-process UUID v4 without lifecycle events

The reference hook SHALL generate a unique session identifier for each hook process invocation. If Claude Code provides a session-scoped stable identifier via the hook context, the hook SHALL prefer that; otherwise it SHALL generate a UUID v4. The hook SHALL NOT emit SessionStart or SessionEnd lifecycle events, as post-tool hooks have no session-open or session-close trigger.

#### Scenario: Session ID is stable per process

- **WHEN** the hook processes multiple post-tool events within a single Claude Code session
- **THEN** all emitted events carry the same `session_id` value
- **AND** the `session_id` is a UUID v4 string (preferred) or a stable session-scoped identifier

#### Scenario: No lifecycle events are emitted

- **WHEN** the hook runs during a Claude Code session
- **THEN** no event with `event_type: "SessionStart"` is emitted
- **AND** no event with `event_type: "SessionEnd"` is emitted
- **AND** only subject-bearing tool events are produced

### Requirement: Hook forwards events to scryrs record --stdin

The reference hook SHALL use `scryrs record --stdin` as the only ingestion mode, spawning `scryrs` as a child process and piping newline-delimited JSON TraceEvent data to its stdin. The hook SHALL NOT use file mode or any alternate ingestion path.

#### Scenario: Hook invokes scryrs record via stdin pipe

- **WHEN** the hook has constructed a TraceEvent
- **THEN** the hook spawns `scryrs record --stdin` as a subprocess
- **AND** the hook writes the JSON TraceEvent (single line, newline-terminated) to the subprocess stdin
- **AND** the hook closes stdin after writing

#### Scenario: Hook does not use alternate ingestion modes

- **WHEN** the hook forwards events to scryrs
- **THEN** it does not invoke `scryrs record --file <PATH>`
- **AND** it does not use any socket, HTTP, or IPC mechanism

### Requirement: Hook is transparent to the agent

The reference hook SHALL never alter the original Claude Code tool's stdout, stderr, or exit status. The hook SHALL return a valid JSON response to Claude Code indicating success regardless of scryrs behavior. The hook SHALL NOT proxy tool execution or sit in the tool execution path.

#### Scenario: Original tool output is preserved

- **GIVEN** the hook runs alongside a Claude Code tool invocation
- **WHEN** the tool completes (successfully or with error)
- **THEN** the tool's stdout is unmodified
- **AND** the tool's stderr is unmodified
- **AND** the tool's exit status is unmodified

#### Scenario: Hook returns success to Claude Code regardless of scryrs outcome

- **GIVEN** scryrs record rejects the event or is unavailable
- **WHEN** the hook completes
- **THEN** the hook returns a valid JSON response to Claude Code indicating success
- **AND** the original tool execution proceeds normally

### Requirement: Hook fails open when scryrs is unavailable

The reference hook SHALL fail open: when `scryrs` is not found on PATH, when `scryrs record` exits non-zero, or when the subprocess crashes, the hook SHALL return success to Claude Code and SHALL write a timestamped warning to `.scryrs/hooks/claude-code-warnings.log` (relative to the consumer's project root). The hook SHALL NOT write warnings to stderr (which Claude Code captures as tool stderr) and SHALL NOT block or alter tool execution.

#### Scenario: scryrs binary is missing

- **GIVEN** the `scryrs` binary is not on PATH
- **WHEN** the hook attempts to spawn `scryrs record --stdin`
- **THEN** the hook catches the spawn error
- **AND** the hook writes a timestamped warning to `.scryrs/hooks/claude-code-warnings.log`
- **AND** the hook returns success to Claude Code
- **AND** the original tool executes normally

#### Scenario: scryrs record exits non-zero

- **GIVEN** `scryrs record --stdin` exits with code 1 or 2
- **WHEN** the hook receives the subprocess exit
- **THEN** the hook writes a timestamped warning to `.scryrs/hooks/claude-code-warnings.log`
- **AND** the hook returns success to Claude Code
- **AND** no error is written to stderr

#### Scenario: Warning log is outside agent context

- **WHEN** the hook writes a fail-open warning
- **THEN** the warning is appended to a dedicated log file (`.scryrs/hooks/claude-code-warnings.log`)
- **AND** the warning includes an ISO-8601 timestamp and a human-readable reason
- **AND** the warning is NOT written to stdout or stderr

### Requirement: Multi-line payload values do not break JSONL

The reference hook SHALL ensure that payload values containing embedded newlines (notably Bash `CommandExecuted.payload.command`) are escaped or collapsed so that each TraceEvent occupies exactly one physical line in the JSONL stream piped to `scryrs record --stdin`.

#### Scenario: Multi-line command is collapsed

- **GIVEN** a Bash tool invocation with a multi-line command (e.g., a for-loop or heredoc)
- **WHEN** the hook constructs the TraceEvent
- **THEN** the `payload.command` string contains no literal newline characters
- **AND** the serialized JSON TraceEvent is a single physical line

### Requirement: Hook README documents consumer-side installation and limitations

The `hooks/claude-code/README.md` SHALL document consumer-side installation steps for Claude Code's hook system, the limitations (no session lifecycle events, per-process session IDs), the fail-open behavior and warning log location, the tool-to-event mapping table, and the prerequisites (`scryrs` on PATH). The README SHALL explicitly state that consumer `.claude/` configuration is not stored in this repository.

#### Scenario: Integrator can install the hook from documentation alone

- **WHEN** a Claude Code integrator reads `hooks/claude-code/README.md`
- **THEN** they can install and configure the hook in their Claude Code environment
- **AND** they understand the limitations of post-tool trace capture
- **AND** they know where fail-open warnings are written

#### Scenario: README states no consumer config in repo

- **WHEN** an integrator reads the README
- **THEN** it explicitly states that consumer-side `.claude/` configuration files are not stored in this repository
- **AND** the integrator understands they must create their own `.claude/` hook configuration

### Requirement: Hook contract and roadmap docs reflect hook existence

The project documentation SHALL be updated to reflect the existence of the Claude Code reference hook. `.devagent/docs/docs/trace-hook-contract.md` SHALL remove "forthcoming Phase 1 deliverable" language for the Claude Code hook and instead reference the existing implementation at `hooks/claude-code/`. `.devagent/docs/docs/roadmap.mdx` SHALL update the "Current Starting Point" section to remove the claim that reference hooks are absent.

#### Scenario: Hook contract no longer says Claude hook is forthcoming

- **WHEN** an integrator reads the Reference Hooks section of trace-hook-contract.md
- **THEN** the Claude Code hook is described as existing at `hooks/claude-code/`
- **AND** the text no longer says "forthcoming Phase 1 deliverable" or "does not exist in the repository yet"

#### Scenario: Roadmap no longer says reference hooks are absent

- **WHEN** a reader reviews the roadmap "Current Starting Point" section
- **THEN** it no longer states that reference hooks remain "forthcoming"
- **AND** it reflects that `hooks/claude-code/` exists

### Requirement: Automated verification covers forwarding and fail-open behavior

A verification script (`scripts/hook-test`) SHALL exercise the reference hook independently from the Rust toolchain. The script SHALL verify: (a) correct JSON shaping and tool-to-event mapping for all nine tools, (b) happy-path forwarding to `scryrs record --stdin`, and (c) fail-open behavior when `scryrs` is missing or exits non-zero, without altering simulated tool output or exit code.

#### Scenario: JSON shaping verification passes

- **WHEN** `scripts/hook-test` runs
- **THEN** it validates that the hook produces valid canonical TraceEvent JSON for each of the nine supported tool types
- **AND** each event carries correct `event_type`, `tool_name`, payload fields, and `outcome: Success`

#### Scenario: Happy-path forwarding verification passes

- **WHEN** `scripts/hook-test` runs with `scryrs` available on PATH
- **THEN** it verifies that hook events are accepted by `scryrs record --stdin`

#### Scenario: Fail-open verification passes

- **WHEN** `scripts/hook-test` runs with `scryrs` unavailable or simulating non-zero exit
- **THEN** it verifies that the hook returns success
- **AND** it verifies that the hook does not alter simulated tool output

### Requirement: Bash rewrite-tool commands are recorded exactly as observed

For Claude Code `Bash` post-tool events, the reference hook SHALL copy `tool_input.command` into `CommandExecuted.payload.command` exactly as observed when the scryrs hook runs. The hook SHALL NOT normalize, strip rewrite prefixes, split compound commands, or reconstruct original intent.

#### Scenario: RTK-prefixed Bash command is persisted as-is
- **WHEN** the Claude Code hook processes a Bash post-tool event whose `tool_input.command` is `rtk ls -la`
- **THEN** the emitted `CommandExecuted` event has `payload.command` equal to `rtk ls -la`
- **AND** the hook returns `{continue: true}` to Claude Code

#### Scenario: Compound rewritten Bash command remains a single observed command string
- **WHEN** the Claude Code hook processes a Bash post-tool event whose `tool_input.command` is `echo "=== BACKEND ===" && rtk ls backend/api/ && rtk ls backend/cmd/`
- **THEN** the emitted `CommandExecuted` event has `payload.command` equal to the full compound command string
- **AND** the hook does not split the command into multiple trace events

### Requirement: Companion README documents rewrite-tool ordering caveat

The `hooks/claude-code/README.md` SHALL document that `CommandExecuted.payload.command` reflects `tool_input.command` at the time the scryrs hook runs. The README SHALL state that co-installed rewrite hooks can change this observed value based on hook order and platform behavior, and it SHALL avoid guaranteeing preservation of the original agent-entered command.

#### Scenario: README explains hook-order dependency
- **WHEN** a Claude Code integrator reads the companion README
- **THEN** it states that scryrs records the command string visible to the scryrs hook after the tool ran
- **AND** it states that running scryrs before or after a rewrite hook can change the recorded command value
- **AND** it states that scryrs does not perform rewrites or preserve both original and rewritten commands under the current schema

### Requirement: The hook emits no decision and no output transformation

`PostToolUse` supports a top-level `decision: "block"` and an `updatedToolOutput` field that replaces the tool's result before Claude sees it. The hook SHALL emit neither.

The hook SHALL write nothing to stdout, SHALL NOT modify the agent-visible tool result, and SHALL always exit 0 — including on the drop path for a missing key input field.

Diagnostics SHALL be written to `.scryrs/hooks/claude-code-warnings.log` rather than unconditionally to stderr, because Claude Code can surface hook stderr and a trace hook must not inject its own output into the model's context.

#### Scenario: No decision or output transformation is emitted

- **WHEN** the hook command processes any post-tool event
- **THEN** stdout is empty
- **AND** no `decision` or `updatedToolOutput` field is produced
- **AND** the agent-visible tool result is unmodified

#### Scenario: Non-interference holds on the drop path

- **WHEN** the hook drops an event because a key input field was absent
- **THEN** stdout is empty and the exit code is 0
- **AND** the diagnostic is recorded in the warning log
