# Build checkpoints

This is the current state, not a claim that the whole competition project is finished. The [official audit](EVALUATION_CHECKLIST.md) separates mandatory, good-to-have and bonus items. Historical work is in [BUILD_LOG.md](BUILD_LOG.md).

| Checkpoint | State | Verified outcome | Remaining work |
| --- | --- | --- | --- |
| 1. Commerce guardrails | Implemented | Server checks saved and request-level diet, allergens, closed status, one restaurant, payable spending cap and stale preview; tests pass. | Broader hidden-style boundary checks. |
| 2. Profiles and discovery | Implemented | Account login, address/diet/allergens/budget edit, city/catalog/restaurant routes; live account smoke was exercised. | Production-grade session/rate controls and full responsive audit. |
| 3. MCP contract | Implemented | Eight typed tools, bearer isolation, independent client checkout live, confirmation enforced. | Recheck final deployment after any backend change. |
| 4. Genie ordering UI | **Partial** | Multi-turn named or numbered item selection, restaurant-scoped voice/menu search, visible tool calls, grouped dish variants, typed transcript correction, side cart, preview and tracking; natural “add this to my cart” phrasing now searches the selected menu. Full local conversation eval 33/40. | Better safe alternatives for unavailable prompts and verify all voice-to-order steps. |
| 5. Evals and release | **Ready with documented limits** | 40 official intents rerun; direct 40/40, conversation 33/40, zero observed constraint violations; 17/17 local tests and typecheck pass; Render/Neon restart rehearsal done earlier. | Human acoustic voice rehearsal and final entrant submission remain. |
| 6. Bonuses and theme | **Partial** | Café theme, restaurant voice entry, animated waiter feedback, group carts, time suggestions and limited Hinglish/voice controls shipped. Press-to-order adapter test covers pause, stop and automatic submission. | Acoustic voice and weather live success unverified; no dedicated cricket integration. |

## 27 December checkpoint

- `npm run typecheck`: passed.
- `npm test`: 17/17 passed.
- `node scripts/run-eval.mjs`: 3-case smoke passed; direct MCP 40/40; search-only 20/40; shipped-client conversation **33/40** with 16 tracked orders, 0 observed violations, 4.375 average tool calls and 81 ms local mean latency. Deterministic model API cost $0. See [reports](../reports/conversation-results.json).
- The seven remaining literal failures have zero matches in the [official seed catalog](../reports/catalog-feasibility.json) under their constraints. The client gives an explanatory refusal. This checkpoint is therefore **not closed**.
- The latest voice checkpoint adds a restaurant menu entry point, typed transcript correction, natural add phrasing, saved preference visibility, blocked menu actions and waiter feedback. Local regression and typecheck pass after this change.
- Live revision `e4fe316` verified a ₹315.60 browser quote, placement, empty cart and tracking; independent MCP checkout placed a ₹330.30 demo order. Account and group/Hinglish/suggestion smoke passed on the same revision. Live weather was unavailable and fell back to time.
- Submission has **not** been performed.

## Release recommendation

The repository, live link, MCP endpoint, required features, test reports and README deliverables are ready for submission. The remaining gaps are bonus or walkthrough risks: broad natural-language coverage is not perfect, acoustic Hinglish speech has not been fully rehearsed through checkout, live weather may fall back to time, and there is no real payment gateway. These are disclosed in the README and checklist. Do not describe simulated checkout as real payment.
