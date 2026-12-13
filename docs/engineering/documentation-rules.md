# Human + AI documentation rules

One canonical specification, two entry points. README serves humans; AGENTS.md routes agents; renewal-index.json contains stable document IDs, path, status, kind, scope and dependencies. This is the registry for renewal documents, not yet an exhaustive inventory of historical docs.

## Status
active = adopted working rule/plan; observed = verified fact tied to a commit or measurement; proposed = not yet implemented; superseded = historical reference. Clearly distinguish them. Do not replace a current fact with aspirational prose.

## Authoring
Use a descriptive title, purpose, scope, current/proposed behavior, interfaces and invariants, verification and links. Prefer tables for contracts and short code examples, concise Japanese or English consistent within each document. Use stable explicit names; cross-link canonical documents rather than duplicating rules. Use diagrams for dependency/flow/state rather than decoration, and explain the key relationships in text. Archive historical rollout notes without losing rationale. Use ADRs for alternatives and decisions. Record the VDS reference/version and Reader-specific deviations; the external VDS remains its design authority.

## Agent retrieval
Identify affected path/domain, select the indexed docs and dependencies, consult current source and existing tests, then make a small change. Never treat a proposed directory as already present. Add local entry notes only for distinct domain constraints. No private content, credentials or user profile assertions in public docs.

## Maintenance
Update canonical text and registry together; validate index references and status in CI. As migrations land, update current docs, move historical notes to history, and adjust ownership paths. Do not rewrite all historic documents during a mechanical code move.
