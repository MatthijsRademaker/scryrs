# workspace-live-bootstrap Specification

## Purpose
TBD - created by archiving change workspace-live-server-bootstrap. Update Purpose after archive.
## Requirements
### Requirement: Workspace live bootstrap is scaffolded under `.scryrs/`

Live-mode consumer bootstrap SHALL be workspace-local. When `scryrs init --agent <name>` succeeds in live mode, the installer SHALL scaffold managed runtime files under the target project's `.scryrs/` directory instead of requiring the operator to check out the scryrs source repository and run the repo-root Compose stack there. Committed live config (transport identity and the Docker network name) SHALL be the single source of truth in the project's `scryrs.json`; the scaffolded `.scryrs/.env` SHALL exist as an overrides-only file and SHALL NOT be the source of truth for managed bootstrap values.

#### Scenario: Live init creates managed workspace bootstrap files

- **WHEN** `scryrs init --agent pi` or `scryrs init --agent claude-code` succeeds in a consumer project in live mode
- **THEN** `.scryrs/compose.yml` and `.scryrs/.env` exist under that project
- **AND** `scryrs.json` carries the committed live identity and `remote.docker_network`
- **AND** the workspace-local scaffold plus committed manifest are sufficient input for later `scryrs up`
- **AND** the operator is not required to copy or invoke the scryrs repository's root `docker-compose.yml`

#### Scenario: Second harness install reuses committed bootstrap

- **GIVEN** a consumer project already has a successful live bootstrap with committed `scryrs.json` live config and a managed `.scryrs/compose.yml`
- **WHEN** `scryrs init --agent <other-supported-harness>` is run with equivalent live bootstrap values
- **THEN** the existing committed `scryrs.json` live config and managed `.scryrs/compose.yml` are preserved
- **AND** the overrides-only `.scryrs/.env` is not rewritten with managed values
- **AND** only the newly requested harness installation work is applied

### Requirement: Scaffolded compose joins an existing external agent network as `scryrs`

The managed `.scryrs/compose.yml` SHALL attach the live server container to a configured external Docker network and make the server reachable to peer agent containers there as `http://scryrs:8081`. The scaffold SHALL not require agent containers to join a scryrs-owned dedicated network.

#### Scenario: Peer containers resolve the live server via external network alias

- **GIVEN** the configured external Docker network exists and both the scaffolded scryrs service and an agent container are attached to it
- **WHEN** the agent resolves the configured live ingest URL
- **THEN** it can reach the live server at `http://scryrs:8081`
- **AND** the reachability contract depends on the shared external network attachment rather than a host-local loopback address

#### Scenario: Scaffold uses external network attachment instead of dedicated scryrs network

- **WHEN** live bootstrap scaffolds `.scryrs/compose.yml`
- **THEN** the compose file declares an external Docker network input
- **AND** the scryrs service joins that network with the `scryrs` endpoint contract
- **AND** the scaffold does not create or require a dedicated `scryrs-net` network for consumer deployments

### Requirement: `scryrs up` is a thin workspace-local compose launcher

The `scryrs up` command SHALL start the live server from the workspace-managed `.scryrs/compose.yml` only. It SHALL resolve the external Docker network name from the precedence chain `CLI flag > SCRYRS_DOCKER_NETWORK env > .scryrs/.env > scryrs.json remote.docker_network`, and SHALL inject the resolved value into the Compose process environment so that the compose file's `${SCRYRS_DOCKER_NETWORK}` substitution resolves. It SHALL not install hooks, infer or rewrite runtime identity, or mutate unrelated workspace state.

#### Scenario: `scryrs up` launches with the network resolved from the manifest

- **GIVEN** a consumer project contains a valid `.scryrs/compose.yml` and a `scryrs.json` declaring `remote.docker_network`, with no overriding `.scryrs/.env` or environment value
- **WHEN** `scryrs up` is invoked from that project
- **THEN** the command resolves the external network name from `scryrs.json` `remote.docker_network`
- **AND** it launches the compose stack with `SCRYRS_DOCKER_NETWORK` set to the resolved value
- **AND** it uses the workspace-managed bootstrap files rather than the scryrs repository root artifacts

#### Scenario: Override layers take precedence over the committed network

- **GIVEN** a project whose `scryrs.json` declares one `remote.docker_network` value
- **AND** `.scryrs/.env` or `SCRYRS_DOCKER_NETWORK` provides a different value
- **WHEN** `scryrs up` resolves the external network
- **THEN** the higher-precedence override value is used for the Compose launch

#### Scenario: `scryrs up` fails loudly when the network cannot be resolved

- **WHEN** `scryrs up` is invoked in a project where no external network value resolves from any layer, or the managed compose scaffold is missing
- **THEN** the command exits non-zero with deterministic remediation guidance
- **AND** it does not invoke Compose with an unresolved `${SCRYRS_DOCKER_NETWORK}`
- **AND** it does not attempt unrelated hook installation or live-config mutation

### Requirement: Scaffolded compose references the published server image

The managed `.scryrs/compose.yml` produced by `scryrs setup live --with-compose` SHALL reference the published GitHub Container Registry server image `ghcr.io/matthijsrademaker/scryrs-server:latest` rather than a local-only image name. The scaffold SHALL NOT require the consumer to build the server image from a scryrs source checkout for `scryrs up` to start the stack.

#### Scenario: Generated compose pulls the published image

- **WHEN** `scryrs setup live --with-compose` scaffolds `.scryrs/compose.yml` in a consumer project
- **THEN** the compose service `image` is `ghcr.io/matthijsrademaker/scryrs-server:latest`
- **AND** the compose file does not declare a `build:` context requiring a local source checkout

#### Scenario: `scryrs up` starts the stack from the published image without a source build

- **GIVEN** a consumer project with a scaffolded `.scryrs/compose.yml` and a resolvable external Docker network
- **AND** no local `scryrs-server` image has been built
- **WHEN** `scryrs up` is invoked
- **THEN** Docker Compose pulls `ghcr.io/matthijsrademaker/scryrs-server:latest`
- **AND** the live server starts without requiring a scryrs source checkout
