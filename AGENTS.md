# Agent entry point — vivia-reader

## Read first
- [Renewal plan and invariants](docs/architecture/renewal-plan.md)
- [Documentation index](docs/architecture/renewal-index.json)
- [Engineering rules](docs/engineering/engineering-rules.md)
- [Documentation rules](docs/engineering/documentation-rules.md)

Read only the relevant indexed documents and their dependencies. Proposed architecture is a target, not a description of deployed code. Existing behavior and tests govern until an approved migration changes them.

## Change protocol
1. Locate the owning domain and its current spec. For Reader appearance, also consult the relevant rules in [vivia Design System](https://github.com/yamaguchiyoshito/vivia-design-system) and [DESIGN.md](DESIGN.md). For Observatory and PIE, start with [docs/observatory/README.md](docs/observatory/README.md) and [pie/README.md](pie/README.md).
2. State the invariant, changed paths, expected impact and verification before making a change.
3. Prefer small reversible commits; separate mechanical moves, behavior changes, performance changes and design changes.
4. Use Node 22, existing node:test and the current published-site smoke tests. Record which checks actually ran. Do not describe a proposed benchmark as a result.
5. Update the canonical document and its index together if semantics or ownership changes.

## Non-negotiable boundaries
- No credentials, private Evidence, private profiles, private source content, or derived private records in Git, Pages, public CI, artifacts or logs. PIE private processing remains local, with its existing privacy guard.
- Never write to Cosense outside the existing explicitly approved publication protocol. Preserve duplicate detection, conflict handling, immutable approved figure URLs and uncertain-write recovery.
- Do not change visual language, motion semantics, source selection, tab hashes, passage links or publication endpoints as a side effect of refactoring.
- Do not deploy a preview or modify main merely to run a test.
