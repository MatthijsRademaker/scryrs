# Claude Code Setup

@AGENTS.md

This repository is configured for use with Claude Code. The project rules and custom prompts are documented in **[AGENTS.md](./AGENTS.md)** — read it before working on this codebase.

## Directory Structure

Claude Code integrates with the existing project structure via `.claude/`:

- `.claude/prompts` → symlink to `.pi/prompts/` (slash commands)
- `.claude/skills` → symlink to `.pi/skills/` (custom skills)
- `.claude/rules` → symlink to `.agents/rules/` (project-specific guardrails)
- `.claude/extensions` → symlink to `.pi/extensions/` (Claude Code extensions)
- `.claude/settings.json` — Claude Code settings, with the rodeo's guardrails hook (Pi has its own `.pi/settings.json`)

This allows Claude Code to automatically discover your slash commands, skills, and rules while maintaining the primary development workflow under `.pi/`.

## Key Project Rules

See [AGENTS.md](./AGENTS.md) for:
- Coding philosophy (think before coding, simplicity first, surgical changes)
- File organization and naming conventions
- Failure-fast principles and error handling
- Documentation structure (`.devagent/docs/` vs `src/dashboard/docs/`)
- Pi hook source ownership and runtime configuration rules

## Quick Start

1. Read [AGENTS.md](./AGENTS.md) for project culture and coding standards
2. Review `.agents/rules/` for project-specific guardrails
3. See `.devagent/docs/` for internal architecture and design decisions

## Documentation

| Path | Purpose |
|---|---|
| `.devagent/docs/` | Internal architecture, design decisions, testing patterns |
| `src/dashboard/docs/` | Public-facing user documentation |
| `.agents/rules/` | Project-specific guardrails and constraints |
