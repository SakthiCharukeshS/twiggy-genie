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

Genie and external clients now share one durable checkout through the official MCP SDK. Open `/app`, search, type `add 1`, review the order, then type `confirm` and `track`. Run `npm test` for the cross-client restart test or `npm run smoke` against a running service. Model-driven conversation, the competition evaluation report and public deployment remain pending.
