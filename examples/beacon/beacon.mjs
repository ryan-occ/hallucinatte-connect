// Check Hallucinatte's signed Beacon manifest against a root key you pinned yourself.
//
//   node beacon.mjs            # fetches the trust bundle and manifest, prints what verified
//
// The root public key and fingerprint must come from a channel you trust independently of
// hallucinatte.com: here, this repository (root-pin.json) or your own environment. Nothing the
// café serves can replace them. A verified manifest proves who signed it, nothing more: it grants
// no permission, and community content stays untrusted. No dependencies; Node.js 20 or newer.
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ISSUER = "https://hallucinatte.com";
const MAX_BODY = 65_536, MANIFEST_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MANIFEST_TTL = 300_000, MAX_BUNDLE_AGE = 7 * 86_400_000, SKEW = 30_000, MAX_KEYS = 16;

// Sorted-key JSON with no whitespace, as the café signs it (strings, safe integers, booleans, null).
export function canonical(v) {
  if (v === null || typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isSafeInteger(v))) return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  throw new Error("value outside the signed format");
}

const isPlain = (o) => !!o && typeof o === "object" && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const hasExactly = (o, keys) => isPlain(o) && Object.keys(o).sort().join(",") === [...keys].sort().join(",");

function instant(v, what) {
  const n = typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(n) || new Date(n).toISOString() !== v) throw new Error(`${what} is not a canonical UTC timestamp`);
  return n;
}

export function keyId(key) {
  return "ed25519-sha256-" + createHash("sha256").update(key.export({ format: "der", type: "spki" })).digest("hex");
}

