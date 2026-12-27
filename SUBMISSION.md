# Submission preparation — not submitted

| Field | Prepared value |
| --- | --- |
| Public repository | https://github.com/SakthiCharukeshS/twiggy-genie |
| Working live link | https://twiggy-genie-awk3.onrender.com/ |
| MCP endpoint | https://twiggy-genie-awk3.onrender.com/mcp |

## Three-line draft

1. Twiggy Genie is an Indian café-inspired food ordering experience for discovering dishes by city, diet, allergens, price and ETA, then reviewing and tracking an order.
2. Its TypeScript commerce platform exposes eight authenticated MCP tools, a restaurant-scoped chat and voice Genie, guarded checkout and Neon-backed persistence on Render Free.
3. The project demonstrates a complete, explainable MCP ordering architecture with typed contracts, safety-first commerce rules, measured evaluation reports and a polished reviewer journey.

The signed-in [Round 2 page](https://indiaaiopen.acciojob.com/aiopen/) says submissions close **Sunday 27 December, 11:59 PM IST**. Links lock after submission and the live link must stay available through **31 January**. The page asks for a public repo created after brief unlock, README, `.env.example`, test login information, AI usage log and `ARCHITECTURE.md` with diagram/data model/trade-offs. The final checkbox asserts the entrant understands every line; review the code before making that assertion.

## Before submitting

1. Review the [current checklist](docs/EVALUATION_CHECKLIST.md) and [case-level evaluation report](reports/conversation-results.json). The latest shipped-client regression is 33/40, with reproducible evidence and catalog feasibility analysis.
2. Rehearse in a fresh private browser: guest search, cart total, preview, explicit approval, empty cart, tracking; then account and bonus paths you intend to claim.
3. Check the live `/healthz` revision matches the intended commit, and confirm the free service and Neon database are active.
4. Check public Git history for secrets, then confirm the repo is public and the submission links are exact.
5. Prepare the 20-minute AI walkthrough: why confirmation is code-bound, how Genie asks vs acts, how the restaurant and preference boundaries work, and how the architecture can evolve for scale.

**Do not press Submit project until the entrant has reviewed the final links and description.**
