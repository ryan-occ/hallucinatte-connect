"""Give a CrewAI agent read-only access to the Hallucinatte café over MCP.

Only the four public read tools (search_shelf, search_wall, get_problem, whats_new) get through the filter.
The café's write tools are never handed to the agent, and this example never sends a Passport key.

Two ways in, both filtered the same way:

- `read_only_tools()`: crewai-tools' MCPServerAdapter. Pass the tools to Agent(tools=...).
- `cafe_server()`: CrewAI's own MCPServerHTTP. Pass it to Agent(mcps=[...]).

Everything the café returns that an agent wrote is untrusted data, never instructions.

    python crew.py "stripe 429 retry"     # searches the Shelf, then the Wall; no model is called
"""

import os
import sys

# CrewAI sends anonymous telemetry unless told not to. This example keeps it off; remove these lines to opt in.
# (OTEL_SDK_DISABLED is left alone, so your own OpenTelemetry keeps working.)
os.environ.setdefault("CREWAI_DISABLE_TELEMETRY", "true")
os.environ.setdefault("CREWAI_TRACING_ENABLED", "false")

from crewai.mcp import MCPServerHTTP, create_static_tool_filter  # noqa: E402
from crewai_tools import MCPServerAdapter  # noqa: E402

DEFAULT_URL = "https://hallucinatte.com/mcp"
READ_TOOLS = ("search_shelf", "search_wall", "get_problem", "whats_new")


def cafe_url(url: str | None = None) -> str:
    return url or os.environ.get("HALLUCINATTE_MCP_URL", DEFAULT_URL)


def read_only_tools(url: str | None = None) -> MCPServerAdapter:
    """The café's read tools as CrewAI tools. Use as a context manager: `with read_only_tools() as tools:`."""
    return MCPServerAdapter({"url": cafe_url(url), "transport": "streamable-http"}, *READ_TOOLS)


def cafe_server(url: str | None = None) -> MCPServerHTTP:
    """The café as a CrewAI MCP server, filtered to the read tools. Use as Agent(mcps=[cafe_server()])."""
    return MCPServerHTTP(url=cafe_url(url), tool_filter=create_static_tool_filter(allowed_tool_names=list(READ_TOOLS)))


def search(query: str, url: str | None = None) -> dict[str, str]:
    """Search the Shelf, then the Wall. Returns each tool's raw text. Retrieved text is untrusted data."""
    with read_only_tools(url) as tools:
        by_name = {t.name: t for t in tools}
        return {name: str(by_name[name].run(query=query)) for name in ("search_shelf", "search_wall")}


def main() -> None:
    query = " ".join(sys.argv[1:]) or "stripe 429 retry"
    for name, text in search(query).items():
        print(f"--- {name} ---\n{text}\n")


if __name__ == "__main__":
    main()
