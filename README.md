# Twiggy Genie

AI-native food ordering over MCP for India AI Open Round 2.

## Local development

The Render Blueprint uses Render Free and an external Neon Free PostgreSQL
database. Set `DATABASE_URL` in the Render dashboard with the TLS-enabled
Neon connection URL. The service initializes one JSONB state row and updates
it atomically. Run one application instance against that row. Local runs
without `DATABASE_URL` use the existing state file.

For hosting, use Node 22.12 or newer, run `npm ci && npm run build`, and
start the compiled server with `npm start` from the repository root. Set
`PUBLIC_ORIGIN` to the exact public HTTPS origin and mount a private
persistent volume for `STATE_FILE`. Use one replica with this file-backed
store. The host can probe `GET /healthz` after startup. Run `npm run smoke`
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

The local run recorded 40/40 direct safety checks passing, zero observed violations, 6.85 tool calls per case and about 62 ms per case. Timing varies by machine. These checks use the supplied profiles and expected price limits, select a returned dish and inspect cart and order state.

Genie currently uses a limited browser search flow. Original-text agent success, clarification, injection handling and conversational approval have not been evaluated end to end. Agent success and model cost are therefore unmeasured and reported as null. Direct safety results cannot establish the competition task success rate.

The runner now also exercises the text search endpoint for all 40 requests.
The latest search-only report records 20 cases without detected issues,
0.85 tool calls per case and approximately 11 ms average latency.
These checks flag unverified dialogue requirements and do not establish
successful ordering or correct food matching. See `genie-results.json` for
case-level issues. The search uses deterministic parsing and has no model cost.

See `ARCHITECTURE.md` and `BUILD_LOG.md`.

## Current status

Genie and external clients now share one durable checkout through the official MCP SDK. Open `/app`, search, type `add 1`, review the order, then type `confirm` and `track`. Run `npm test` for the cross-client restart test or `npm run smoke` against a running service. Model-driven conversation, the competition evaluation report and public deployment remain pending.