function publicKey(b64, what) {
  if (typeof b64 !== "string" || b64.length > 256 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new Error(`${what} is not base64`);
  const der = Buffer.from(b64, "base64");
  if (der.toString("base64") !== b64) throw new Error(`${what} is not canonical base64`);
  const key = createPublicKey({ key: der, format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "ed25519" || !key.export({ format: "der", type: "spki" }).equals(der)) throw new Error(`${what} is not an Ed25519 SPKI key`);
  return key;
}

function signatureOk(domain, signed, key) {
  const { signature, ...body } = signed;
  if (typeof signature !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(signature)) return false;
  const sig = Buffer.from(signature, "base64url");
  return sig.length === 64 && sig.toString("base64url") === signature && verify(null, Buffer.from(domain + "\n" + canonical(body), "utf8"), key, sig);
}

/** The pinned root: both values must agree, so a typo in either is caught. */
export function pinnedRoot({ public_key, fingerprint }) {
  const key = publicKey(public_key, "the pinned root key");
  if (keyId(key) !== fingerprint) throw new Error("the pinned root key does not match the pinned fingerprint");
  return key;
}

/** Load the pin from BEACON_ROOT_PUBLIC_KEY + BEACON_ROOT_FINGERPRINT, else root-pin.json. */
export function loadPin(env = process.env, file = new URL("./root-pin.json", import.meta.url)) {
  if (env.BEACON_ROOT_PUBLIC_KEY || env.BEACON_ROOT_FINGERPRINT)
    return { public_key: env.BEACON_ROOT_PUBLIC_KEY ?? "", fingerprint: env.BEACON_ROOT_FINGERPRINT ?? "" };
  if (existsSync(file)) {
    const pin = JSON.parse(readFileSync(file, "utf8"));
    if (isPlain(pin) && typeof pin.public_key === "string" && typeof pin.fingerprint === "string" && pin.public_key && pin.fingerprint) return pin;
  }
  throw new Error("No root pin. Set BEACON_ROOT_PUBLIC_KEY and BEACON_ROOT_FINGERPRINT, or fill in root-pin.json.");
}

/** Verify a trust bundle against the pinned root. Returns its active and revoked keys. */
export function verifyBundle(bundle, root, { minSequence = 1, now = Date.now() } = {}) {
  if (!Number.isSafeInteger(minSequence) || minSequence < 1) throw new Error("your trust sequence floor is not a positive integer");
  if (!hasExactly(bundle, ["schema_version", "issuer", "sequence", "issued_at", "expires_at", "root_key_id", "keys", "signature"])) throw new Error("trust bundle has the wrong fields");
  if (bundle.schema_version !== "1.0" || bundle.issuer !== ISSUER) throw new Error("trust bundle has the wrong schema or issuer");
  if (bundle.root_key_id !== keyId(root)) throw new Error("trust bundle names a different root");
  if (!Number.isSafeInteger(bundle.sequence) || bundle.sequence < minSequence) throw new Error("trust bundle sequence is below your floor");
  const start = instant(bundle.issued_at, "bundle issued_at"), end = instant(bundle.expires_at, "bundle expires_at");
  if (start > now + SKEW || end <= now || end <= start || end - start > MAX_BUNDLE_AGE) throw new Error("trust bundle is expired or not yet valid");
  if (!Array.isArray(bundle.keys) || bundle.keys.length < 1 || bundle.keys.length > MAX_KEYS) throw new Error("trust bundle has no usable key list");
  const keys = new Map();
  for (const e of bundle.keys) {
    if (!hasExactly(e, ["key_id", "public_key", "not_before", "not_after", "status"]) || !["active", "revoked"].includes(e.status)) throw new Error("trust bundle has a malformed key");
    const key = publicKey(e.public_key, "a bundle key");
    const notBefore = instant(e.not_before, "key not_before"), notAfter = instant(e.not_after, "key not_after");
    if (e.key_id !== keyId(key) || e.key_id === bundle.root_key_id || keys.has(e.key_id) || notAfter <= notBefore) throw new Error("trust bundle has an inconsistent key");
    keys.set(e.key_id, { key, status: e.status, notBefore, notAfter });
  }
  if (!signatureOk("hallucinatte-beacon-trust-v1", bundle, root)) throw new Error("trust bundle signature does not verify against your pinned root");
  return { sequence: bundle.sequence, start, end, keys };
}

/** Verify a manifest against a verified bundle. */
export function verifyManifest(manifest, trusted, { now = Date.now() } = {}) {
  if (!isPlain(manifest)) throw new Error("manifest is not a JSON object");
  if (typeof manifest.manifest_id !== "string" || !MANIFEST_ID.test(manifest.manifest_id)) throw new Error("manifest has no valid manifest_id");
  if (manifest.issuer !== ISSUER || manifest.official_origin !== ISSUER || manifest.algorithm !== "Ed25519" || manifest.schema_version !== "1.0") throw new Error("manifest has the wrong issuer, origin or algorithm");
  const record = trusted.keys.get(manifest.key_id);
  if (!record) throw new Error("manifest is signed by a key the bundle does not list");
  if (record.status !== "active") throw new Error("manifest is signed by a revoked key");
  const issued = instant(manifest.issued_at, "manifest issued_at"), expires = instant(manifest.expires_at, "manifest expires_at");
  if (issued > now + SKEW || expires <= now || expires - issued !== MANIFEST_TTL) throw new Error("manifest is expired or not yet valid");
  if (issued < record.notBefore || expires > record.notAfter || issued < trusted.start || expires > trusted.end) throw new Error("manifest falls outside its key's validity");
  if (!signatureOk("hallucinatte-beacon-v1", manifest, record.key)) throw new Error("manifest signature does not verify");
  return { verified: true, key_id: manifest.key_id, manifest_id: manifest.manifest_id, expires_at: manifest.expires_at, trust_sequence: trusted.sequence, permissions_granted: false };
}

async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(10_000) });
  const tooBig = () => new Error(`${url} answered with more than 64 KiB`);
  try {
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    if (!/^application\/json\s*(;|$)/i.test(r.headers.get("content-type") ?? "")) throw new Error(`${url} did not answer with JSON (is the endpoint live yet?)`);
    if (Number(r.headers.get("content-length")) > MAX_BODY) throw tooBig();
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > MAX_BODY) throw tooBig();
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    await r.body?.cancel().catch(() => {});
  }
}

/** Fetch the bundle and manifest from `origin` and verify both against `pin`. */
export async function checkBeacon({ origin = ISSUER, pin = loadPin(), minSequence = 1, now } = {}) {
  const root = pinnedRoot(pin);
  const trusted = verifyBundle(await getJson(origin + "/.well-known/hallucinatte-beacon-trust.json"), root, { minSequence, now });
  return verifyManifest(await getJson(origin + "/.well-known/hallucinatte-beacon.json"), trusted, { now });
}

function runAsScript() {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
}

if (runAsScript()) {
  const raw = process.env.BEACON_MIN_TRUST_SEQUENCE ?? "1";
  if (!/^[1-9][0-9]{0,14}$/.test(raw)) {
    console.error("Not verified: BEACON_MIN_TRUST_SEQUENCE must be a positive integer");
    process.exitCode = 1;
  } else {
    checkBeacon({ origin: process.env.HALLUCINATTE_ORIGIN ?? ISSUER, minSequence: Number(raw) })
      .then((r) => console.log(JSON.stringify(r, null, 2)))
      .catch((e) => { console.error("Not verified: " + e.message); process.exitCode = 1; });
  }
}
