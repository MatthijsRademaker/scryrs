# pi-reference-hook Specification

## Purpose
TBD - created by archiving change task-e6fdee54-7420-49cf-a72c-d3101433411a. Update Purpose after archive.
## Requirements
### Requirement: Hook is a transport-only Pi extension in hooks/pi/
The reference hook SHALL live under `hooks/pi/` as a TypeScript Pi extension file and companion documentation. The hook SHALL NOT include consumer-specific `.pi/extensions/` wiring committed to this repository.

#### Scenario: Hook source is discoverable
- **GIVEN** a Pi integrator wants to add scryrs trace capture
- **WHEN** they inspect the repository
- **THEN** they find `hooks/pi/index.ts` with a complete reference hook implementation
- **AND** they find `hooks/pi/README.md` with install instructions and tool-to-event mapping documentation

#### Scenario: No consumer config is committed
- **WHEN** the change is implemented
- **THEN** no `.pi/extensions/` files are modified or created that wire the hook into Pi auto-discovery
- **AND** no `scryrs.json` manifest is created at the repository root

### Requirement: Hook listens on tool_result post-execution only

The hook SHALL subscribe exclusively to the Pi `tool_result` event. The hook SHALL NOT subscribe to `tool_call` or any pre-execution event. The handler SHALL return `undefined` (no return value) so Pi passes the original tool result through unchanged.

#### Scenario: Hook intercepts tool_result, not tool_call
- **GIVEN** the Pi reference hook is installed
- **WHEN** an agent invokes a Pi tool
- **THEN** the hook's `tool_result` handler fires after the tool completes
- **AND** the hook never blocks, modifies, or replaces the tool call itself

#### Scenario: Hook does not modify tool results
- **WHEN** the hook handler runs and completes
- **THEN** the original tool `content`, `details`, `isError`, stdout, stderr, and exit status are preserved unmodified
- **AND** the agent observes exactly the same tool output as if the hook were not installed

### Requirement: Hook filters to the mapped Pi tools

The hook SHALL forward trace events only for the Pi core tools `read`, `bash`, `edit`, `write`, `grep`, and `find`, plus the `pi-lens` extension tool `ast_grep_search`. Calls to any other tool SHALL be silently ignored.

Pi's core tool set is the closed union `read | bash | edit | write | grep | find | ls`. `ls` SHALL NOT be mapped: its `path` input is optional and a directory listing is not a subject in any canonical event family.

`lsp_navigation` SHALL NOT be mapped. It is a `pi-lens` extension tool and an operation dispatcher with no single key input field, so there is no honest subject to record for it.

#### Scenario: Mapped tool is forwarded

- **WHEN** an agent calls `read`, `bash`, `edit`, `write`, `grep`, `find`, or `ast_grep_search`
- **THEN** the hook constructs a TraceEvent and forwards it to `scryrs record`

#### Scenario: ls is ignored

- **WHEN** an agent calls `ls`
- **THEN** no trace event is emitted and the hook exits 0

#### Scenario: lsp_navigation is ignored

- **WHEN** an agent calls `lsp_navigation` with any `operation`
- **THEN** no trace event is emitted and the hook exits 0

#### Scenario: Unmapped tool is ignored

- **WHEN** an agent calls a tool outside the mapped set
- **THEN** the hook returns without constructing a TraceEvent or invoking scryrs

### Requirement: Tool events map to canonical TraceEvent families

The hook SHALL map each mapped Pi tool to the correct `TraceEventType` and payload shape as defined in `scryrs-types`. Key input field names SHALL be those observed in real Pi payloads and SHALL be frozen by a golden fixture per tool. A missing key input field SHALL drop the event with a diagnostic per the `trace-hook-contract` extraction requirement; it SHALL NOT default to `"unknown"`.

A `read` failure (`event.isError` is true) means the agent addressed a path that does not exist and SHALL map to `FailedLookup`.

