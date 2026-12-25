# Twiggy Genie

AI-native food ordering over MCP for India AI Open Round 2.

- [Live Genie](https://twiggy-genie-awk3.onrender.com/app)
- [Build checkpoints](CHECKPOINTS.md)

## Local development

The Render Blueprint uses Render Free and an external Neon Free PostgreSQL
database. Set `DATABASE_URL` in the Render dashboard with the TLS-enabled
Neon connection URL. The service initializes one JSONB state row and updates
it atomically. Run one application instance against that row. Local runs
without `DATABASE_URL` use the existing state file.

For hosting, use Node 22.12 or newer, run `npm ci && npm run build`, and
start the compiled server with `npm start` from the repository root. Set
`PUBLIC_ORIGIN` to the exact public HTTPS origin on hosts that do not supply
`RENDER_EXTERNAL_URL`. File-mode hosting requires a private persistent
volume for `STATE_FILE`. The host can probe `GET /healthz` after startup. Run `npm run smoke`
with `BASE_URL` pointing to the public URL to verify external MCP discovery.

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

## Evaluation

Run `node scripts/run-eval.mjs` to start an isolated service, run three smoke cases and then all 40 official profiles through MCP. The runner writes `eval-results.json`.

The latest local direct MCP run passed 40/40 safety checks with zero observed
violations, 6.85 tool calls per case and about 97 ms average latency.
The independent search-only baseline is in `genie-results.json`.

The conversation run sent all 40 original prompts through the shipped Genie
client with a minimal DOM, real HTTP and MCP, and scripted customer selection
and approval. **32/40 passed the implemented checks**, with 19 orders verified
through tracking, zero detected constraint violations, 4.83 tool calls per
case and about 69 ms average local latency. The rule-based client made no
model calls. This is a local regression result under our assertions. The
eight failed cases include unavailable matches, missing dessert
classification and an unresolved named-restaurant injection fixture.
See [case-level results](conversation-results.json) for details.

See `ARCHITECTURE.md` and `BUILD_LOG.md`.

## Current status

Genie and external clients share checkout through the official MCP SDK. Open
`/app`, search, choose a dish, review and confirm, then track the simulated
order. Run `npm test` for the local cross-client restart test or `npm run smoke`
against a running service. Hosted restart rehearsal and broader conversational
coverage remain open.
