# Contributing to jellyfin-cli

Thanks for contributing.

## Development setup

Use Node.js 22.13 or newer and Bun 1.4.5 or newer.

On Linux and macOS, tests also require Python 3 available as `python3` for the
real-terminal credential-entry regression fixture (standard library only).
Windows skips this Unix PTY fixture; the other setup tests still run.

```bash
bun run install:bun
bun run dev --help
```

`package-lock.json` is the dependency lockfile for both install paths. `bun run install:bun`
uses Bun's npm lockfile migration in memory and checks the installed direct dependency
versions. `npm ci` is also supported. Both paths use Bun for runtime and build scripts.

Use npm to update dependencies and commit the resulting manifest and lockfile changes.

## Project principles

- Default output must remain agent-parseable (Toon format)
- Keep strict TypeScript safety
- Preserve consistent structured error output
- Avoid interactive prompts for core command workflows

## Required checks before opening a PR

```bash
bun run typecheck
bun run lint
bun test
bun run build
bun run smoke:dist
bun run check:file-length
bun run check:secrets
bun run check:secrets:history
bun run pack:dry-run
bun run smoke:npx
```

For release-related changes:

```bash
bun run version:sync
bun run check:version
bun run validate:release
```

## Pull request guidelines

- Keep changes focused and atomic
- Update docs for user-facing command or output changes
- Add/adjust tests for behavior changes
- Never commit credentials or private server details

## Commit messages

Use concise, imperative Conventional Commit subjects:

- Format: `<type>(<scope>): <subject>`
- Keep subject line <= 72 chars
- Use lowercase type/scope
- Recommended types: `feat`, `fix`, `docs`, `chore`, `ci`, `build`, `test`, `refactor`, `perf`, `revert`

Examples:

- `feat(schema): add openapi coverage suggestion output`
- `fix(config): enforce output format validation`
- `docs: update release readiness checklist`

PR titles are validated in CI to match this style.

## Security

If you find a vulnerability, do not open a public issue.
Report it via [SECURITY.md](SECURITY.md).
