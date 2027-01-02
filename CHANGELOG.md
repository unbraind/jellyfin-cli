# Changelog

## 2027.1.2 - 2027-01-02

### Fixed

- Let the tracker work in a fresh clone ([jf-tracker-settings](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-tracker-settings.toon))

### Security

- Use a patched minimatch in the linter ([jf-minimatch-11-0-25](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-minimatch-11-0-25.toon))

## 2026.12.19 - 2026-12-19

### Fixed

- Exit cleanly when the terminal hangs up during a prompt ([jf-kt4m](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-kt4m.toon))

## 2026.12.18 - 2026-12-18

### Added

- feat: support Jellyfin 12.0+'s auth method ([jf-github-2d14d5ab5566-70](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-70.toon))

### Fixed

- Dependabot npm updates leave bun.lock stale, so frozen Bun installs fail ([jf-github-2d14d5ab5566-117](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-117.toon))
- Handle Ctrl+C and EOF in the post-command GitHub star prompt ([jf-github-2d14d5ab5566-104](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-104.toon))
- Reuse password sessions across OpenAPI discovery and command execution ([jf-github-2d14d5ab5566-101](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-101.toon))
- Handle cancellation consistently in non-secret setup prompts ([jf-github-2d14d5ab5566-73](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-73.toon))
- Avoid duplicate authentication requests during password setup ([jf-github-2d14d5ab5566-72](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-72.toon))
- Request-contract tests intermittently record no requests under Bun ([jf-github-2d14d5ab5566-96](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-96.toon))
- Audit authentication and user discovery in other URL builders ([pm-github-2d14d5ab5566-90](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/pm-github-2d14d5ab5566-90.toon))
- Audit merge plugin scope, HLS URLs, and server configuration contracts ([jf-qrq1](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-qrq1.toon))
- fix: review legacy Jellyfin routes and payload fields ([jf-github-2d14d5ab5566-84](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-84.toon))
- fix: align remaining command help and required request bodies ([jf-github-2d14d5ab5566-80](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-80.toon))
- bug: items apply-match sends no request body ([jf-github-2d14d5ab5566-79](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-github-2d14d5ab5566-79.toon))

### Security

- Raise six transitive dependencies to their patched versions ([jf-7r4x](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-7r4x.toon))

### Other

- Resolve the remaining Dependabot major proposals ([jf-b0yg](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-b0yg.toon))
- Consolidate the open Dependabot upgrades ([jf-y7u2](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-y7u2.toon))

## 2026.10.4 - 2026-10-04

### Fixed

- Keep interactive setup credentials out of terminal output ([jf-secret-tty](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-secret-tty.toon))

### Other

- Make read-only tool-to-OpenAPI contracts exact ([jf-8uuo](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-8uuo.toon))

## 2026.8.8 - 2026-08-08

### Other

- Expose Jellyfin 12 preview collection and query controls ([jf-707w](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-707w.toon))
- Attribute CLI integration coverage in-process ([jf-5u9v](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-5u9v.toon))
- Discover current Jellyfin contracts and correct agent API scope ([jf-einj](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-einj.toon))

## 2026.8.6 - 2026-08-06

### Other

- Enforce structured output formats across dedicated Jellyfin commands ([jf-36oy](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-36oy.toon))
- Classify non-OpenAPI Jellyfin CLI surfaces in coverage research ([jf-935b](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-935b.toon))

## 2026.8.1 - 2026-08-01

### Added

- Add typed OpenAPI invocation contracts for agents ([jf-snok](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-snok.toon))

## 2026.7.28 - 2026-07-28

### Added

- Add bounded real-time Jellyfin event streaming ([jf-7sjs](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-7sjs.toon))

## 2026.7.26 - 2026-07-26

### Added

- Add bounded read-only Jellyfin API batches ([jf-lyq6](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-lyq6.toon))

## 2026.7.25 - 2026-07-25

### Added

- Add version-aware Jellyfin API compatibility manifests ([jf-axko](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-axko.toon))

### Other

- Ship OpenAPI-validated Jellyfin API execution ([jf-0ea5](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/plans/jf-0ea5.toon))

## 2026.7.24 - 2026-07-24

### Fixed

- Replace YAML-like output with official TOON serialization ([jf-644n](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-644n.toon))

## 2026.7.22 - 2026-07-22

### Fixed

- Honor output formats and survive Playback Reporting user-list failures ([jf-59hr](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-59hr.toon))

