# Round 2 submission notes

- Public repository: https://github.com/SakthiCharukeshS/twiggy-genie
- Live app: https://twiggy-genie-awk3.onrender.com/app
- MCP endpoint: https://twiggy-genie-awk3.onrender.com/mcp
- Setup, reviewer access, feature status and AI usage are in [README.md](README.md).
- Architecture, data flow and storage trade-offs are in [ARCHITECTURE.md](ARCHITECTURE.md).
- Eval outcomes and release evidence are in [conversation-results.json](conversation-results.json) and [CHECKPOINTS.md](CHECKPOINTS.md).

## Three-line description

Twiggy Genie helps you find food by diet, allergens, budget and delivery estimate, then review and track a simulated order.  
The TypeScript web app shares authenticated checkout with external MCP clients, and Neon preserves order state across Render deployments.  
Next I’d broaden conversational coverage and extend the ordering flow with voice and shared carts.

The live guest flow passed in Chrome Incognito. The signed-in dashboard
shows 27 December at 11:59 PM IST, while the public rules show 26 December
at 11:59 PM IST. Use the earlier cutoff for planning. The live link must
remain available through 31 January.

Before locking the links, the entrant should rehearse a checkout approval
and one honest evaluation failure and confirm that they can explain
the code and AI usage.
