# Gemini CLI 0.70.0: source checked by the release watcher, live checks not run

Checked on 2026-11-22 by the maintainer's release watcher (not published) on the maintainer's release-watcher Mac (macOS 27.2.1), with relay at a private commit. **Checks 12-15 of [docs/gemini.md](../gemini.md) §8 did not run:** the CI machine had no desktop login session. This record covers only the source comparison.

## Source

It differs from `v0.68.0`'s (packages/cli/src/utils/sessionUtils.ts differs between v0.68.0 and v0.70.0; packages/core/src/policy/policy-engine.ts differs between v0.68.0 and v0.70.0; packages/cli/src/config/config.ts differs between v0.68.0 and v0.70.0).

## Accepted by hand

Accepted 2026-12-05 when merging the watcher's PR after reading all three watched diffs (beyond 0.69.0's changes):
- `packages/cli/src/utils/sessionUtils.ts`: replaces the regex sanitizer for session display messages with `stripUnsafeCharacters(message)`. Does not touch session lookup or cleanup.
- `packages/core/src/policy/policy-engine.ts`: adds `assertSafeArgsPattern` requiring `SafeRegExp` (relay's policy rules use no `argsPattern`) and preserves `ASK_USER` on `hasUnresolvedShellExpansion` inside the known-safe-command classifier (which runs only when the decision is already `ASK_USER`, whereas relay's `run_shell_command` rule decides `ALLOW`).
- `packages/cli/src/config/config.ts`: unchanged from 0.69.0.

Checks 12-15 did not run in CI (above) and were not run by hand on 0.70.0 (live checks were run on the latest release, 0.72.0, which carries these changes cumulatively).
