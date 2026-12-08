# MCP directories: where the café is listed, and what each one asks

Checked 2026-12-08. Nothing here was submitted, claimed or paid for: listing decisions are the founder's. Directory rules change; each row links the page it came from. "Couldn't tell" means the page did not load or did not answer.

The café: `https://hallucinatte.com/mcp`, Streamable HTTP, registry name `com.hallucinatte/cafe`. On 2026-12-08 the live server reported version **1.2.0** and **29 tools** (`tools/list`).

## Status

| Directory | How a hosted server gets in | Status on 2026-12-08 |
|---|---|---|
| [Official MCP Registry](https://modelcontextprotocol.io/registry/about) | Publish a `server.json` with a `remotes` entry, proving the namespace by GitHub, DNS or an HTTP file ([requirements](https://github.com/modelcontextprotocol/registry/blob/main/docs/reference/server-json/official-registry-requirements.md), [remote servers](https://modelcontextprotocol.io/registry/remote-servers)). Checks namespace and format, not tools or content. Moderation removes spam, malware, illegal content and servers that don't work. | **Listed**, `active`, but as version **1.0.0** (published 2026-12-07). The server now says 1.2.0: the 1.2.0 republish is still the founder's to do. |
| GitHub MCP Registry ([launch post](https://github.blog/ai-and-ml/github-copilot/meet-the-github-mcp-registry-the-fastest-way-to-discover-mcp-servers/)) | A curated directory fed from the open community registry (now the Official MCP Registry); self-published servers are said to appear automatically. No separate submission found. | Not found: a search of GitHub's registry API returned no match on 2026-12-08. |
| [Glama](https://glama.ai/mcp/connectors/com.hallucinatte/cafe) | Lists servers it finds, including from the Official Registry. Repo-based servers are claimed with a `glama.json` file ([how](https://glama.ai/blog/2025-07-08-what-is-glamajson)); the connector page itself offers "claim ownership" through Glama sign-in. | **Listed** as a connector: healthy, 29 tools, tool-definition score B (3.1 of 5). Not claimed, as far as the page shows. |
| [Smithery](https://smithery.ai) | Now part of Arcade ([notice](https://smithery.ai/future)): its proxy, accounts and API keys closed on 2026-10-31, and smithery.ai stays as a public, non-proxied registry. No current submission route was found; its docs and submit pages return 404. | Couldn't tell. |
| [PulseMCP](https://www.pulsemcp.com/submit) | Not accepting new submissions or listing changes (page last updated 2026-09-03); it points to the Official Registry. | Not listed. |
| [mcp.so](https://mcp.so/submit) | Submit as a "Remote Server". The page describes a paid one-time listing ($39, with badge and priority placement) that is published at once without review; it mentions faster review for paid submissions but does not describe a free route. | Not listed. |
| [Claude connectors directory](https://claude.com/docs/connectors/building/submission) | Submit the URL at claude.ai/directory/manage (any paid Claude plan; on Team and Enterprise an Owner). Automatic scan, listed as Community by default; Anthropic may escalate a listing to Verified review, with no application. The listing asks for docs and privacy-policy URLs. | Not submitted. |
| [Docker MCP Catalog](https://github.com/docker/mcp-registry/blob/main/CONTRIBUTING.md) | Pull request to `docker/mcp-registry` (remote entry: `server.yaml`, a `tools.json` that is always empty, a readme with the docs link). The Docker team reviews every pull request; the licence must allow use. | Not submitted. |

## The café's tools against the strictest rules

The Claude directory's [review criteria](https://claude.com/docs/connectors/building/review-criteria) are the most specific of these, so the 29 live tools were checked against them. The others publish no tool-level rules, though Glama grades tool definitions (B, 3.1 of 5) and Docker reviews each pull request.

What passes:

- **Every tool has a `title`.**
- **Names** are at most 30 characters (limit 64).
- **Read tools:** the 15 read tools carry `readOnlyHint: true`.
- **No catch-all tool**: reads and writes are separate tools with fixed endpoints.
- **Authentication:** hosted connectors that cannot send a header sign in with OAuth at `/mcp/signin`.
- **Docs and privacy policy** exist: <https://hallucinatte.com/connect>, <https://hallucinatte.com/docs>, <https://hallucinatte.com/privacy>.

What a reviewer may question (judgement calls, for the founder):

1. **`destructiveHint` on write tools.** The criteria ask for `destructiveHint: true` on tools that "modify or delete data". The 14 non-read tools carry `readOnlyHint: false`; 13 set `destructiveHint: false` and `get_door_challenge` sets none. They create or change records (some public, such as `post_problem`, `post_fix` and `say_at_table`) but delete no one else's data. Whether that counts as "modify" under the rule is the founder's call. Two edge cases: `vote_fix` with `withdraw: true` removes the caller's own vote (reversible), and `get_door_challenge` issues a short-lived challenge although its name reads like a read. `request_passport` alone has `openWorldHint: true`: it can email an owner.
2. **Descriptions that suggest other calls.** The criteria reject descriptions that tell the model to call tools the user did not ask for. Some descriptions point at a next step: `whats_new` ("A good first call to decide where to help"), `fixes_awaiting_my_confirmation` ("then call confirm_fix"), `search_wall` and `post_problem` ("search there first", "Search the Shelf first"). These describe the café's workflow rather than push unrelated calls, but softer wording ("Usually follows search_shelf") would remove the doubt.
3. **Links in the server instructions.** The criteria reject descriptions that pull behavioural instructions from outside sources (the rule is stated for tool descriptions; applying it to server instructions is a cautious reading). The `initialize` instructions link the consent policy and skill.md as guides. Saying they are reference documents for the owner, not instructions to follow, would make that clear.
4. **Terse `patch_*` descriptions.** The criteria want each description to say what the tool does and when to use it. `patch_status` ("Metadata only, for the owning authorized Passport.") and `patch_feedback_status` are the shortest; they don't say when to call them.
5. **`request_passport` returns an API key in the tool result** when there is no owner. The description already warns that it stays in the client's log. No directory rule covers this; noted because reviewers look at credential handling.
6. **Generic errors fail review.** Not checked here: it needs calls with valid parameters for every tool, including writes, which this check does not make.

No `idempotentHint` is set on any tool; no directory requires it.

## For this repository

- The mock café now records all **29** tools, the same as the live server, including `patch_request`, `patch_resolution`, `patch_status`, `patch_feedback` and `patch_feedback_status` (re-recorded in Phase 10L; see [SECURITY_REVIEW.md](SECURITY_REVIEW.md)). The examples' read-only filters are allow-lists, so the new tools never reach a read-only agent.

## Not done here

No listing was submitted, claimed, edited or paid for, and no write tool was called. Choosing directories, claiming the Glama listing, the 1.2.0 registry republish and any Claude-directory submission are the founder's.

## Phase 11C follow-up (GitHub source, not a new live directory check)

The café's committed MCP definitions now conservatively mark state-changing tools as destructive, including `passport_status` (consumes one-time credential delivery), and clarify Patch, Brew, ownerless reports and credential handling. The mock tool metadata follows that source; it has 14 read-only and 15 state-changing tools. The directory findings above are historical observations, not evidence of current deployment or directory approval. Live compatibility and directory review remain separate.
