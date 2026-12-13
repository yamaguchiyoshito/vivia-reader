# Target architecture (proposed)

## Domain boundaries

| Target location | Ownership | Present inputs |
|---|---|---|
| apps/reader/src/app | Shell, registry, routes | app.js, index.html |
| apps/reader/src/experiences/<id> | Own view model, renderer, UI, local tokens | reader.js, rail.js, map.js, wandering*, rain.js, ripple*, shoreline*, shelf.js, trail.js, islands.js, discovery.js, observe.js |
| apps/reader/src/runtime | Lifecycle, frame scheduler, safe resource ownership | ambient.js, fullscreen.js, world-surface.js (split only by responsibility) |
| apps/reader/src/data | Fetch/cache/read-only projections | articles.js, passages.js, relations.js (separate pure model from DOM) |
| apps/publisher | Browser extension and legacy userscript | publication/extension, publication/cosense-publisher.user.js |
| packages/knowledge | Article/Relation/Fragment/Seed/Term/Observation pure logic | fragments.js, seed-model.js, seed-compiler.mjs and builders |
| packages/ingestion | Public adapters and normalization | sync-scrapbox.mjs; do not move private adapters into public pipeline |
| packages/gardener | Deterministic public knowledge analysis | knowledge-gardener.mjs |
| packages/observatory | Observation calculations | observe.py, observation-related logic |
| packages/publication | Approved payload + verification policy | publication-manager.mjs |
| packages/pie | Local-only Evidence, graph, temporal, review, private adapters/store | pie/ |
| packages/contracts | Shared versioned public contracts; private contracts segregated | schemas/, pie/schemas/ |
| packages/design | Pinned VDS integration and local deviations | VDS CSS, icons, local tokens |
| pipelines | Composition of sync/derive/observe/verify/deploy tasks | scripts/, .github/workflows/ |
| data | Versioned public snapshots/derived/state/fixtures | data/, editorial/, analytics/, gardener/ |
| tools | Build, static audit, benchmarks, validation | smoke/review scripts |

Keep the current Vanilla JS/ESM runtime; do not introduce a UI framework. Evaluate Vite after baseline and public-path compatibility tests (not adopted here). Use Node 22; preserve Python where it is simple, rather than rewrite for uniformity.

## Dependency direction
Reader shell → experience public entry → local model/render/UI → approved shared runtime/public data contracts. Experiences do not import another experience's internals. Pure model/contract modules do not access DOM, filesystem, wall-clock or network. Pipelines compose packages; packages do not import pipeline or workflow entrypoints. Public build has an explicit allowlist and never copies PIE private stores/configuration. No cyclic package dependencies.

## Data
Source adapters → validated/versioned public snapshot → canonical ID-based records → per-experience read models → public manifest. Keep current fixed and live snapshot scopes explicit; do not silently replace a historical selection with a live dataset. Stable URLs and artifact digests coexist. Public data and private Evidence are separate pipelines and stores; only explicitly approved public output crosses the publication boundary. Schema version, source revision, processing policy and digest are required on new manifests.

## Migration
Preserve old URLs and asset paths through staged compatibility checks. Do not move everything at once. First consolidate staging into one deterministic command, then move one experience and test all routes before generalizing. The repository root becomes a navigation surface, not a dumping ground. Unit tests colocate with owners when moved; cross-domain E2E/performance/visual tests remain shared.
