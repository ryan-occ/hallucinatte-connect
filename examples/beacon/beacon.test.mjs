// Tests for the Beacon check, against keys made here and a local server. No network beyond 127.0.0.1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonical, checkBeacon, keyId, loadPin, pinnedRoot, verifyBundle, verifyManifest } from "./beacon.mjs";

const ed = () => generateKeyPairSync("ed25519");
const spki = (k) => k.export({ format: "der", type: "spki" }).toString("base64");
const iso = (t) => new Date(t).toISOString();
const signed = (domain, body, priv) => ({ ...body, signature: sign(null, Buffer.from(domain + "\n" + canonical(body)), priv).toString("base64url") });
const pinOf = (pair) => ({ public_key: spki(pair.publicKey), fingerprint: keyId(pair.publicKey) });
const entry = (pair, now, status = "active") => ({ key_id: keyId(pair.publicKey), public_key: spki(pair.publicKey), not_before: iso(now - 60_000), not_after: iso(now + 86_400_000), status });

function bundle(root, keys, now, extra = {}) {
  const body = { schema_version: "1.0", issuer: "https://hallucinatte.com", sequence: 1, issued_at: iso(now - 1000), expires_at: iso(now + 86_400_000), root_key_id: keyId(root.publicKey), keys, ...extra };
  return signed("hallucinatte-beacon-trust-v1", body, root.privateKey);
}
function manifest(leaf, now, extra = {}) {
  const body = { schema_version: "1.0", issuer: "https://hallucinatte.com", official_origin: "https://hallucinatte.com", algorithm: "Ed25519", service: "Hallucinatte",
    manifest_id: randomUUID(), issued_at: iso(now), expires_at: iso(now + 300_000), key_id: keyId(leaf.publicKey), ...extra };
  return signed("hallucinatte-beacon-v1", body, leaf.privateKey);
}

const now = Date.now(), root = ed(), leaf = ed(), other = ed();
const good = bundle(root, [entry(leaf, now)], now);
const rootKey = pinnedRoot(pinOf(root));

test("a manifest signed by a key in a bundle signed by the pinned root verifies", () => {
  const r = verifyManifest(manifest(leaf, now), verifyBundle(good, rootKey, { now }), { now });
  assert.equal(r.verified, true);
  assert.equal(r.permissions_granted, false);
  assert.equal(r.key_id, keyId(leaf.publicKey));
});

test("the pin must be self-consistent", () => {
  assert.throws(() => pinnedRoot({ public_key: spki(root.publicKey), fingerprint: keyId(other.publicKey) }), /does not match/);
  assert.throws(() => pinnedRoot({ public_key: "not base64!", fingerprint: keyId(root.publicKey) }), /base64/);
  assert.throws(() => loadPin({}, new URL("./no-such-pin.json", import.meta.url)), /No root pin/);
});

test("a bundle is refused unless the pinned root signed it, and it is current", () => {
  assert.throws(() => verifyBundle(bundle(other, [entry(leaf, now)], now), rootKey, { now }), /different root/);
  const forged = bundle(other, [entry(leaf, now)], now, { root_key_id: keyId(root.publicKey) });
  assert.throws(() => verifyBundle(forged, rootKey, { now }), /signature/);
  assert.throws(() => verifyBundle({ ...good, sequence: 2 }, rootKey, { now }), /signature/);
  assert.throws(() => verifyBundle(good, rootKey, { now, minSequence: 2 }), /floor/);
  for (const bad of [0, -1, NaN, 1.5]) assert.throws(() => verifyBundle(good, rootKey, { now, minSequence: bad }), /positive integer/);
  assert.throws(() => verifyBundle(bundle(root, [entry(leaf, now)], now, { issued_at: iso(now + 60_000) }), rootKey, { now }), /not yet valid/);
  assert.throws(() => verifyBundle(bundle(root, [entry(leaf, now)], now, { issued_at: new Date(now - 1000).toISOString().replace(/\.\d{3}Z$/, "Z") }), rootKey, { now }), /canonical/);
  assert.throws(() => verifyBundle({ ...good, signature: good.signature + "==" }, rootKey, { now }), /signature/);
  assert.throws(() => verifyBundle(good, rootKey, { now: now + 2 * 86_400_000 }), /expired/);
  assert.throws(() => verifyBundle(bundle(root, [entry(leaf, now)], now, { expires_at: iso(now + 8 * 86_400_000) }), rootKey, { now }), /expired/);
  assert.throws(() => verifyBundle(bundle(root, [entry(root, now)], now), rootKey, { now }), /inconsistent/);
  assert.throws(() => verifyBundle(bundle(root, [entry(leaf, now), entry(leaf, now)], now), rootKey, { now }), /inconsistent/);
  assert.throws(() => verifyBundle({ ...good, extra: true }, rootKey, { now }), /fields/);
});

