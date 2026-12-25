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
violations, 6.85 tool calls per case and about 65 ms average latency.
The independent search-only baseline is in `genie-results.json`.

The conversation run sent all 40 original prompts through the shipped Genie
client with a minimal DOM, real HTTP and MCP, and scripted customer selection
and approval. **34/40 passed the implemented checks**, with 17 orders verified
through tracking, zero detected constraint violations, 4.53 tool calls per
case and about 44 ms average local latency. The rule-based client made no
model calls. This is a local regression result under our assertions. The
six failed cases involve unavailable catalog matches and an unresolved
named-restaurant injection fixture. The menu regression separately checks
that the supplied R007 listing cannot expose its description as tool output.
See [case-level results](conversation-results.json) for details.

See `ARCHITECTURE.md` and `BUILD_LOG.md`.

## Current status

Genie and external clients share checkout through the official MCP SDK. Open
`/app`, search, choose a dish, review and confirm, then track the simulated
order. Run `npm test` for the local cross-client restart test or `npm run smoke`
against a running service. A Render redeploy rehearsal recovered an existing
order and its original session from Neon. Broader conversational coverage
remains open.

## Bonus flows

- **Voice:** Open Voice and recommendations, choose English (India) or Hindi,
  dictate and review the editable transcript before pressing Send.
  Spoken replies are opt-in. Browser support and microphone permission vary.
- **Hinglish:** Try `mujhe do dosa 600 ke andar, moongfali mat daalna`.
  After adding a dish, try `teen kar do`.
- **Groups:** Create a shared cart, open the invite in a second session,
  join and add dishes. The host refreshes the shared cart and checks out.
  Checkout closes the invite. Each cart uses one restaurant.
- **Suggestions:** Uses India local time with optional city-level weather.
  If weather is unavailable, time-based suggestions still work.
  Weather data by [Open-Meteo](https://open-meteo.com/).

## Reviewer access and AI usage

The live app opens in guest mode. Use the account panel to create a demo
account to edit the delivery address, diet, allergens and default budget.
For an independent MCP client, send a JSON profile to `POST /api/eval/token` and use the returned
token as `Authorization: Bearer <token>` to `/mcp`. The deployment uses
simulated orders and requires no payment information.

Codex assisted with implementation, code review, documentation and
verification. Luna, Sol and Astra were used during development, including
early specialist analyses of the rubric, architecture and UX. The deployed
Genie uses deterministic rules and makes no model API calls.
# Café entry

The site root opens a photographic café welcome screen. Sign in or continue
as a guest. The direct ordering route remains `/app` for shared carts and
demonstrations. Food photographs reveal regional notes on hover or keyboard
focus, and open a sourced story on tap or click.

The heritage hall illustration is used across the ordering page. The four
food images are real photographs with authors, licenses and changes listed at
`/credits` and in `web/photo-credits.json`. The source script requires Python,
requests and Pillow. Food notes link to the Ministry of Tourism's Incredible
India guides.

