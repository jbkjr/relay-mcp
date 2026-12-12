import path from "node:path";
import { neverIdentityProblem, neverProfileInputs, type NeverPolicy } from "../core/never-policy.js";
import { within } from "./paths.js";

export interface NeverSeatbeltOwn {
  worktree: string;
  /** Whether the turn may write inside `worktree`. Defaults to false (read-only) when omitted. */
  worktreeWritable?: boolean;
  tmpDir: string;
  /** Relay-owned persistent harness state under harnessHome(): root is read-only; writable subdirs may also be written. */
  persistentRoot?: string;
  persistentWritable?: readonly string[];
  /** The turn's own bridge Unix socket under relaySocketsDir() (inside privateStateRoot()): lookup (file-test-existence) only. */
  bridgeSocket?: string;
  /** The turn's own bridge secret file beside bridgeSocket: read/metadata/existence only, never written. */
  bridgeSecret?: string;
  execPort?: number;
  bindPorts?: number[];
  mediatedPort?: number;
}

const strictlyWithin = (child: string, parent: string) => child !== parent && within(child, parent);

const dedupSubpaths = (list: readonly (string | undefined)[]): string[] => {
  const unique = [...new Set(list.filter((x): x is string => Boolean(x)))];
  return unique.filter((x, i) => !unique.some((y, j) => j !== i && within(x, y)));
};

