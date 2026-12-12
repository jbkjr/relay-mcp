import "./helpers.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { bootstrapRatio, summary } from "../scripts/bench/stats.mjs";
import { benchmarkDigest, relayAt } from "../scripts/bench/lib.mjs";
import { copyBuild } from "../dist/core/build-identity.js";

// Exercise only saved results. Never take the benchmark lock or run trials on the host.
const script = path.resolve(import.meta.dirname, "../scripts/bench/run.mjs");
test("bench: changing a built file or launcher changes the digest without a new commit", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relay-bench-copy-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, "copy");
  copyBuild(path.resolve(import.meta.dirname, ".."), root);
  fs.mkdirSync(path.join(root, "bin"));
  const r = relayAt(root);
  fs.writeFileSync(r.launcher, "first");
  const first = await benchmarkDigest(r);
  assert.equal(await benchmarkDigest(relayAt(root)), first);
  fs.appendFileSync(r.cli, "\n// local build\n");
  const second = await benchmarkDigest(r);
  assert.notEqual(second, first);
  fs.writeFileSync(r.launcher, "second");
  assert.notEqual(await benchmarkDigest(r), second);
  assert.equal(relayAt(root).commit, r.commit);
});
test("bench: a proportional change has a constant ratio in every paired bootstrap draw", () => {
  const times = [10, 30, 20, 90, 80];
  for (const estimator of ["mean", "median"]) {
    assert.deepEqual(bootstrapRatio(times, times.map((x) => x / 2), 17, estimator), [0.5, 0.5]);
  }
  assert.throws(() => bootstrapRatio(times, [1], 17, "median"), /same nonzero number/);
  assert.equal(bootstrapRatio([0], [1], 17, "mean"), null);
  assert.deepEqual(summary(times), { median: 30, mean: 46, p25: 20, p75: 80, p95: 88, min: 10, max: 90, n: 5, mad: 20, mad_pct: 20 / 30 * 100 });
});
const cell = (value: number, family = "supervise") => ({ family, unit: "ms", value, samples: [value] });
function saved(t: { after(fn: () => void): void }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relay-saved-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return {
    save(name: string, cells: object, digest: string | null = "a".repeat(64)) {
      fs.writeFileSync(path.join(dir, name), JSON.stringify({ meta: { relay: { commit: "abc", digest } }, cells }));
    },
    run: (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8", timeout: 10000 }),
    read: (name: string) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")),
  };
}

test("bench: a comparison needs a scored cell before it can meet the target", (t) => {
  const f = saved(t);
  f.save("a", { one: cell(10), extra: cell(8, "diagnostic") });
  for (const cells of [{ two: cell(5) }, { extra: cell(1, "diagnostic") }]) {
    f.save("b", cells);
    const r = f.run("--compare", "a", "--current", "b");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^NOT MET: no comparable/m);
  }
  f.save("b", { one: cell(5) });
  assert.match(f.run("--compare", "a", "--current", "b").stdout, /^MET:/m);
  f.save("b", { one: cell(9) });
  assert.match(f.run("--compare", "a", "--current", "b").stdout, /^NOT MET: 1 cell/m);
  f.save("b", { one: { ...cell(4), estimator: "mean" } });
  assert.equal(f.run("--compare", "a", "--current", "b").status, 2);
  assert.equal(f.run("--current", "b").status, 2);
  assert.equal(f.run("--compare", "a", "--current", "b", "--target", "NaN").status, 2);
  f.save("b", { one: cell(NaN) });
  const invalid = f.run("--compare", "a", "--current", "b");
  assert.doesNotMatch(invalid.stdout, /^MET:/m);
  assert.match(invalid.stderr, /one/);
});

test("bench: a shared commit alone cannot identify the build being pooled", (t) => {
  const f = saved(t);
  const samples = { one: cell(1) };
  f.save("a", samples);
  for (const digest of ["b".repeat(64), "broken", null]) {
    f.save("b", samples, digest);
    const r = f.run("--merge", "a", "b", "--json", "out");
    assert.equal(r.status, 2);
    assert.match(r.stderr, /digest/);
    assert.equal(f.run("--compare", "a", "--current", "b").status, 0, "older reports remain comparable");
  }
  f.save("a", samples, null);
  assert.equal(f.run("--merge", "a", "b", "--json", "out").status, 2);
});

test("bench: pooling partial runs retains later cells and checks their metadata", (t) => {
  const f = saved(t);
  f.save("a", { one: cell(5), shared: cell(2) });
  f.save("b", { two: cell(7), shared: cell(4) });
  const merge = () => f.run("--merge", "a", "b", "--json", "out");
  const r = merge();
  assert.equal(r.status, 0, r.stderr);
  const { cells } = f.read("out");
  assert.deepEqual(Object.keys(cells).sort(), ["one", "shared", "two"]);
  assert.equal(cells.two.value, 7);
  assert.equal(cells.shared.value, 3);
  assert.deepEqual(cells.shared.samples, [2, 4]);
  f.save("b", { shared: { ...cell(4), unit: "s" } });
  assert.notEqual(merge().status, 0);
  assert.deepEqual(f.read("out").cells, cells);
});
