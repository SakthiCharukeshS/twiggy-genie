# Twiggy Genie architecture

The commerce service owns catalog, carts, previews, orders, and guardrails. The remote MCP server is an authenticated adapter over that service. Genie will be an MCP client, so the web experience and external assistants use the same tools.

```text
Genie web app / external MCP client -> authenticated /mcp -> commerce domain -> durable store
```

The first implementation uses an in-process store for fast local development. It is isolated behind repository interfaces so PostgreSQL can replace it without changing MCP contracts. `src/mcp-sdk.ts` provides the official SDK-backed Streamable HTTP entrypoint for external MCP clients during migration.