| Pi tool | Origin | TraceEvent type | Payload type | Key field |
|---|---|---|---|---|
| `read` (success) | core | `FileOpened` | `FileOpenedPayload` | `path` ← `input.path` |
| `read` (failure) | core | `FailedLookup` | `FailedLookupPayload` | `subject` ← `input.path` |
| `bash` | core | `CommandExecuted` | `CommandExecutedPayload` | `command` ← `input.command` |
| `edit` | core | `EditMade` | `EditMadePayload` | `target` ← `input.path` |
| `write` | core | `EditMade` | `EditMadePayload` | `target` ← `input.path` |
| `grep` | core | `SearchRun` | `SearchRunPayload` | `query` ← `input.pattern` |
| `find` | core | `SearchRun` | `SearchRunPayload` | `query` ← `input.pattern` |
| `ast_grep_search` | `pi-lens` | `SearchRun` | `SearchRunPayload` | `query` ← `input.pattern` |

#### Scenario: Successful read maps to FileOpened with a normalized subject

- **WHEN** an agent calls `read` and it succeeds
- **THEN** the hook emits a `FileOpened` TraceEvent with `payload.path` in canonical repository-relative form
- **AND** `tool_name` is `"read"` and the outcome is `Success`

#### Scenario: Failed read maps to FailedLookup

- **WHEN** an agent calls `read` for a path that does not exist and `event.isError` is true
- **THEN** the hook emits a `FailedLookup` TraceEvent with `payload.subject` set to the attempted path
- **AND** it does NOT emit a `FileOpened` event with a failure outcome

#### Scenario: FileOpened never carries a failure outcome

- **WHEN** any Pi tool event is translated
- **THEN** no emitted `FileOpened` event carries `Outcome::Failure`

#### Scenario: A file's successful and failed reads share one grouping key

- **GIVEN** a successful `read` of a file addressed absolutely
- **AND** a failed `read` of the same file addressed relatively
- **WHEN** both are translated
- **THEN** both carry the same `subject` and the same `subject_kind`
- **AND** hotspot scoring groups them into a single entry whose `counts.eventType` includes both `FileOpened` and `FailedLookup`

#### Scenario: grep and find produce SearchRun from pattern

- **WHEN** an agent calls `grep` or `find` with a search pattern
- **THEN** the hook emits a `SearchRun` TraceEvent whose `payload.query` is the value of `input.pattern`
- **AND** `tool_name` is `"grep"` or `"find"` respectively

#### Scenario: ast_grep_search reads pattern, not query

- **WHEN** an agent calls `ast_grep_search`
- **THEN** the hook emits a `SearchRun` TraceEvent whose `payload.query` is the value of `input.pattern`
- **AND** a payload carrying only a `query` key is treated as a missing key field

#### Scenario: No SearchRun subject is ever a placeholder

- **WHEN** any mapped search tool is translated
- **THEN** `payload.query` is the actual pattern the agent supplied and is never `"unknown"`

#### Scenario: Missing key field drops the event instead of recording a placeholder

- **WHEN** a mapped Pi tool event arrives whose key input field is absent
- **THEN** no event is persisted and the contract violation is recorded in the warning log
- **AND** the hook exits 0 without modifying the agent-visible tool result

#### Scenario: A Pi-side field rename fails a test

- **GIVEN** a golden fixture captured from a real Pi payload for each mapped tool
- **WHEN** a mapped tool's key input field name changes
- **THEN** the fixture test fails rather than the adapter degrading to a dropped or placeholder subject

#### Scenario: edit and write map to EditMade with normalized targets

- **WHEN** an agent calls `edit` or `write`
- **THEN** the hook emits an `EditMade` TraceEvent with `payload.target` in canonical repository-relative form

#### Scenario: bash maps to CommandExecuted and is not path-normalized

