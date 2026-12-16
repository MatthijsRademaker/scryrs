# Pi Configuration

Project-scoped agent configuration. `.claude/` symlinks its skills, prompts and extensions into this directory, so Claude Code and Pi share them. Rules live in `.agents/rules/`.

| Path | Purpose |
|---|---|
| `prompts/` | Command prompt templates |
| `skills/` | Agent skills (see `skills/CONVENTION.md` for curated skills) |
| `extensions/` | Pi extensions |
| `package.json` | Pi package manifest declaring extensions, skills, and prompts |
| `settings.json` | Pi configuration entrypoint |

## Notes

- `hooks/pi/index.ts` is the **only** canonical source for the Pi trace hook. The installed runtime copy at `extensions/scryrs/index.ts` is a non-canonical artifact created by `scryrs init --agent pi` for local dogfooding. Do not edit it directly.
- `scripts/check`, `scripts/test`, `scripts/security`, and `scripts/precommit-run` are the authoritative verification surface for this Rust repository.
