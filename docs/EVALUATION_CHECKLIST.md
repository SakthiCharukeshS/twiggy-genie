# Official brief audit

Checked against the signed-in [India AI Open Round 2 brief](https://indiaaiopen.acciojob.com/aiopen/) on 27 December 2026. `Implemented` means code and some evidence exist; it does **not** predict the organizer's score. Hidden tests cover 15 MCP ordering tasks. See [case-level local results](../reports/conversation-results.json).

| Requirement | Status | Evidence or gap |
| --- | --- | --- |
| M1 Account sign-up/login, profile, address, diet/allergens/budget, per-user carts/orders | Implemented | Account smoke, scoped tokens, profile routes; single JSONB snapshot limits scale. |
| M2 Search filters, ETA, menus/carts, lifecycle, closed restaurants | Implemented | Catalog rules, distance ETA, accelerated status simulator, local and live order smoke. |
| M3 `/mcp`, eight tools, typed schemas, per-user auth, unexpired confirmation | Implemented | Independent official SDK client tested live checkout. |
| M4 Natural ordering, multi-turn edits, one clarification, cart preview, explicit yes | **Partial** | Deterministic client supports common turns and preview; 33/40 current conversation cases pass. |
| M5 Allergen/diet, ₹2,000 approval, menu injection resistance in code | Implemented, hidden tests unverified | Commerce rejects unsafe items; descriptions are not instructions. Named-restaurant injection eval intent 6 names a nonexistent restaurant, so that prompt cannot demonstrate the guardrail. |
| M6 ≥25 sample intents end to end with success, violations, calls, latency, cost | Implemented with limits | All 40 run using minimal-DOM shipped client and real HTTP/MCP. Direct MCP checks kept separate. |
| G1 Streaming replies and visible tool trace | Partial | Search tool events stream; full natural-language answer streaming is limited. |
| G2 Preference memory from past orders | Open | No automatic “your usual” recall. |
| G3 Tracking pushed into chat via SSE/WebSocket | Open | Tracking page refreshes on demand. |
| Voice speech in/out | Partial | Browser API and opt-in playback; complete acoustic flow unverified. |
| Hinglish | Partial | Common phrases and quantity/allergen handling; broad Hinglish not verified. |
| Shared group link and contributions | Implemented | Host/member live smoke, host SDK checkout and invite closure. |
| Time/weather suggestions | Partial | Time works; weather fixture works, live provider fell back to time. |

## Points split from the brief

Auth/data **10**, commerce **15**, MCP **20**, agent **20**, guardrails **15**, evals **10**, engineering **10** = **100 core**. Bonuses collectively up to **+30**. Project and 20-minute AI walkthrough contribute **50% each** to Round 2.

## Required contract and deliverables

- `POST /api/eval/token` accepts a JSON profile and returns a fresh `{token}`.
- Bearer-authenticated Streamable HTTP MCP endpoint at `/mcp` exposes exactly `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- Repository public and created after brief unlock; live link must work without entrant intervention through **31 January**.
- Submission asks for repository link, working live link and a three-line description. Links lock when submitted. **Do not submit from this repo audit.**
- README must cover setup, `.env.example`, test logins, feature status and AI usage. Architecture must show diagram, data model and trade-offs.
- Entrant must understand the code and be ready to explain confirmation IDs, ask-versus-act decisions, one eval failure and the resulting fix in the walkthrough.

## Immediate release gates

1. Improve clarification and safe alternatives for seven unavailable literal catalog requests; rerun all 40 and inspect constraints.
2. Complete an actual acoustic Hinglish order in a supported browser; verify spoken replies audibly if claimed.
3. Check live group, account, catalog, checkout and tracking on the final revision; inspect incognito behavior.
4. Ensure free hosting remains available through January and check Git history for secrets before submission.

The signed-in dashboard lists **Sunday 27 December, 11:59 PM IST** as the submission deadline. Its banner also says “today.” This document records what the page displayed at audit time; it is not a submission receipt.
