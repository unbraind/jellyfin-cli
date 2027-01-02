<!-- pm-cli:agent-guidance:start:v1 -->
## pm Workflow (Agent Quickstart)

- Cold start with the measured canonical orientation: `pm context --for orient`; before item mutation, also run `pm search "<keywords>" --limit 10`, `pm list --status open --limit 20`, and `pm list --status in_progress --limit 20`.
- Claim and start: `pm claim <id> --start`, or `pm claim --next --start` to take the next available item in one write.
- Link evidence while coding: `pm files <id> --add ...`, `pm docs <id> --add ...`, `pm test <id> --add command="npm test"`.
- Verify and close: `pm test <id> --run --progress`, then atomically record closure evidence with `pm close <id> "<reason>" --resolution "<what changed>" --expected "<expected outcome>" --actual "<observed outcome>" --validate-close warn`, then `pm release <id>`.
- Author identity is automatic for supported agent harnesses; use `--author` only for an explicit override.

<!-- pm-cli:agent-guidance:end -->