const ancestorsWithin = (subpaths: readonly string[], root: string): string[] => {
  const out = new Set<string>();
  for (const s of subpaths) {
    for (let dir = path.dirname(s); dir !== path.dirname(dir) && within(dir, root); dir = path.dirname(dir)) {
      if (!subpaths.some(p => within(dir, p))) out.add(dir);
      if (dir === root) break;
    }
  }
  return [...out];
};

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Final operation-specific floor, shared by every overlay profile. No path/port interpolation. */
export function neverSeatbeltRules(policy: NeverPolicy, param: (name: string, value: string) => string, diag: string,
  own: NeverSeatbeltOwn): string[] {
  const problem = neverIdentityProblem(policy); if (problem) throw new Error(problem);
  const p = neverProfileInputs(policy), rules: string[] = [];
  const writes = "file-write* file-write-data file-write-create file-write-unlink file-write-mode file-link";
  const reads = "file-read* file-read-data file-read-metadata file-test-existence";
  const denyPaths = (list: string[], ops: string, prefix: string) => list.forEach((root, i) => {
    rules.push(`(deny ${ops} (subpath ${param(`${prefix}_${i}`, root)}) ${diag})`);
  });
  denyPaths(p.denyAll, `${reads} ${writes}`, "NEVER_ALL");
  denyPaths(p.denyWrite, writes, "NEVER_WRITE");
  const allReadSubpaths = dedupSubpaths([own.worktree, own.tmpDir, own.persistentRoot, ...(own.persistentWritable ?? [])]);
  const allWriteSubpaths = dedupSubpaths([own.worktreeWritable === true ? own.worktree : undefined, own.tmpDir, ...(own.persistentWritable ?? [])]);
  p.authorityRoots.forEach((root, i) => {
    const rootExpr = param(`NEVER_AUTHORITY_${i}`, root);
    const readSubpaths = allReadSubpaths.filter(x => strictlyWithin(x, root));
    const writeSubpaths = allWriteSubpaths.filter(x => strictlyWithin(x, root));
    // Ancestors of owned subpaths (from root down to each subpath's parent) need metadata and
    // existence lookup so realpath(3)/fs.realpathSync work on worktree, tmpDir and persistentRoot,
    // while keeping directory listing (file-read-data), xattrs, writes and all siblings denied.
    // Bridge socket/secret live under relaySocketsDir() and intentionally get no ancestor exemptions.
    const ancestorLiterals = ancestorsWithin(readSubpaths, root);
    const literalInRoot = (list: readonly (string | undefined)[]) => [...new Set(
      list.filter((x): x is string => typeof x === "string" && x.length > 0 && strictlyWithin(x, root) && !readSubpaths.some(s => within(x, s))),
    )];
    const readLiterals = literalInRoot([own.bridgeSecret]);
    const existsLiterals = literalInRoot([own.bridgeSecret, own.bridgeSocket]);
    const metadataLiterals = [...new Set([...readLiterals, ...ancestorLiterals])];
    const allExistsLiterals = [...new Set([...existsLiterals, ...ancestorLiterals])];
    const ownParams = new Map<string, string>();
    const ownExpr = (target: string) => {
      let expr = ownParams.get(target);
      if (!expr) {
        expr = param(`NEVER_AUTHORITY_${i}_OWN_${ownParams.size}`, target);
        ownParams.set(target, expr);
      }
      return expr;
    };
    const filter = (subpaths: readonly string[], literals: readonly string[]) => {
      const clauses = [
        ...subpaths.map(x => `(require-not (subpath ${ownExpr(x)}))`),
        ...literals.map(x => `(require-not (literal ${ownExpr(x)}))`),
      ];
      return clauses.length ? `(require-all (subpath ${rootExpr}) ${clauses.join(" ")})` : `(subpath ${rootExpr})`;
    };
    if (!readSubpaths.length && !writeSubpaths.length && !readLiterals.length && !existsLiterals.length) {
      rules.push(`(deny ${reads} ${writes} (subpath ${rootExpr}) ${diag})`);
    } else {
      if (ancestorLiterals.length) {
        // Split data/xattr denies from metadata/wildcard denies so ancestor literals can pass
        // lstat/realpath without opening readdir or xattrs on authority-root ancestors.
        rules.push(`(deny file-read-data file-read-xattr ${filter(readSubpaths, readLiterals)} ${diag})`);
        if (sameList(metadataLiterals, allExistsLiterals)) {
          rules.push(`(deny file-read* file-read-metadata file-test-existence ${filter(readSubpaths, metadataLiterals)} ${diag})`);
        } else {
          rules.push(`(deny file-read* file-read-metadata ${filter(readSubpaths, metadataLiterals)} ${diag})`);
          rules.push(`(deny file-test-existence ${filter(readSubpaths, allExistsLiterals)} ${diag})`);
        }
      } else if (sameList(readLiterals, existsLiterals)) {
        rules.push(`(deny ${reads} ${filter(readSubpaths, readLiterals)} ${diag})`);
      } else {
        rules.push(`(deny file-read* file-read-data file-read-metadata ${filter(readSubpaths, readLiterals)} ${diag})`);
        rules.push(`(deny file-test-existence ${filter(readSubpaths, existsLiterals)} ${diag})`);
      }
      rules.push(`(deny ${writes} ${filter(writeSubpaths, [])} ${diag})`);
    }
  });
  if (p.denyKeychain) {
    rules.push(`(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd") (global-name "com.apple.securityd.xpc") (global-name "com.apple.security.agent") (global-name "com.apple.security.keychainsyncingoveridsproxy") (global-name "com.apple.trustd") (global-name "com.apple.trustd.agent") (global-name "com.apple.ocspd") ${diag})`);
    rules.push(`(deny ipc-posix-shm-read* (ipc-posix-name "com.apple.AppleDatabaseChanged") ${diag})`);
  }
  p.ports.forEach((r, i) => {
    const port = param(`NEVER_PORT_${i}`, String(r.port));
    for (const transport of r.transport === "both" ? ["tcp", "udp"] : [r.transport]) {
      const host = r.destinations === "any" ? "*" : "localhost";
      rules.push(`(deny network-outbound (require-all (remote ${transport} (string-append "${host}:" ${port}))) ${diag})`);
      // Explicit families retain mapped-IPv6 service-port overblocking. Final inbound deny beats broad TCP inbound.
      rules.push(`(deny network-outbound (require-all (remote ip6 (string-append "*:" ${port})) (remote ${transport} (string-append "*:" ${port}))) ${diag})`);
      rules.push(`(deny network-bind network-inbound (local ${transport} (string-append "*:" ${port})) ${diag})`);
    }
  });
  p.authorityPorts.forEach((port, i) => {
    const value = param(`NEVER_CONTROL_${i}`, String(port));
    if (!own.bindPorts?.includes(port) && port !== own.mediatedPort) rules.push(`(deny network-outbound (remote ip4 (string-append "localhost:" ${value})) (remote ip6 (string-append "*:" ${value})) ${diag})`);
    if (port === own.mediatedPort) rules.push(`(deny network-outbound (remote ip6 (string-append "*:" ${value})) ${diag})`);
    if (port !== own.execPort && !own.bindPorts?.includes(port)) rules.push(`(deny network-bind network-inbound (local ip4 (string-append "*:" ${value})) (local ip6 (string-append "*:" ${value})) ${diag})`);
  });
  return rules;
}
