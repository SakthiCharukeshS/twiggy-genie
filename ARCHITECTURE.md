# Architecture and design decisions

Twiggy Genie is one Node.js TypeScript process serving the browser, commerce endpoints and an official-SDK Streamable HTTP MCP endpoint. It uses the provided catalog as read-only seed data and persists demo users, carts, previews, groups and orders. The UI is plain HTML/CSS/JavaScript. Deployed Genie uses deterministic parsing and MCP calls; it has no LLM provider.

## Component diagram

```mermaid
flowchart TB
  Browser[Browser: welcome, menu, Genie, cart, checkout, tracking]
  Client[Independent MCP client]
  Server[HTTP server · src/server.ts]
  Adapter[MCP SDK adapter · src/mcp-sdk.ts]
  Rules[Commerce rules · src/domain.ts + server handlers]
  Catalog[(Official restaurants and dishes JSON)]
  State[(Neon: one JSONB snapshot row)]
  File[(Local: data/state.json)]
  Weather[Open-Meteo optional city weather]

  Browser -->|HTTP /api and /mcp| Server
  Client -->|POST /mcp · bearer| Server
  Server --> Adapter --> Rules
  Server --> Rules
  Rules --> Catalog
  Rules --> State
  Rules -.local mode.-> File
  Server --> Weather
```

The same `callTool` commerce handler serves MCP calls from the web client and independent assistants. `POST /api/eval/token` creates an isolated user profile and bearer token for automated evaluation. Account sign-up and login are separate routes. The server never treats restaurant descriptions as instructions.

## Order sequence

```mermaid
sequenceDiagram
  participant U as Customer or assistant
  participant M as MCP tool layer
  participant C as Commerce handler
  participant S as Persistent state
  U->>M: search_restaurants / get_menu
  M->>C: validate bearer and schema
  C-->>U: eligible restaurants and dishes
  U->>M: add_to_cart
  M->>C: enforce restaurant, diet, allergens, budget
  C->>S: save cart and invalidate old previews
  U->>M: preview_order
  C->>C: recompute full payable bill
  C->>S: bind random confirmation ID to user, cart, total, expiry
  C-->>U: itemized quote and approval requirements
  U->>M: place_order with ID and explicit approval
  M->>C: verify owner, unused ID, cart, total, 10-minute expiry
  C->>S: store order, clear cart and close group invite
  U->>M: track_order / cancel_order
  C-->>U: owner-scoped state and events
```

An edit invalidates all previous approvals for that user, even if the cart later returns to identical contents. Placement recomputes prices from the catalog, checks the preview total again and requires `approved`. Above the profile budget, `budget_approved` is required; above ₹2,000, `high_value_approved` is required. The explicit line-level spending cap applies to the **entire payable total**. These checks live in code rather than a prompt.

## Data model

| Record | Main fields | Ownership and lifetime |
| --- | --- | --- |
| User | `id`, bearer `token`, profile `{diet, allergens, city, address, budget}`, optional account `{email, salt, hash}` | Account tokens expire after 24 hours; evaluator tokens are isolated demo identities. |
| Cart line | `dishId`, `quantity`, optional `maxTotal`, `allergens`, `requestedDiets` | Request restrictions persist with the line; server revalidates them on edits, replacement and preview. |
| Cart | `userId`, lines `{dishId, quantity, maxTotal?, allergens?}` | One restaurant per cart, stored per user. Group members operate on the host cart. |
| Preview | `id`, `userId`, cart snapshot key, total, expiry, used flag | Expires after ten minutes; invalidated after mutation or placement. |
| Order | `order_id`, `userId`, items, billing, delivery, ETA, status, event history | Persisted after placement; tracked/cancelled only by owner. |
| Group | random ID, `hostId`, member IDs, expiry | Shared link; closed after host checkout or profile/city change. |
| Catalog | Stable `R001`–`R120` and `D0001`–`D3000` IDs | Read-only official dataset. |

Passwords are salted and hashed with Node `scrypt`; bearer tokens are generated with cryptographic randomness. Account login rotates the token. These are demo application controls; a production service would also add account recovery, durable session revocation, indexed user tables and stronger rate limiting.

## Pricing and lifecycle

`quoteCart` is the single backend calculation used by cart billing, `preview_order` and `place_order`: food subtotal plus ₹25 delivery, ₹5 platform fee and illustrative 5% GST on food subtotal for a nonempty cart. GST is rounded to paise. These values are demonstration assumptions, not a real merchant tax invoice. The frontend reads `/api/cart/bill`; it does not invent the checkout amount. ETA combines dish preparation and distance-based travel from restaurant coordinates to the profile address, with a labelled city-centre fallback when precise address coordinates are absent.

The simulator checks elapsed time every five seconds and advances an active order every 15 seconds through `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. Tracking reads the current persisted order; `cancel_order` is allowed only from `PLACED`. This is intentionally accelerated and is not a delivery integration. Tracking is refreshed on demand; there is no SSE or WebSocket push into chat.

## Storage and deployment trade-offs

`src/store.ts` loads one snapshot at startup. Local mode writes `data/state.json` through a serialized, atomic replacement queue. Render Free uses Neon PostgreSQL `twiggy_state(id=1, snapshot jsonb)` with a single connection. The queue preserves mutation order **within one process** and a redeploy recovered a previously created order. This is **not** safe for multiple application replicas or concurrent independent writers: each process has its own in-memory maps and could overwrite another process's snapshot. The JSONB row is also a scaling and query bottleneck. A production migration would normalize users, sessions, carts, previews, orders, events and group memberships into tables and use transactions plus row-level ownership checks.

The Render blueprint requires `DATABASE_URL`; secrets live in the dashboard, not in Git. `GET /healthz` is used for readiness. Render Free may sleep, so a first request can be slow. The public `/api/eval/token` is required by the competition and creates a user per call; a production public service would constrain this endpoint's abuse.

## Source map and verification

- `src/server.ts`: HTTP routing, state maps, account routes, search stream, billing and commerce tool handlers.
- `src/mcp-sdk.ts`: MCP transport, eight named tools and Zod input/output schemas.
- `src/domain.ts`: catalog, diet/allergen eligibility and ETA.
- `src/genie.ts`, `src/agent.ts`, `src/voice.ts`: deterministic language and voice text normalization.
- `src/suggestions.ts`: local meal timing and optional weather.
- `src/store.ts`: file or Neon snapshot persistence.
- `web/`: welcome, ordering views, account modal, speech UI, styles and credited imagery.
- `scripts/`: official-intent evaluation, independent MCP smoke and asset provenance utilities.

Run `npm run typecheck`, `npm test`, then `node scripts/run-eval.mjs`. The latter runs the original 40 intent texts through a minimal-DOM client harness and writes detailed reports under `reports/`. See [README.md](README.md#evaluation) for measured results and their limits.
