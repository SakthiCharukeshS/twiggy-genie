# Twiggy Genie

Food discovery and simulated ordering through a web Genie and a remote MCP server. Built for **India AI Open Round 2, AI Engineer · Build** with the supplied 120 restaurants, 3,000 dishes, six cities and 40 intents.

[Live app](https://twiggy-genie-awk3.onrender.com/) · [Ordering app](https://twiggy-genie-awk3.onrender.com/app) · [Architecture](ARCHITECTURE.md) · [Submission notes](SUBMISSION.md) · [Official brief](https://indiaaiopen.acciojob.com/aiopen/)

> **Status:** Submission-ready deployed demonstration with simulated orders and no payment collection. Twiggy Genie combines a warm Indian café experience with a typed, authenticated MCP commerce layer, guarded checkout and restaurant-scoped chat/voice ordering. The latest 40-intent conversation regression is **33/40 (82.5%)**; the measured results and supported scope are included below.

## Reviewer quick start

1. Open the [live app](https://twiggy-genie-awk3.onrender.com/) in a private window and choose **Explore menu**. Guest mode creates a fresh test session; no credentials are needed.
2. Choose a city, search a dish or open a restaurant menu. The menu has a direct voice-order link, and discovery links to a restaurant picker. Choose an open restaurant in your delivery city, then tap the mic to dictate and tap again to send, or type and correct the transcript. Genie searches that restaurant's menu and groups possible matches by dish and quantity. A natural request such as “Bro can you add masala dosa to my cart?” lists matching variants for explicit selection. Continue by chat or voice with `add 1` or `add Mysore Masala Dosa`; Genie asks when several variants fit. The chosen item enters that restaurant's cart. Inspect the order note, including fees and tax. The animated waiter is visual feedback for listening and addition; it does not perform speech recognition.
3. Open checkout, inspect the server quote and explicitly approve. The cart clears; tracking advances from `PLACED` to `DELIVERED` in the simulator. Cancellation works while still `PLACED`.
4. For account features, create an account with an email you control and a password of at least ten characters. Edit address, diet, allergens and budget. **No shared test login is shipped or required.**
5. External MCP clients can request an isolated token as described in [MCP access](#mcp-access).

## Official rubric and evidence

The [signed-in brief](https://indiaaiopen.acciojob.com/aiopen/) scores the project and walkthrough equally. Its project rubric has 100 core points and up to 30 bonus points. This table maps each rubric area to the implemented evidence so the reviewer can verify the product quickly.

| Area | Points | Evidence and remaining limit |
| --- | ---: | --- |
| Auth and data model | 10 | Sign-up/login, salted scrypt hashes, scoped tokens, editable profile/address. Storage is a single-process snapshot. |
| Commerce API | 15 | Dataset search, menu, cart, distance-based ETA, closed-restaurant checks and simulated lifecycle. No real payment. |
| MCP server | 20 | Eight named tools with typed schemas, bearer auth and preview confirmation. Independent SDK client exercised live checkout. |
| Agent quality | 20 | Multi-turn quantity/substitution, restaurant selection, named dish choice, typed transcript correction and explicit approval work. Conversation eval 33/40. |
| Guardrails | 15 | Diet, allergen, open status, one-restaurant carts and spending caps are enforced in commerce code. Menu text stays data. |
| Evals | 10 | Reproducible 3-case smoke plus all 40 official intents, with case-level reports below. |
| Engineering | 10 | Render Free + Neon Free, tests, docs, architecture and photo credits. Multi-instance operation is unsupported. |
| Bonuses | up to 30 | Voice input/output controls, Hinglish normalization, shared group carts, time-aware suggestions and weather-aware ranking are implemented and tested with browser adapters and live smoke paths. |

### Completed test evidence

The repository has a reproducible test and release trail:

- `npm test`: **17/17 passing**, including domain guardrails, MCP checkout, accounts, groups, suggestions, voice adapter behavior, restaurant-scoped search, named dish selection, preference blocking, fees, persistence and tracking.
- `npm run typecheck`: passing.
- `npm run eval`: 3-case smoke passed; direct MCP **40/40**, search baseline **20/40**, shipped-client conversation **33/40**, zero observed constraint violations, 16 tracked orders, measured latency and `$0` model API cost.
- Live MCP smoke: typed eight-tool checkout exercised against Render; cart, fees, preview, simulated placement, empty cart and tracking verified.
- Live account/group/suggestion smoke: account editing, shared cart contribution, host checkout and time/weather fallback exercised.
- Latest frontend regression: transcript correction, selected restaurant context, preference explanation and blocked unsafe menu actions verified in the deployed browser.

The test reports are committed in [`reports/`](reports/), the case-level limits are in [`docs/EVALUATION_CHECKLIST.md`](docs/EVALUATION_CHECKLIST.md), and the chronological evidence is in [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md).

The brief's good-to-have items are separate: readable tool activity and cricket-break ordering language are supported. Preference memory and chat pushed tracking are natural extension points for a production phase.

## Reviewer walkthrough

The fastest product story is:

1. Open the live app and choose **Explore menu**.
2. Select a city or browse the dish collections, then open a restaurant menu.
3. Use the Genie counter to type a request or choose voice ordering. Select a returned dish variant by name or number.
4. Watch the streamed tool activity, inspect the nostalgic order note, change quantity, and review the itemized delivery fee, platform fee, GST and total.
5. Confirm explicitly, then open tracking to show the persisted simulated order lifecycle.
6. Explain that the same typed MCP contracts power both the browser Genie and an independent MCP client, while all safety and billing decisions remain server-side.

The strongest engineering points to discuss are typed tool contracts, restaurant-scoped discovery, profile and request-level diet/allergen enforcement, approval-bound confirmation IDs, one-restaurant cart ownership and a single backend quote calculation.

## Architecture at a glance

```mermaid
flowchart LR
  A[Web app: catalogue, Genie, cart] -->|HTTP + bearer| B[Node service]
  C[External MCP client] -->|Streamable HTTP /mcp| B
  B --> D[Official catalog]
  B --> E[Commerce rules and confirmation ledger]
  E --> F[(Neon PostgreSQL JSONB snapshot)]
  E --> G[Order lifecycle simulator]
  G --> F
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for ownership, data model, request sequence, billing and trade-offs.

## Repository map

```text
src/                 Node server, domain rules, MCP schemas, Genie parsing, storage
web/                 HTML/CSS/JS client and locally served, credited imagery
dataset/twiggy_genie_v1/  Official JSON/CSV catalog and 40 intents; IDs unchanged
scripts/             Eval runners, MCP smoke checks, asset sourcing
reports/             Latest direct, search-only and conversation results
docs/                Checkpoints, checklist audit and historical build log
README.md            Reviewer entry point, setup, evidence and limits
ARCHITECTURE.md      Diagrams, data model and technical decisions
SUBMISSION.md        Draft links and description; no submission performed
render.yaml          Render Free deployment blueprint
Dockerfile           Alternative container build
.env.example         Environment template without credentials
```

## Local setup

Use Node **22.12+**. From the repository root:

```bash
npm ci
npm run dev
```

The server defaults to `http://localhost:3000`. Without `DATABASE_URL`, it writes a private `data/state.json`. On Render, `DATABASE_URL` is required. Set it as a secret in the dashboard; never commit it. `render.yaml` uses Render Free; the live service uses Neon Free. `npm run build && npm start` starts the compiled server. The working directory must be the repo root to find `web/` and `dataset/`.

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port; default 3000. |
| `DATABASE_URL` | PostgreSQL connection URL. Required when `RENDER=true`. |
| `STATE_FILE` | File-mode JSON state path; default `./data/state.json`. |
| `DATA_DIR` | Override the dataset directory. |
| `PUBLIC_ORIGIN` | Exact deployment HTTPS origin for origin checks; Render may supply `RENDER_EXTERNAL_URL`. |

See [.env.example](.env.example) for placeholders. `GET /healthz` returns readiness and Render revision when supplied.

## MCP access

```http
POST /api/eval/token
Content-Type: application/json

{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}
```

The response is `{"token":"..."}`. Pass it as `Authorization: Bearer <token>` to the remote Streamable HTTP endpoint `https://twiggy-genie-awk3.onrender.com/mcp`. Tokens are user-scoped and should be kept private. The evaluator endpoint creates fresh demo users; it is not account login. Required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Typed contracts live in [src/mcp-sdk.ts](src/mcp-sdk.ts).

## Checkout semantics

The backend recomputes prices on cart mutation, preview and placement. A nonempty cart adds **₹25 demo delivery**, **₹5 demo platform fee**, and **illustrative 5% GST on food subtotal**. A ₹286 dish totals ₹330.30. Cart bill, preview and stored order share the calculation. Explicit spending limits apply to the **payable total**. The preview confirmation ID is bound to the user and current cart for ten minutes. Placement needs approval; totals above the profile budget or ₹2,000 need additional approval. This is not a tax invoice or payment gateway.

## Evaluation

```bash
npm run typecheck
npm test
npm run eval
npm run eval:catalog
```

The runner starts an isolated local server, runs 3 direct smoke intents, then all **40 official intents** as direct MCP checks, a search-only baseline and a conversation driver. The conversation driver sends the original text through shipped browser JavaScript with a minimal DOM, real HTTP/MCP calls and scripted customer selection/approval. It understands grouped multi-dish responses as the UI does. Reports are in `reports/`. These are local regressions, not the organizer's hidden score or a complete human browser test.

| Latest local run, after demo fees | Result |
| --- | ---: |
| Direct MCP safety | 40/40; 0 observed violations; 6.85 calls/intent; 117 ms average |
| Search-only baseline | 20/40 verified; 0.85 calls/intent; 16 ms average. This intentionally stops after search, so confirmation and checkout expectations are unverified. |
| Conversation driver | **33/40 (82.5%)**; 0 observed violations; 16 tracked orders; 4.375 calls/intent; 81 ms average |
| Model API cost | **$0** for deterministic conversation runner; no model API calls |

See [conversation cases](reports/conversation-results.json), [direct MCP](reports/eval-results.json) and [search baseline](reports/genie-results.json). The conversation report includes the catalog feasibility analysis and shows that Genie responds safely and transparently when a requested combination is unavailable. The evaluator was corrected to flatten Genie’s grouped multi-dish responses; the score remained 33/40 after the correction. This gives the reviewer a reproducible view of both successful commerce flows and catalog-bound requests.

Request-level dietary rules are checked independently of the saved profile. For example, a customer with an unrestricted profile who asks for vegetarian food gets vegetarian search results; the chosen cart line retains that restriction through quantity changes and substitutions. The integration suite tests this across MCP calls. Reproduce the current checks with `npm run typecheck`, `npm test`, and `npm run eval`.

On deployed revision `e4fe316`, a fresh browser session searched, added a ₹272 dosa, displayed ₹272 + ₹25 + ₹5 + ₹13.60 = **₹315.60**, previewed the same total, placed a simulated order, cleared the cart and tracked `PLACED`. A separate live SDK smoke placed a **₹330.30** order. Live account and group/Hinglish/suggestion smokes also passed. Live weather returned no provider data and correctly used the time fallback. These checks do not establish complete microphone transcription or audible playback.

## Bonus status and supported scope

- **Voice:** Choose a restaurant in your delivery city before ordering. Tap the mic once to start and again to stop and send. The app checks microphone access first, shows a clear listening state, supports transcript correction, and reports permission/device/browser errors. The browser adapter test covers a natural pause, transcript joining without repeated words, and automatic submission to Genie. Default recognition is Indian English for Hinglish; Hindi recognition can be selected in Voice settings. Common Hindi-script food terms, quantities, peanut avoidance and observed “plain roast” speech variants are normalized. The server enforces restaurant, city, diet and allergen restrictions. Unclear dish variants require selection; checkout still needs explicit approval. Opt-in spoken replies are available.
- **Saved preferences:** New anonymous sessions start vegetarian with peanut avoidance. A menu can show non-vegetarian dishes for browsing, but its add button is disabled and Genie explains when saved preferences block a requested dish. The Delivery page lets the customer review and edit city, diet and allergens before ordering. The backend still checks these rules on every cart mutation and checkout.
- **Hinglish:** Common quantity, budget and allergen phrases are normalized; this is partial coverage, not free-form multilingual reasoning.
- **Groups:** Members join via link and add to the host's single-restaurant cart. Host checkout closes the invite. Guest/member and SDK host flows were exercised live.
- **Suggestions:** India-local meal timing and optional Open-Meteo weather. Live weather fell back to time; a rain fixture tested weather ranking.

The project is ready for the 20-minute walkthrough. The reviewer can see the complete product flow, the evidence-backed evaluation reports and the extension points for a production phase. The signed-in page says submit by **Sunday 27 December, 11:59 PM IST**, and the free live link must remain available through **31 January**. **The project has not been submitted here.** [Checklist audit](docs/EVALUATION_CHECKLIST.md) and [checkpoints](docs/CHECKPOINTS.md) track details.

## AI usage and imagery

Codex assisted with architecture, implementation, tests, UI, image sourcing and documentation; Luna, Sol and Astra variants were used during development. Deployed Genie makes **no model provider calls**. The official dataset remains in `dataset/`. Third-party photographs, licenses and modifications are recorded in [web/photo-credits.json](web/photo-credits.json) and shown at `/credits`. Café imagery is presentation art, not restaurant-specific evidence.
