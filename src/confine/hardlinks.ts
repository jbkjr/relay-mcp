import fs from "node:fs";
import path from "node:path";
import { within } from "./paths.js";

/**
 * The hard-link check. Seatbelt decides by path, so a regular file in a writable directory that also
 * has a name the turn may not write (outside every writable directory, or at a path the profile
 * hard-denies, such as the worktree's `.git` pointer or a denied directory) writes through to that
 * inode, whatever the profile says. `git worktree add` never makes such links, but a package
 * manager's store (pnpm) or a user can. Relay refuses a confined turn when it finds one.
 *
 * Every writable directory is walked with plain `fs`: directories from their dirents without a stat,
 * symlinks never followed, a stat only for regular files, and the hard-denied paths neither walked
 * nor counted. An inode passes when all its names were found in writable places.
 */

export interface HardLinkReport {
  /** Regular files with a name outside the writable places, up to the limit asked for. */
  linked: string[];
  /** Regular files looked at. */
  files: number;
  ms: number;
}

/**
 * `roots`: the turn's writable directories (resolved). `denied`: resolved paths the profile
 * hard-denies inside them (files or directories); names there count as outside.
 */
export function hardLinksOutside(roots: string[], opts: { denied?: string[]; limit?: number } = {}): HardLinkReport {
  const started = performance.now();
  const limit = opts.limit ?? 1;
  const all = [...new Set(roots)];
  const denied = (opts.denied ?? []).map((d) => ({ path: d, prefix: d === "/" ? "/" : `${d}/` }));
  const under = (p: string, d: { path: string; prefix: string }) => p === d.path || p.startsWith(d.prefix);
  // A root inside another is walked as part of it.
  const tops = all.filter((r) => !all.some((o) => o !== r && within(r, o)));
  const multi = new Map<string, { names: Set<string>; nlink: number }>();
  let files = 0;
  const relevantFor = (dir: string, list: readonly { path: string; prefix: string }[]) => {
    const dirPrefix = dir === "/" ? "/" : `${dir}/`;
    return list.filter((d) => d.path.startsWith(dirPrefix));
  };
  const stack: Array<{ dir: string; denied: readonly { path: string; prefix: string }[] }> = tops
    .filter((r) => !denied.some((d) => under(r, d)))
    .map((dir) => ({ dir, denied: relevantFor(dir, denied) }));
  while (stack.length) {
    const { dir, denied: activeDenied } = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      // A directory that vanished mid-walk is no link; anything else stops the check.
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw err;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (activeDenied.length && activeDenied.some((d) => under(p, d))) continue;
      if (e.isDirectory()) {
        stack.push({ dir: p, denied: activeDenied.length ? relevantFor(p, activeDenied) : activeDenied });
        continue;
      }
      if (!e.isFile()) continue;
      files++;
      const st = fs.lstatSync(p, { bigint: true });
      if (st.nlink <= 1n) continue;
      const key = `${st.dev}:${st.ino}`;
      const seen = multi.get(key) ?? { names: new Set<string>(), nlink: Number(st.nlink) };
      seen.names.add(p);
      multi.set(key, seen);
    }
  }
  const linked: string[] = [];
  for (const { names, nlink } of multi.values()) {
    if (names.size < nlink) linked.push([...names].sort()[0]);
    if (linked.length >= limit) break;
  }
  return { linked: linked.sort(), files, ms: Math.round(performance.now() - started) };
}
