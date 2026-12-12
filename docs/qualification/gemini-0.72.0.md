# Gemini CLI 0.72.0: source checked and live checks 12-15 passed

Source checked on 2026-12-02 by the maintainer's release watcher (not published) on the maintainer's release-watcher Mac (macOS 27.2.1), with relay at a private commit (where CI live checks did not run for want of a login session). Source diffs read by hand and live checks 12-15 of [docs/gemini.md](../gemini.md) §8 run on 2026-12-05 on a Mac with a desktop login session (macOS 27.2.1, `launchctl managername`: `Aqua`), with relay at a private commit plus `0.72.0` in `VERIFIED.geminiToolDiscovery`, against `@google/gemini-cli@0.72.0` installed with `--ignore-scripts`.

## Source

It differs from `v0.68.0`'s (packages/cli/src/utils/sessionUtils.ts differs between v0.68.0 and v0.72.0; packages/core/src/policy/policy-engine.ts differs between v0.68.0 and v0.72.0; packages/cli/src/config/config.ts differs between v0.68.0 and v0.72.0).

Read by hand on 2026-12-05 when merging the watcher's PR (beyond 0.71.1's changes):
- `packages/cli/src/utils/sessionUtils.ts`: sorts sessions by `lastUpdated` (falling back to `startTime`, defensively defaulting NaN to 0) instead of `startTime`. Does not affect session lookup by id or cleanup (which relay turns off).
- `packages/core/src/policy/policy-engine.ts`: adds `extractWrappedShellCommands` and `MAX_POLICY_WRAPPER_DEPTH = 5` to recursively evaluate payloads wrapped inside `sh -c`, prefix utilities, etc. against the same policy rules (deny/ask-user only, never widening). Under relay's `relay-policy.toml` (`run_shell_command` allowed with `allowRedirection = true` and `allowCommandSubstitution = true`), inner payloads match the same rule; discovered tools (`discovered_tool_*`) are unaffected.
- `packages/cli/src/config/config.ts`: unchanged from 0.69.0–0.71.1. Tool discovery, trust gating, and ACP session setup are unchanged.

## Live checks (2026-12-05)

Run via the maintainer's release watcher (not published) (`liveCheck`, scratch home under `<scratch>/watch-pr79`, nested target `codex`, model `gemini-3.8-flash`): **passed** (`ok: true`, `why: []`).

- **Check 12 & 13 (`tools`, job `j_03ca0332`):** listed all 10 tools relay offered (`ask`, `brief`, `cancel`, `delegate`, `discuss`, `merge`, `result`, `resume`, `review`, `status`) by their `discovered_tool_` names; `discovered_tool_status` returned relay's run tree with no approval prompt and no helper stderr.
- **Check 14 (`nested`, job `j_bbb84feb`; `longcall`, job `j_29d45988`):** `discovered_tool_ask` reached Codex thread `t_b505814a` and returned `OK`; `discovered_tool_delegate` reached Codex job `j_f2e568b1` (`sleep 45`, `child_elapsed_s: 50`, `elapsed_s: 67`) and returned `DONE` without cut-off.
- **Check 15 (`describe`, job `j_6330bf0b`, and audit):** quoted command strings hold paths only; helper ran `dist/confine/gemini-tools-main.js` directly with `--no-warnings`; across 4 turns and 67 scanned files, `relayToolsGone: true`, `filesHoldingSecret: 0`, and `keyOccurrences: 0` across 68 counted files.
