# Agent Verification Workflow

All Rust verification (build, test, lint) must run through the Docker-backed scripts in `scripts/`.

## Recommended workflow

After making code changes, run:

```bash
scripts/precommit-run
```

This runs `scripts/check` and then `scripts/test`. It is the authoritative verification path.

## Individual scripts

```bash
scripts/check        # cargo fmt, cargo check, cargo clippy
scripts/test         # cargo test --workspace --all-targets
scripts/security     # cargo-deny, cargo-audit (security advisories)
```

## Do not use

- `cargo build`, `cargo test`, `cargo clippy` directly on the host
