# Round 2 build checkpoints

The live project and walkthrough each contribute 50% of the result. The project rubric awards up to 100 core points and lists up to 30 bonus points collectively.

| Checkpoint | Rubric | Exit evidence |
|---|---|---|
| 1. Checkout invariants | Guardrails 15, Commerce 15 | Server rejects unsafe items, explicit cap violations and stale quotes. UI shows the actual server quote. Integration tests verify direct MCP and browser behavior. |
| 2. Profiles and discovery | Auth/data 10, Commerce 15 continued | User isolation, editable profile and address, cuisine and distance-based ETA filters, and restart-safe order status. |
| 3. MCP contract | MCP 20 | Eight named tools with typed inputs and outputs. Verify discovery and checkout from an independent client on the public URL. |
| 4. Ordering UI and conversation | Agent 20 | Dish selection, substitutions, clarification, streaming tool activity, cart review and tracking in a mobile-friendly flow. |
| 5. Evidence and release | Evals 10, Engineering 10 | At least 25 official intents run through Genie, measured results, incognito and restart checks, and final submission docs. |
| 6. Bonuses and theme | Up to +30 | Live voice in/out, Hinglish, shared group carts, and time or weather suggestions. Cricket mode and café theme follow the functional flows. |

Commerce appears in two checkpoints and contributes 15 points total. Each checkpoint needs observable evidence before it can be marked complete.

Checkpoint 2 now includes account sign-up, login, sign-out, persisted address
editing and cuisine/ETA discovery. Changing an address invalidates pending
approval. Changing city also clears the previous city's cart. A street address
without coordinates uses the labeled city-centre ETA fallback.

The public Render account smoke test passed sign-up, duplicate sign-up
rejection, invalid-password rejection, logout, re-login, address persistence,
address-based ETA and stale approval rejection. Independent MCP discovery
also passed. A browser walkthrough of the new forms and a hosted database
restart rehearsal remain open.

Checkpoint 3 passed on Render at commit `0d13d0a`. An independent MCP SDK
client discovered typed outputs for all eight core tools and checked that
structured results matched their legacy JSON text payloads. It searched,
read a menu, added a dish, verified the cart, and previewed ₹286. Placement
without approval failed. Approved placement cleared the cart. Tracking showed
the simulated order and its cancellation event after cleanup. The same smoke
scenario runs under `npm test`.

Checkpoint 4 was exercised in the live browser at commit `30561f5`.
Genie retained the dosa search when given a follow-up budget. The server
rejected a quantity increase above the cap. A cheaper choice could be
increased to two, then substituted without losing quantity. The browser
reviewed and approved the simulated ₹544 order, showed an empty cart, and
tracked it as placed. The UI displayed streamed search events and status
updates for cart and checkout tool calls. Chat uses deterministic follow-up
rules for budget, exclusions, quantity and substitutions. Broader intent
coverage and the official end-to-end evaluation remain checkpoint 5 work.

Checkpoint 5 evidence is recorded. The full conversation rerun passed 34 of
40 implemented case checks and verified 17 orders. The six failures remain
in the report. The Render redeploy rehearsal seeded an order on the previous
runtime, then recovered the same bearer session, order item, placement event
and empty cart from Neon on revision `594fd80`. Public MCP discovery passed
after the redeploy. [Submission notes](SUBMISSION.md) collect the links and
draft description. The final incognito rehearsal and submission remain open.

Checkpoint 6 shipped at `1c62166`. The live browser verified a guest joining
by invite, ordering two dosas in Hinglish, and the host seeing both after
refreshing. The public SDK smoke verified host checkout and invite closure.
Time-based suggestions worked in the live browser. The current-weather
provider returned no data, so the UI showed its time fallback. A rain
fixture exercised weather-based ranking.

The deployed browser entered listening mode and showed the spoken-reply
toggle. Adapter tests using the deployed JavaScript verified transcript
handoff and the speech-synthesis call. Real microphone transcription and
audible playback still need manual verification.

The café redesign shipped at `3524bd9`. A fresh live session used the
Masala Dosa quick search, added a dish, reviewed and confirmed a simulated
₹286 order, then fetched its tracking status. At 390 px the cart stacked
below the counter with no horizontal overflow. Account and voice controls
were reachable at that width. The local build and all 11 tests passed.

Final rehearsal used a new Chrome Incognito window with an empty guest cart.
Search, the ₹286 checkout preview, approval, cart clearing and tracking passed.
The rubric review added editable diet, allergens and default budget, natural
`yes` approval after preview, and a mild-dish filter for substitutions.
All 11 tests passed and the rerun scored 34 of 40 implemented checks.
