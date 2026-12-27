# Twiggy Genie build log

## Conversational cart edits

Added quantity changes and item removal through the authenticated MCP tool
`set_cart_quantity`. Genie accepts a quantity edit for a single-item cart
and requests an item ID when several items are present. Checkout cancellation
clears the local preview. Search now applies dish keywords before limiting
results. The server still validates the preview against the current cart.

TypeScript and all 11 existing tests passed. The 40-case search evaluation
still recorded 20 cases without detected issues. Multi-turn conversation
coverage and real model usage remain unmeasured.

## Genie search evaluation

Added a shared text-search endpoint and a separate evaluation report.
The browser sends user text to this endpoint. The service extracts a price
limit and keywords and applies profile restrictions through commerce search.
The 40-case run recorded 20 cases without detected issues. Dialogue, exact
food matching and high-value approvals need further implementation and testing.
The deterministic parser has no model usage to measure.

## 2026-12-25 — shared checkout integration

The previous SDK entrypoint kept separate carts and generated independent receipts. Both start commands now run one HTTP service. The browser negotiates MCP and reads the server cart on refresh. A real SDK client and the served browser module completed one checkout together in the integration suite. The test also verifies rejected confirmations, user isolation, and tracking and cancellation across restarts. See ARCHITECTURE.md for the request flow and storage limits.

## 2026-12-24 — foundation

- Changed: Added a TypeScript foundation and official dataset contract.
- Why: The scoring-critical path is deterministic commerce and MCP safety.
- Verified: Dataset contains 120 restaurants, 3,000 dishes, and 40 intents.
- Learned: Restaurant descriptions are untrusted data and must never become instructions.

## 2026-12-24 — safe checkout slice

- Changed: Added expiring, user-bound, cart-bound preview confirmations and order ownership checks.
- Why: Direct MCP callers must not bypass checkout approval or place duplicate/stale orders.
- Verified: TypeScript compilation and domain guardrail tests.
- Learned: Structured server checks are the safety boundary; chat wording is not.

## 2026-12-24 — first product surface

- Changed: Added a responsive warm Indian café landing surface at `/`.
- Why: The product needs a recognizable, calm entry point while the functional ordering UI is built.
- Verified: TypeScript compilation and repository tests.
- Learned: Visual personality should remain subordinate to trust signals and checkout clarity.

## 2026-12-24 — durable state foundation

- Changed: Added atomic JSON persistence for evaluator users, carts, previews, and orders.
- Why: The commerce state must survive a restart before we move to a hosted database.
- Verified: TypeScript compilation; writes use a temporary file and atomic rename.
- Learned: Persistence is isolated behind a store module so PostgreSQL can replace it later.

## 2026-12-24 — order lifecycle and smoke contract

- Changed: Added persisted order progression and a public HTTP/MCP smoke script.
- Why: Judges need order tracking to remain meaningful after checkout and the public contract needs repeatable verification.
- Verified: Typecheck and unit tests; smoke script is ready for a running service.
- Learned: Time-based simulation can remain deterministic without a separate worker for the first deployment.

## 2026-12-24 — Genie client checkpoint

- Changed: Added `/app`, a responsive Genie client with catalogue search, visible tool progress, and live cart updates through `/mcp`.
- Why: The product must demonstrate that Genie uses the same tool contract as external assistants.
- Verified: TypeScript compilation and unit tests.
- Learned: The UI deliberately renders structured tool results; later model integration should not own safety decisions.

## 2026-12-24 — typed agent boundary

- Changed: Added a provider-neutral intent parser for quantities, Hinglish dietary phrases, allergens, budget, city, and clarification decisions.
- Why: Models should propose typed actions; commerce code remains the authority for safety and checkout.
- Verified: Parser tests cover Hinglish constraints, ambiguity, and instruction-like text.
- Learned: A small deterministic boundary reduces model coupling and makes failures reproducible.

## 2026-12-24 — voice contract

- Changed: Added a provider-neutral voice transcript contract and normalization test.
- Why: Browser speech, hosted speech APIs, and future regional-language providers should feed one safe agent boundary.
- Verified: Full TypeScript test suite and typecheck.
- Learned: Voice is an input adapter; it does not get authority to place orders.

## 2026-12-24 — contextual and group primitives

- Changed: Added time/weather-aware suggestion ranking and expiring group-order invite primitives.
- Why: Bonus features need backend contracts before UI polish.
- Verified: Full test suite and typecheck.
- Learned: Bonus features remain safe when they produce suggestions or scoped membership, while checkout stays centralized.

## 2026-12-25 — durable timeline checkpoint

- Changed: Group members now persist as user IDs, and every simulated order status transition appends a durable event.
- Why: Tracking should be inspectable and restart-safe rather than returning a fabricated current status.
- Verified: Full test suite and typecheck.
- Learned: Event history makes both UX updates and walkthrough evidence much clearer.

## 2026-12-25 — official MCP SDK checkpoint

- Changed: Added an SDK-backed Streamable HTTP MCP service with bearer auth, typed schemas, and all eight mandatory tools.
- Why: External clients must discover and call a real MCP server rather than a JSON-RPC imitation.
- Verified: TypeScript compilation and unit tests.
- Learned: The SDK transport is isolated so commerce logic can migrate behind it without changing tool names.
## 2026-12-25 — restaurant voice handoff checkpoint

- Changed: Added a clear voice or typing entry from discovery and every restaurant menu.
- Changed: Natural requests such as “add masala dosa to my cart” now search the selected restaurant first and require explicit dish selection before mutation.
- Changed: Restaurant menus display the active diet and allergen preferences, disable unsafe add actions, and link to the Delivery page for edits.
- Changed: Added a small animated café waiter asset for listening and successful add feedback.
- Verified: 17 local tests and TypeScript typecheck pass; live selected-hotel search explains a blocked non-vegetarian request without changing the cart.

