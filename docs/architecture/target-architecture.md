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

## R02-A: public staging contract
The migration first establishes a single staging entry point, `node tools/build/stage-site.mjs _site`, for the existing deployment and six preview workflows. `config/public-site-layout.json` maps tracked sources to stable public paths; explicitly allowed public assets and data are copied, derived data is generated from the staged snapshot, and the complete directory is renamed into place only after successful generation. Existing public hash routes and asset URLs are unchanged. New root modules or public file types require a conscious layout update. Private PIE data, editorial cache, documentation and tooling must not be copied. The PR gate compares legacy and new published paths and bytes and tests the allowlist. Until the mechanical migration changes the legacy layout, equivalence must hold. When paths move, replace the legacy fixture with a pinned compatibility contract rather than requiring the old source layout forever.

The benchmark staging command delegates to the same implementation. R02-A verification: [CI #49060504438](https://github.com/yamaguchiyoshito/vivia-reader/actions/runs/49060504438), 144 public files with identical paths and SHA-256, 2 staging tests and 152 existing tests passed. This confirms clean-checkout equivalence, not an actual production deployment check.

## R02-B: Reader experience source ownership

R02-B1 (#18) relocated nine experiences and verified identical published files. R02-B2 relocates wandering, shoreline and ripple into model/rendering/design ownership where applicable; legacy bottle modules remain under shoreline/legacy. The public layout is still flat and unchanged: only explicit import/re-export specifiers are relocated at staging. Do not mistake this migration bridge for the intended long-term bundler. Shared modules and the shell remain separate follow-up work. Syntax checking is now driven by the public source layout in production, previews and mechanical relocation CI rather than root filenames. Compare every output byte and run the existing model and browser regression checks before merging.

## R02-B3: shared source ownership

R02-B2 (#19) merged with all 144 published files identical, 47 public JS sources checked, 152 existing tests and browser smoke tests passed. R02-B3 relocates the remaining 11 root JS sources, three common styles and the HTML entry. All Reader sources now reside in `apps/reader/`, except the pure shared fragment/seed modules in `packages/knowledge/`. The browser-facing URLs, CSS and HTML remain byte-identical by contract; Node tests and data builders now import from their source locations. The staged-site entry remains the only supported browser execution layout. Update [Reader ownership](../../apps/reader/README.md) with further changes. Public artifact equivalence and browser smoke gates must pass before merge. The temporary import bridge is intentionally not a permanent bundling strategy; R04 will address it.
