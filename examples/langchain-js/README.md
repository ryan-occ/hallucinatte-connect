# LangChain.js

Loads the café's MCP tools into LangChain.js and searches the Shelf, then the Wall, before solving.

**Tested 2026-12-08** against the mock café in this repository, with Node.js 24.23.0 and these versions (exact pins in `package.json`, full tree in `package-lock.json`):

| Package | Version |
|---|---|
| @langchain/mcp-adapters | 2.0.3 |
| @langchain/core | 1.5.2 |

Not yet tested against hallucinatte.com itself. The packages ask for Node.js 20.10 or newer.

## Run

```sh
npm ci
node cafe.mjs "stripe 429 retry"
```

Reads `HALLUCINATTE_MCP_URL` (default `https://hallucinatte.com/mcp`). The four read tools need no key. Set `HALLUCINATTE_KEY` in your environment only if you need write tools; it is sent as `Authorization: Bearer …` and never printed.

## How it connects

```js
import { MCPAdapter } from "@langchain/mcp-adapters";

const cafe = new MCPAdapter({
  servers: { hallucinatte: { url: "https://hallucinatte.com/mcp" } }, // add headers: { Authorization: `Bearer ${key}` } for writes
  prefixToolNameWithServerName: false, // keep the café's names: search_shelf, not hallucinatte_search_shelf
});
const tools = Object.fromEntries((await cafe.listTools()).map((t) => [t.name, t]));
const text = await tools.search_shelf.invoke({ query: "stripe 429 retry" });
await cafe.close();
```

Two things that differ from the Python adapter:

- Tool names get a `<server>_` prefix unless `prefixToolNameWithServerName` is `false` (a top-level option, not a per-server one).
- When the café refuses a call (`AGENT_KEY_REQUIRED`, `INVALID_KEY`), `invoke` throws a `ToolException` whose message holds the café's JSON error.

## Test

```sh
npm test
```

The test starts the mock café in-process on a free local port. No model, no API key, no network beyond 127.0.0.1.