### Security

- Fix live username/password authentication contract ([jf-cqqy](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-cqqy.toon))
- Fallback to the exact official Jellyfin OpenAPI document ([jf-rjox](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-rjox.toon))

### Other

- Make four-metric coverage portable across Bun and Node ([jf-8oz6](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-8oz6.toon))
- Verify and document the complete read-only jf-cli interface ([jf-sylm](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-sylm.toon))

## 2026.7.21-3 - 2026-07-21

### Fixed

- Publish same-day calendar patches with an explicit npm dist-tag ([jf-wmc1](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-wmc1.toon))

## 2026.7.21-2 - 2026-07-21

### Fixed

- Isolate public package verification from release checkout and authentication ([jf-jsqh](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-jsqh.toon))

## 2026.7.21 - 2026-07-21

### Added

- Automate change-aware daily releases with npm and Bun verification ([jf-tike](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-tike.toon))
- Explicit active-playback indicators and richer current-item/play-state details for session output. ([jf-9for](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-9for.toon))
- Repository-local `pm` project governance with detailed goals, epics, issues, tasks, evidence, and append-only history. ([jf-vuu5](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-vuu5.toon))

### Changed

- Removed the unused `ora` runtime dependency. ([jf-n9ac](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-n9ac.toon))
- Runtime and development dependencies, ESLint flat configuration, and GitHub Actions were upgraded to maintained releases. ([jf-3tgy](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-3tgy.toon))
- Runtime support now starts at Node.js 22.13; CI and release workflows use Node 22.13 and Bun 1.3.11. ([jf-q16p](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-q16p.toon))
- `sessions list` and `sessions get` now honor all documented global and command-local output formats. ([jf-s956](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-s956.toon))
- Modernize GitHub Actions and compatible direct dependency majors ([jf-ff4n](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-ff4n.toon))

### Fixed

- Make release changelog validation target-version aware ([jf-ss2e](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-ss2e.toon))
- Existing dead assignments surfaced by the updated lint toolchain. ([jf-1m42](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-1m42.toon))
- Stale release documentation that still described the project as unreleased. ([jf-43cu](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-43cu.toon))
- Fix sessions list output format and active playback fields ([jf-ddd7](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-ddd7.toon))
- Correct stale post-release documentation and runtime prerequisites ([jf-fdh1](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-fdh1.toon))
- Align Toon documentation with the emitted type and data envelope ([jf-w5ow](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-w5ow.toon))

### Security

- Updated the npm resolution graph to patched versions with zero `npm audit` findings. ([jf-gkit](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-gkit.toon))
- Security, dependency, correctness, and governance remediation ([jf-zifk](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/epics/jf-zifk.toon))
- Audit repository for additional security, correctness, quality, and release issues ([jf-kpor](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-kpor.toon))
- Remediate npm dependency vulnerabilities and stale direct dependencies ([jf-ews0](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/tasks/jf-ews0.toon))
- Prevented manual release inputs from being interpolated directly into privileged workflow shell scripts. ([jf-n0m4](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-n0m4.toon))

## 2026.3.6 - 2026-03-06

### Added

- Command-level hook coverage tests for CLI post-action behavior. ([jf-fgfd](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-fgfd.toon))

### Changed

- Refactored CLI bootstrap wiring into a reusable program builder for improved maintainability and testability. ([jf-ztoa](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-ztoa.toon))

## 2026.3.4 - 2026-03-04

### Added

- Local and CI verification for both `npx` and `bunx` execution. ([jf-7jxa](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-7jxa.toon))
- End-to-end release workflows for GitHub and npm publishing. ([jf-mqvk](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-mqvk.toon))
- First public release of `jellyfin-cli`. ([jf-vpw0](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/milestones/jf-vpw0.toon))

### Changed

- Release documentation and contributor guidance hardened for production use. ([jf-jnxj](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-jnxj.toon))
- Project versioning policy standardized to `YYYY.M.D` / `YYYY.M.D-N` (UTC day, SemVer-compatible). ([jf-qfdt](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/chores/jf-qfdt.toon))

### Security

- Tracked-file and full git-history secret scanning integrated into release gates. ([jf-gqxo](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/issues/jf-gqxo.toon))
- Commit-quality and security scanning workflows. ([jf-wemh](https://github.com/unbraind/jellyfin-cli/blob/main/.agents/pm/features/jf-wemh.toon))
