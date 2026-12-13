# Engineering rules

## Cognitive locality
Organize by domain ownership, not arbitrary file size. Keep semantics close to their tests and document. Share infrastructure, not unrelated scene physics. Introduce abstractions after a clear shared contract exists.

## Code
Use explicit named exports and meaningful names with units (seconds, px, normalized coordinates). Pure deterministic functions take clock/seed/config as arguments. Isolate I/O and DOM effects in adapters/controllers. Keep errors explicit and actionable; no broad silent catch that hides failed data validation. Prefer existing Node 22 and browser-native ESM; introduce JSDoc for contracts, gradually add formatter/linter/checkJs after baseline. Review files over 300 lines, functions over 50 lines and complexity over 10; these are review signals, not arbitrary hard blockers. Never combine mechanical moves and logic changes in the same commit.

## Verification
Use node:test for pure models and contracts; published-site Playwright for browser behavior; stable seed/time for visual regression; performance scenarios for measurements. Current test commands from root: node --test tests/*.test.mjs. Existing staging and smoke commands are in .github/workflows/observe.yml. Run relevant existing checks plus new tests; do not claim a test passed when it did not run. Public build must use explicit allowlist; keep private PIE work outside repository and CI.

## Change review template
- Intent and affected domain
- Baseline and candidate commit
- Invariants and compatibility surfaces
- Test commands, observed results and unverified items
- Performance before/after or reason not applicable
- Docs/index updates and rollback