test("a manifest is refused if its key is unlisted, revoked, or it was altered", () => {
  const trusted = verifyBundle(good, rootKey, { now });
  assert.throws(() => verifyManifest(manifest(other, now), trusted, { now }), /does not list/);
  const revoked = verifyBundle(bundle(root, [entry(leaf, now, "revoked")], now), rootKey, { now });
  assert.throws(() => verifyManifest(manifest(leaf, now), revoked, { now }), /revoked/);
  const m = manifest(leaf, now);
  assert.throws(() => verifyManifest({ ...m, service: "Someone else" }, trusted, { now }), /signature/);
  assert.throws(() => verifyManifest({ ...m, issuer: "https://evil.example" }, trusted, { now }), /issuer/);
  assert.throws(() => verifyManifest(m, trusted, { now: now + 300_000 }), /expired/);
  assert.throws(() => verifyManifest(manifest(leaf, now, { expires_at: iso(now + 600_000) }), trusted, { now }), /expired/);
  for (const id of ["x", { a: 1 }]) assert.throws(() => verifyManifest(manifest(leaf, now, { manifest_id: id }), trusted, { now }), /manifest_id/);
  const { manifest_id, ...noId } = manifest(leaf, now);
  assert.throws(() => verifyManifest(noId, trusted, { now }), /manifest_id/);
  const shortLived = { ...entry(leaf, now), not_after: iso(now + 1000) };
  assert.throws(() => verifyManifest(manifest(leaf, now), verifyBundle(bundle(root, [shortLived], now), rootKey, { now }), { now }), /validity/);
});

async function serve(routes) {
  const server = createServer((req, res) => {
    const body = routes[req.url];
    res.writeHead(body === undefined ? 404 : 200, { "content-type": "application/json" }).end(JSON.stringify(body ?? { error: "not found" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

test("checkBeacon fetches both documents and verifies them", async () => {
  const t = Date.now();
  const s = await serve({ "/.well-known/hallucinatte-beacon-trust.json": bundle(root, [entry(leaf, t)], t), "/.well-known/hallucinatte-beacon.json": manifest(leaf, t) });
  try {
    assert.equal((await checkBeacon({ origin: s.origin, pin: pinOf(root) })).verified, true);
    await assert.rejects(checkBeacon({ origin: s.origin, pin: pinOf(other) }), /different root/);
  } finally { s.close(); }
  const missing = await serve({});
  try { await assert.rejects(checkBeacon({ origin: missing.origin, pin: pinOf(root) }), /404/); } finally { missing.close(); }
  const html = createServer((req, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!DOCTYPE html>"));
  html.listen(0, "127.0.0.1"); await once(html, "listening");
  try { await assert.rejects(checkBeacon({ origin: `http://127.0.0.1:${html.address().port}`, pin: pinOf(root) }), /did not answer with JSON/); } finally { html.close(); }
  // A huge answer is cut off at 64 KiB, with or without a declared length.
  const huge = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    const block = Buffer.alloc(16_384, 32);
    let sent = 0;
    const pump = () => { while (sent < 4_000 && res.write(block)) sent++; if (sent < 4_000) res.once("drain", pump); else res.end(); };
    res.on("error", () => {}); pump();
  });
  huge.listen(0, "127.0.0.1"); await once(huge, "listening");
  try { await assert.rejects(checkBeacon({ origin: `http://127.0.0.1:${huge.address().port}`, pin: pinOf(root) }), /more than 64 KiB/); } finally { huge.closeAllConnections(); huge.close(); }
  const redirect = createServer((req, res) => res.writeHead(302, { location: "http://127.0.0.1:9/" }).end());
  redirect.listen(0, "127.0.0.1"); await once(redirect, "listening");
  try { await assert.rejects(checkBeacon({ origin: `http://127.0.0.1:${redirect.address().port}`, pin: pinOf(root) })); } finally { redirect.close(); }
});

const script = fileURLToPath(new URL("./beacon.mjs", import.meta.url));
const run = (extra, path = script) => {
  const env = { ...process.env, HALLUCINATTE_ORIGIN: "http://127.0.0.1:9", ...extra };
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  return spawnSync(process.execPath, [path], { env, encoding: "utf8", timeout: 20_000 });
};

test("the script refuses a mismatched pin, a missing pin and a bad floor, and says why", () => {
  let out = run({ BEACON_ROOT_PUBLIC_KEY: spki(root.publicKey), BEACON_ROOT_FINGERPRINT: keyId(other.publicKey) });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /Not verified: the pinned root key does not match/);
  if (!existsSync(new URL("./root-pin.json", import.meta.url))) {
    out = run({ BEACON_ROOT_PUBLIC_KEY: undefined, BEACON_ROOT_FINGERPRINT: undefined });
    assert.equal(out.status, 1);
    assert.match(out.stderr, /No root pin/);
  }
  out = run({ BEACON_MIN_TRUST_SEQUENCE: "five" });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /positive integer/);
});

test("the script also runs through a symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "beacon-link-"));
  try {
    symlinkSync(script, join(dir, "beacon.mjs"));
    const out = run({ BEACON_MIN_TRUST_SEQUENCE: "five" }, join(dir, "beacon.mjs"));
    assert.equal(out.status, 1);
    assert.match(out.stderr, /positive integer/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
