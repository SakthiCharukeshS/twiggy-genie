# Twiggy Genie build log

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
