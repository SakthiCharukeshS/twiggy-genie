# How checkout works

Run one Node process with `npm run dev`. It serves the Genie page, issues evaluator tokens and accepts MCP requests. The `dev:sdk` command starts the same application.

```text
Genie browser client ──────┐
                          ├─ /mcp → bearer lookup → SDK validation → commerce handler
External MCP client ───────┘                                            ↓
                                                          data/state.json
```

## Identity and lifetime

The token endpoint creates a user and an empty cart. The browser retains its token in session storage for the lifetime of its tab. The HTTP handler resolves the token before constructing the SDK tool callbacks. Each callback captures that user. A fresh transport per request allows a reconnecting client to continue using the cart associated with its token.

## From preview to receipt

1. Adding a dish checks the restaurant's availability, diet, allergens and the restaurant already represented in the cart.
2. Preview calculates the amount from catalogue prices. The server issues a random confirmation ID and records its owner, cart contents, total and ten-minute expiry.
3. Placement checks that record against the current cart and requires explicit approval. Totals above the profile budget or ₹2,000 require the corresponding additional approval. Genie displays those prompts. External assistants are responsible for collecting assent before sending the flags.
4. A successful placement consumes the owner's outstanding previews, snapshots the items and clears the cart. Clearing all previews prevents another preview for the same basket being used after a reorder.
5. Tracking looks up both the order and its owner. Cancellation while placed appends a timestamped event. The simulator advances active orders based on elapsed time.

## Storage and operations

The service captures a snapshot at each save and queues writes so concurrent requests cannot rename the same temporary file out of order. Atomic replacement keeps a previous complete file available during a write. A missing state file initializes a new store. Invalid JSON or a read permission error stops startup for investigation.

File storage is used for local development. Render Free uses Neon PostgreSQL
through `DATABASE_URL`. The server loads one JSONB snapshot at startup and
serializes atomic updates to that row. Run one application instance against
the row because in-memory mutations are coordinated within a process.
Protect the state and connection string. The browser starts with a Bengaluru
vegetarian demo profile and a peanut exclusion.

## Rehearsing the walkthrough

Run `npm test`. The checkout integration test starts its own HTTP service and state file. It adds a dish from an SDK client, rejects invented and stale confirmations, completes checkout through the served browser JavaScript, then restarts twice to inspect ownership, tracking and cancellation. The test supplies a minimal DOM and session storage. Visual layout and browser permissions need separate browser testing.
