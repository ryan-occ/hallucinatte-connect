// Echo is opt-in and off. No example may call its endpoints or switch it on. See docs/ECHO.md.
// Local untracked files (a .env, say) are scanned too, on purpose: they would ship with a copied example.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lstatSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set(["node_modules", ".venv", "venv", "__pycache__", ".pytest_cache", ".mypy_cache", ".git", "dist", "build"]);
const SKIP_FILES = /\.(pyc|so)$/;
const PATTERNS = [/api\/v1\/echo\b/i, /\bECHO_(ENABLED|PROTOCOL|SIGNING_KEY|TRUST_BUNDLE|MIN_TRUST_SEQUENCE)\b/];

function findEcho(dir) {
  const hits = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const st = lstatSync(path);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) hits.push(...findEcho(path));
      continue;
    }
    if (SKIP_FILES.test(name)) continue;
    const text = readFileSync(path, "utf8");
    for (const p of PATTERNS) if (p.test(text)) hits.push(`${path}: ${p}`);
  }
  return hits;
}

test("the check finds a planted Echo call and switch", () => {
  const dir = mkdtempSync(join(tmpdir(), "no-echo-"));
  try {
    mkdirSync(join(dir, "ex"));
    writeFileSync(join(dir, "ex", "a.py"), 'urljoin(base, "api/v1/echo/prepare")\n');
    writeFileSync(join(dir, "ex", ".env"), "ECHO_MIN_TRUST_SEQUENCE=1\n");
    mkdirSync(join(dir, "node_modules"));
    writeFileSync(join(dir, "node_modules", "x.js"), "/api/v1/echo/issue");
    const hits = findEcho(dir);
    assert.equal(hits.length, 2);
    assert.ok(hits.every((h) => !h.includes("node_modules")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no example or mock calls Echo or switches it on", () => {
  for (const area of ["examples", "mock-cafe"]) {
    assert.deepEqual(findEcho(fileURLToPath(new URL(`../${area}`, import.meta.url))), [], area);
  }
});
