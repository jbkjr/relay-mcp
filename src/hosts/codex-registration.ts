// Read-only access to the user's Codex registration. An MCP connection needs
// its wait limit without loading the installer, plugin writers or target launcher.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isTable, readToml, relayServer } from "../core/toml.js";

export const codexConfigFile = () => path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "config.toml");
export const CODEX_DEFAULT_TOOL_TIMEOUT_S = 60;

export function readCodexRegistration() {
  const file = codexConfigFile();
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { file, state: "missing" } as const;
    return { file, state: "error", error: (err as Error).message } as const;
  }
  const parsed = readToml(text);
  if (!parsed.ok) return { file, state: "error", error: parsed.error } as const;
  return { file, state: "read", entry: relayServer(parsed.data) } as const;
}

/** Fall back to Codex's default on a missing, unreadable or invalid registration. */
export function registeredCodexToolTimeoutS(): number {
  const { entry } = readCodexRegistration();
  const timeout = isTable(entry) ? entry.tool_timeout_sec : undefined;
  return typeof timeout === "number" && Number.isFinite(timeout) && timeout > 0 ? timeout : CODEX_DEFAULT_TOOL_TIMEOUT_S;
}
