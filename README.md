# Twiggy Genie

AI-native food ordering over MCP for India AI Open Round 2.

## Local development

```bash
npm install
npm run dev
```

Run deterministic domain tests with `npm test` and type-check with `npm run typecheck`.

The service loads the official dataset from `dataset/twiggy_genie_v1`.

## Contract

- `POST /api/eval/token` creates a fresh evaluator token.
- `POST /mcp` is the authenticated Streamable HTTP MCP endpoint.
- `/app` is the current Genie client prototype.
- `npm run dev:sdk` runs the official SDK-backed Streamable HTTP MCP service at `/mcp`.
- Required tools and progress are tracked in `EVALUATION_CHECKLIST.md`.

## Project notes

See `ARCHITECTURE.md` and `BUILD_LOG.md`.

## Current status

The current milestone provides dataset-backed search/menu/cart behavior, evaluator-token authentication, the eight required tool names, server-side dietary/allergen checks, expiring cart-bound checkout confirmations, and in-process order tracking. PostgreSQL, the full MCP SDK transport, Genie UI, and the evaluation runner are next milestones.
