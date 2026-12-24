# Twiggy Genie

AI-native food ordering over MCP for India AI Open Round 2.

## Local development

```bash
npm install
npm run dev
```

The service loads the official dataset from `dataset/twiggy_genie_v1`.

## Contract

- `POST /api/eval/token` creates a fresh evaluator token.
- `POST /mcp` is the authenticated Streamable HTTP MCP endpoint.
- Required tools and progress are tracked in `EVALUATION_CHECKLIST.md`.

## Project notes

See `ARCHITECTURE.md` and `BUILD_LOG.md`.
