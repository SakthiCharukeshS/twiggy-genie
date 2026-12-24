# Evaluation checklist

## Core contract

- [ ] `POST /api/eval/token` creates a fresh isolated user.
- [ ] `/mcp` uses bearer authentication and exposes the eight required tools.
- [ ] Dataset IDs remain unchanged (`R001`, `D0001`).
- [ ] Diet, allergen, budget, open-hours, ETA, confirmation, and ownership checks are server-side.
- [ ] At least 25 supplied intents run end to end.

## Known implementation status

- [x] Dataset and stable IDs loaded.
- [x] Basic bearer token isolation.
- [x] Allergy/diet/open-restaurant checks at cart mutation.
- [x] Cart-bound expiring previews and explicit placement approval.
- [x] Official MCP SDK Streamable HTTP transport verified locally with an independent SDK client.
- [ ] Durable persistence and order simulator.
- [ ] Genie chat, streaming tool trace, and live cart UI.
- [x] Contextual suggestion and group-order tool primitives.

## Required MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
