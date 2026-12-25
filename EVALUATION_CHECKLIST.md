# Evaluation checklist

## Core contract

- [x] `POST /api/eval/token` creates a fresh isolated user.
- [x] `/mcp` uses bearer authentication and exposes the eight required tools with typed outputs.
- [x] Dataset IDs remain unchanged (`R001`, `D0001`).
- [x] Diet, allergen, budget, catalog open status, ETA, confirmation, and ownership checks are server-side.
- [x] All 40 supplied intents ran through Genie. See [individual results](conversation-results.json).

## Known implementation status

- [x] Dataset and stable IDs loaded.
- [x] Basic bearer token isolation.
- [x] Allergy/diet/open-restaurant checks at cart mutation.
- [x] Cart-bound expiring previews and explicit placement approval.
- [x] Official MCP SDK Streamable HTTP transport verified locally with an independent SDK client.
- [x] Durable persistence and order simulator. An existing order survived a Render redeploy.
- [x] Genie chat, streamed search tool events, and live cart UI.
- [x] Public Chrome Incognito guest rehearsal. Search, ₹286 quote, explicit approval, empty cart and tracking passed.
- [x] Shared cart through invite, host checkout, Hinglish, and local-time meal suggestions verified live.

## Known limits before release

- Genie uses deterministic intent and follow-up rules. The local run passed
  34/40 case checks. Unsupported requests and catalog gaps are listed in the report.
- Open status uses the supplied catalog flag. ETA is a demo estimate.
- Tracking advances on the backend and is refreshed on demand in Genie.
  Preference memory and push tracking are good-to-have features still open.
- Optional voice depends on browser speech support. A user supplied a real
  transcript, and browser playback completion was observed. Audible playback
  was not independently captured. Live weather was unavailable and fell back to time.

## Required MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
