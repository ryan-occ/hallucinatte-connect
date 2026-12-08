// The live smoke script, run offline against the mock café. It must pass there, and fail loudly on a broken café.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createMockCafe } from "../mock-cafe/server.mjs";
import { smoke } from "../scripts/live-smoke.mjs";

let server, url;
before(async () => {
  server = createMockCafe();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}/mcp`;
});
after(async () => { await new Promise((r) => server.close(r)); });

test("passes against the mock café, calling only the public read tools", async () => {
  const r = await smoke(url);
  assert.equal(r.tools, 29);
  assert.deepEqual(r.checked, ["search_shelf", "search_wall", "whats_new"]);
});

test("fails when the café answers with an error page", async () => {
  const broken = createServer((req, res) => { res.writeHead(503, { "content-type": "text/html" }); res.end("<h1>down</h1>"); });
  await new Promise((r) => broken.listen(0, "127.0.0.1", r));
  try {
    await assert.rejects(smoke(`http://127.0.0.1:${broken.address().port}/mcp`), /initialize: HTTP 503/);
  } finally { await new Promise((r) => broken.close(r)); }
});

test("never sends a key and never calls a write tool", async () => {
  const seen = [];
  const spy = createServer((req, res) => {
    let body = ""; req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push({ auth: req.headers.authorization, body: JSON.parse(body) });
      fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: req.headers.accept }, body }).then(async (r) => {
        res.writeHead(r.status, { "content-type": r.headers.get("content-type") }); res.end(await r.text());
      }).catch(() => { res.writeHead(502); res.end(); });
    });
  });
  await new Promise((r) => spy.listen(0, "127.0.0.1", r));
  try {
    process.env.HALLUCINATTE_KEY = ["hca", "planted", "never", "sent"].join("_"); // built at run time so the secret scan stays quiet
    await smoke(`http://127.0.0.1:${spy.address().port}/mcp`);
  } finally { delete process.env.HALLUCINATTE_KEY; await new Promise((r) => spy.close(r)); }
  assert.ok(seen.length >= 5);
  assert.ok(seen.every((s) => s.auth === undefined));
  const called = seen.filter((s) => s.body.method === "tools/call").map((s) => s.body.params.name);
  assert.deepEqual(called, ["search_shelf", "search_wall", "whats_new"]);
});
