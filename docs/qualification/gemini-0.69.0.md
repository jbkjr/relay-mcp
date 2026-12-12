# Gemini CLI 0.69.0: source checked by the release watcher, live checks not run

Checked on 2026-11-22 by the maintainer's release watcher (not published) on the maintainer's release-watcher Mac (macOS 27.2.1), with relay at a private commit. **Checks 12-15 of [docs/gemini.md](../gemini.md) §8 did not run:** the CI machine had no desktop login session. This record covers only the source comparison.

## Source

It differs from `v0.68.0`'s (packages/core/src/policy/policy-engine.ts differs between v0.68.0 and v0.69.0; packages/cli/src/config/config.ts differs between v0.68.0 and v0.69.0).

## Accepted by hand

Accepted 2026-12-05 when merging the watcher's PR after reading both watched diffs:
- `packages/core/src/policy/policy-engine.ts`: adds `shouldDowngradeForCommandSubstitution`, which downgrades `ALLOW` to `ASK_USER` for shell commands containing command substitution when `approvalMode` is not `YOLO` unless the rule sets `allowCommandSubstitution: true`. Relay's `geminiPolicy()` (`src/backends/gemini.ts`) now sets `allowCommandSubstitution: true` on `run_shell_command` alongside `allowRedirection: true` (checked against `v0.64.0`–`v0.68.0`'s `toml-loader.ts`: `PolicyRuleSchema` is a non-strict `z.object`, so older versions ignore the unknown key). Discovered tools (`discovered_tool_*`) are unaffected.
- `packages/cli/src/config/config.ts`: adds an invalid-subcommand error for interactive queries, a nested-shell guard checking `GEMINI_CLI_IN_SHELL` / `GEMINI_CLI_NESTED_SESSION` (both start with `GEMINI_`, which relay's `SCRUB` in `src/backends/gemini.ts` already removes), `ALL_PROXY`/`all_proxy` fallback in proxy resolution (already set to relay's proxy URL by `src/confine/proxy.ts`), and `requestTimeoutMs`. Tool discovery, trust gating, and ACP session setup are unchanged.

Checks 12-15 did not run in CI (above) and were not run by hand on 0.69.0 (live checks were run on the latest release, 0.72.0, which carries these changes cumulatively).