- **WHEN** an agent calls `bash` and Bash capture is enabled
- **THEN** the hook emits a `CommandExecuted` TraceEvent with `payload.command` set to the command string verbatim
- **AND** the command string is not path-normalized

### Requirement: Every TraceEvent carries the canonical envelope fields

Every event serialized by the hook SHALL include all required envelope fields: `schema_version` (`"0.1.0"` matching `scryrs_types::SCHEMA_VERSION`), `timestamp` (ISO 8601 / RFC 3339 string from `new Date().toISOString()`), `session_id` (the hook's generated session-scoped UUID), `event_type` (matching the mapped `TraceEventType`), `tool_name` (the Pi tool name string), `payload` (self-describing JSON object with `type` tag matching the payload family), and `outcome` (Success or Failure with optional reason).

#### Scenario: Event envelope is complete
- **WHEN** the hook constructs a TraceEvent for a supported tool
- **THEN** the serialized JSON includes all seven required fields
- **AND** `schema_version` equals `"0.1.0"`
- **AND** `timestamp` is a valid ISO 8601 string
- **AND** `session_id` is the hook's UUID, identical across all events in the session
- **AND** `payload` includes the `type` tag for self-describing dispatch

### Requirement: Hook delegates to scryrs record --stdin via pi.exec

The hook SHALL invoke `scryrs record --stdin` as a subprocess using Pi's `pi.exec()` API, passing the newline-delimited TraceEvent JSON as the `input` option. The hook SHALL apply a 5-second timeout. The hook SHALL NOT invoke `scryrs record --file` or any other command.

#### Scenario: Hook pipes JSONL via stdin
- **WHEN** the hook has constructed a TraceEvent
- **THEN** it calls `pi.exec('scryrs', ['record', '--stdin'], { input: jsonlString, timeout: 5000 })`
- **AND** the JSONL string is a single line of valid TraceEvent JSON terminated with a newline

#### Scenario: Hook does not use alternate ingestion modes
- **WHEN** the hook invokes scryrs
- **THEN** it uses only `record --stdin`
- **AND** it never uses `--file`, `hotspots`, or any other scryrs subcommand

### Requirement: scryrs is never registered as a Pi tool

The hook SHALL NOT call `pi.registerTool()`, `pi.registerCommand()`, `pi.setActiveTools()`, or any API that registers scryrs as a callable business tool or surface.

#### Scenario: Scryrs not in tool registry
- **WHEN** the Pi reference hook is loaded
- **THEN** no tool named `scryrs` appears in `pi.getAllTools()`
- **AND** the LLM can never call scryrs as a tool

### Requirement: Hook fails open on scryrs errors

The hook SHALL wrap the entire subprocess invocation in try-catch. If `pi.exec` throws (missing binary, non-zero exit, subprocess timeout, or any other error), the hook SHALL log the failure via `console.error` and SHALL NOT throw, block, or modify the tool result. The `tool_result` handler SHALL return `undefined` unconditionally.

#### Scenario: scryrs binary missing
- **GIVEN** scryrs is not installed or not on PATH
- **WHEN** the hook attempts to invoke `scryrs record --stdin`
- **THEN** the error is caught and logged via `console.error`
- **AND** the handler returns `undefined`
- **AND** the original tool result is delivered to the agent unchanged

#### Scenario: scryrs record exits non-zero
- **GIVEN** scryrs is available but rejects the event line
- **WHEN** the hook invokes `scryrs record --stdin`
- **THEN** the non-zero exit is caught
- **AND** the hook logs the tracing failure
- **AND** the agent-visible tool result is unchanged

#### Scenario: scryrs subprocess times out
- **GIVEN** scryrs hangs or exceeds the 5-second timeout
- **WHEN** the hook invokes `scryrs record --stdin`
- **THEN** Pi kills the subprocess and `pi.exec` throws
- **AND** the error is caught, logged, and the agent turn proceeds normally

### Requirement: Session demarcation — SessionStart emitted with unique session_id

The hook SHALL generate a unique session-scoped identifier on extension load and emit a `SessionStart` TraceEvent when the Pi `session_start` event fires. `SessionEnd` is explicitly deferred to a follow-up task.

#### Scenario: Session_id is resolved from Pi's SessionManager
- **WHEN** Pi fires the `session_start` event
- **THEN** the hook resolves `session_id` from `ctx.sessionManager.getSessionId()`
- **AND** falls back to `crypto.randomUUID()` if `sessionManager` is unavailable

#### Scenario: SessionStart is emitted on session_start
- **WHEN** Pi fires the `session_start` event
- **THEN** the hook resolves `session_id` from Pi's `SessionManager`
- **AND** emits a `SessionStart` TraceEvent with that `session_id`
- **AND** the event omits `tool_name` (lifecycle event)

#### Scenario: SessionEnd is not emitted
- **WHEN** Pi fires `session_shutdown`
- **THEN** the hook does not emit a `SessionEnd` event
- **AND** this is documented as a deferred concern in the README

### Requirement: Companion README documents install steps and mapping decisions

The `hooks/pi/README.md` SHALL document: consumer installation steps (copy to `~/.pi/agent/extensions/` or `.pi/extensions/`), the full tool-to-TraceEvent mapping table, the `write` → `EditMade` mapping rationale, the input field name of each mapped search tool, the fail-open guarantee, the deferred `SessionEnd` status, and that scryrs must be on PATH.

#### Scenario: Consumer can install from README
- **WHEN** a Pi user reads `hooks/pi/README.md`
- **THEN** they know where to copy the hook source
- **AND** they know what each Pi tool maps to in the trace output
- **AND** they know to verify the search tools' input fields against their Pi version

#### Scenario: Undocumented assumptions are surfaced
- **WHEN** a consumer reads the README
- **THEN** the input field name of the search tools (`pattern`) is explicitly listed
- **AND** the README notes that these assumptions must be verified against the consumer's Pi tool definitions
- **AND** the `write` → `EditMade` decision is explained with a reference to the schema's lack of a `WriteMade` variant

### Requirement: Bash rewrite-tool commands are recorded exactly as observed on tool_result

For Pi `bash` tool results, the reference hook SHALL copy `event.input.command` into `CommandExecuted.payload.command` exactly as observed at the `tool_result` boundary. The hook SHALL NOT normalize, strip rewrite prefixes, split compound commands, or reconstruct original intent.

#### Scenario: RTK-prefixed Bash command is persisted as-is
- **WHEN** the Pi hook processes a `tool_result` event for `bash` whose `event.input.command` is `rtk ls -la`
- **THEN** the emitted `CommandExecuted` event has `payload.command` equal to `rtk ls -la`
- **AND** the handler returns `undefined`

#### Scenario: Compound rewritten Bash command remains a single observed command string
- **WHEN** the Pi hook processes a `tool_result` event for `bash` whose `event.input.command` is `echo "=== BACKEND ===" && rtk ls backend/api/ && rtk ls backend/cmd/`
- **THEN** the emitted `CommandExecuted` event has `payload.command` equal to the full compound command string
- **AND** the hook does not split the command into multiple trace events

### Requirement: Companion README documents rewrite-tool compatibility limits

The `hooks/pi/README.md` SHALL document that Bash command capture occurs from `tool_result` and that `CommandExecuted.payload.command` reflects the command string observed there. The README SHALL state that scryrs does not perform rewrites itself and SHALL present upstream rewrite propagation behavior as a verified fact only if it has been empirically confirmed.

#### Scenario: README explains observed-command semantics
- **WHEN** a Pi integrator reads the companion README
- **THEN** it states that scryrs records the `event.input.command` value seen on `tool_result`
- **AND** it states that rewrite prefixes such as `rtk` are persisted as-is
- **AND** it does not claim that the current schema preserves original agent intent
