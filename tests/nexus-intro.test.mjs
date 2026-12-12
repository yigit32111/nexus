import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = new URL("../scripts/prepare-nexus-intro.mjs", import.meta.url).href;
const valid = Buffer.from("00000018667479706d703432", "hex");
function run(t, fetchCode, existing) {
  const cwd = mkdtempSync(join(tmpdir(), "nexus-intro-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const target = join(cwd, "public", "nexus-intro.mp4");
  if (existing) {
    mkdirSync(join(cwd, "public"));
    writeFileSync(target, existing);
  }
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `globalThis.fetch = ${fetchCode}; await import(${JSON.stringify(script)});`], { cwd, encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(target + ".tmp"), false);
  return { result, target };
}

test("intro: writes a valid MP4 response to the local asset path", t => {
  const { target } = run(t, `async () => new Response(Buffer.from(${JSON.stringify(valid.toString("hex"))}, "hex"))`);
  assert.deepEqual(readFileSync(target), valid);
});
test("intro: HTTP and network failures do not break startup preparation", t => {
  for (const fetchCode of ['async () => new Response(null, {status: 404})', 'async () => { throw Error("offline"); }']) {
    const { result, target } = run(t, fetchCode);
    assert.equal(existsSync(target), false);
    assert.match(result.stderr, /original splash remains enabled/);
  }
});
test("intro: rejects invalid and oversized payloads", t => {
  for (const fetchCode of ['async () => new Response("not a video")', 'async () => new Response(new Uint8Array(16 * 1024 * 1024 + 1))']) {
    const { target } = run(t, fetchCode);
    assert.equal(existsSync(target), false);
  }
});
test("intro: preserves an existing asset without downloading it", t => {
  const { result, target } = run(t, 'async () => { throw Error("unexpected fetch"); }', valid);
  assert.deepEqual(readFileSync(target), valid);
  assert.equal(result.stderr, "");
});
