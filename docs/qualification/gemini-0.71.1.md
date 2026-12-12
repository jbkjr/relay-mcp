# Gemini CLI 0.71.1: source checked by the release watcher, live checks not run

Checked on 2026-11-24 by the maintainer's release watcher (not published) on the maintainer's release-watcher Mac (macOS 27.2.1), with relay at a private commit. **Checks 12-15 of [docs/gemini.md](../gemini.md) §8 did not run:** the CI machine had no desktop login session. This record covers only the source comparison.

## Source

It differs from `v0.68.0`'s (packages/cli/src/utils/sessionUtils.ts differs between v0.68.0 and v0.71.1; packages/core/src/policy/policy-engine.ts differs between v0.68.0 and v0.71.1; packages/cli/src/config/config.ts differs between v0.68.0 and v0.71.1).

## Accepted by hand

Accepted 2026-12-05 when merging the watcher's PR: all ten watched files in 0.71.1 are identical to 0.71.0's (see `gemini-0.71.0.md`). Checks 12-15 did not run in CI (above) and were not run by hand on 0.71.1 (live checks were run on the latest release, 0.72.0, which carries these changes cumulatively).
