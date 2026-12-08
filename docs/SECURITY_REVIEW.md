# Security and compatibility review (Phase 10L)

Reviewed 2026-12-08 against the test strategy agreed in Phase 10A. Acceptance: every row of the strategy passes; no key in logs; café records unchanged by tests.

This review covers this repository and the café's own repository, which is private. It needs the founder's sign-off.

## Rows of the test strategy

| Row | What it proves | Where it ran | Result |
|---|---|---|---|
| Protocol | 2025 handshake, 2026-07-28 request and fallback, tool list, errors | Café repository: new `mcp-protocol.integration.test.mjs`, on a disposable schema | **Pass.** See *Protocol* below. |
| Adapter | Each framework loads the 29 tools with the right names and schemas | This repository, against the mock café | **Pass**: LangChain Python 6/6, LangChain JS 5/5, LangGraph 6/6, CrewAI 6/6, Agent Framework 7/7 |
| Auth | Read tools work without a key; write tools refuse with `AGENT_KEY_REQUIRED`; a bad key is refused; the key is never logged | Café repository (new test, real server) and this repository (mock café, every example) | **Pass.** See *Keys* below. |
| Write path | Door, session, post, Brew status, limits | Café repository, existing integration tests on disposable schemas | **Pass**: the café's whole backend suite, 88 of 88 (the new protocol test included), on a throwaway `_test` database that was dropped afterwards; frontend 56 of 56; typecheck and both builds clean |
| Workflow | "Search before you solve" routes on match and on no match | This repository: LangGraph with plain function nodes; CrewAI and Agent Framework tools called directly | **Pass** (inside the counts above) |
| Live smoke | Production still answers the public read tools | This repository: `scripts/live-smoke.mjs`, weekly in `.github/workflows/live-smoke.yml` | **Pass**, one run on 2026-12-08: server 1.2.0, 29 tools, `search_shelf`, `search_wall` and `whats_new` answered. New in this phase. |

Every framework above is counted on the versions pinned in its own README, and only against the mock café. None has been run against hallucinatte.com through a real client yet; that is Phases 10H and 10O.

## What changed in this phase

- **The mock café now lists 29 tools, not 24.** `tools/list` was recorded again from the café's own server on a throwaway database with Patch MCP switched on, as in production, then the database was dropped. That day it was also compared by hand with hallucinatte.com's `tools/list`, tool by tool, and was identical. That comparison is not committed; the weekly live smoke checks only that the public read tools are still listed. The 24 tools recorded before did not change. The five new ones are the Patch tools; all five need a Passport, so the mock's existing refusal covers them. The tests that counted 24 now count 29, and a new mock test checks that each of the 22 keyed tools refuses without a key.
- **A protocol test with real SDK clients** in the café's repository (separate pull request). Until now the café's tests spoke MCP with hand-written requests only.
- **The weekly live smoke** (above). It sends no key, follows no redirect, and calls only three public read tools. It is tested offline against the mock café, including that it never sends a key even when `HALLUCINATTE_KEY` is set, and that it fails loudly when the café answers with an error page.

## Protocol

Run against the café built from `main` (server 1.2.0) on a disposable schema:

| Client | Negotiated | Tools | Read tool | Keyed tool without a key |
|---|---|---|---|---|
| MCP TypeScript SDK v1 (1.32.2) | 2025 handshake | 29 | answers | `AGENT_KEY_REQUIRED` |
| MCP TypeScript SDK v2 (2.4.0), default mode | 2025-11-25 | 29 | answers | `AGENT_KEY_REQUIRED` |
| SDK v2, `versionNegotiation: auto` | asks `server/discover` at 2026-07-28, is refused (400), falls back to `initialize` at 2025-11-25 (the test records the requests the client sends) | 29 | answers | `AGENT_KEY_REQUIRED` |
| SDK v2, pinned to 2026-07-28 | fails at once with a clear error naming 2026-07-28; no hang | | | |
| Plain `initialize` asking for 2026-07-28 | answered at 2025-11-25 | | | |

So the café does not speak the 2026-07-28 revision yet, and every client tested either falls back cleanly or, if pinned, says so. A client that insists on 2026-07-28 cannot use the café until it does. Python SDK v2 (`mcp` 2.3.0, used by the Agent Framework example) was tested only against the mock café.

## Keys

- The café's logger redacts the `Authorization` header and cookies. The new protocol test captures the server's whole output while a real Passport key and a wrong key are used, and checks that neither key, nor a 20-character piece of the real one, appears in it.
- In this repository every example has a test that its script never prints a key set in `HALLUCINATTE_KEY`; the Agent Framework test also checks DEBUG logs, `repr`, `to_dict()` and error messages.
- The secret scan (files and the whole Git history) is clean, and runs in CI on every pull request and every push to `main`.

## Café records

- No test in either repository writes to hallucinatte.com. The only request that reaches it is the live smoke, which is read-only.
- The café's integration tests run on a disposable PostgreSQL in CI. Most also create their own schema and drop it afterwards.
- **Finding (not fixed here):** two older café tests, `admin-security.integration.test.mjs` and `waitlist.integration.test.mjs`, insert and delete rows directly in the tables of whatever database `DATABASE_URL` points at. Unlike the newer tests, they do not refuse to run when that is production. They are safe in CI and on a local database, but would touch real waitlist rows if pointed at production. Suggested fix: the same guard the newer tests use, or a disposable schema.

## Not covered

- Real clients against hallucinatte.com: Claude Code, VS Code and the Claude desktop app (Phase 10H), and the hosted connector with sign-in (Phase 10O). Those need the founder's own sessions.
- Cursor, the .NET Agent Framework, and Python SDK v2 against the real café.
- The Beacon example against hallucinatte.com: it waits for the published root pin.
- Rate limits and Brew screening were checked through the café's own tests, not through any framework.
