# Reader source layout

All twelve active Reader experiences now have their own source directories under `src/experiences/`. The shell, common runtime, data access, shared CSS and HTML entry are now also grouped under this app; pure shared knowledge models live under `packages/knowledge/`. The three complex scenes separate model, rendering and design where those responsibilities already exist. No rendering or data semantics are intentionally changed.

| Experience | Public module |
|---|---|
| reading | reader.js |
| rail | rail.js |
| map | map.js |
| shelf | shelf.js |
| rain | rain.js |
| observe | observe.js |
| trail | trail.js |
| islands | islands.js |
| discovery | discovery.js |
| wandering | wandering.js |
| shoreline | shoreline.js |
| ripple | ripple.js |
| traces | traces.js |

Source imports resolve against the source tree. `config/public-site-layout.json` retains existing flat public module URLs and explicitly declares transitional import relocations. `tools/build/relocate-imports.mjs` verifies that each declared source/public import resolves to the same module and preserves query strings; the deployment stage produces the previous bytes. This is a migration bridge, not a new permanent bundler. Update the mapping when moving another module. Do not edit generated output.

Run `node tools/build/stage-site.mjs _site` from repository root. Serve `_site`, not the raw root. For mechanical-move PRs, the CI compares the entire artifact to the exact base checkout. Read [engineering rules](../../docs/engineering/engineering-rules.md) and [target architecture](../../docs/architecture/target-architecture.md).

## Complex scene ownership

- `wandering/model/`: walk state, terrain, geometry and visibility.
- `wandering/rendering/`: landscape, ground and raster renderer; `wandering/design/`: tokens and CSS.
- `shoreline/model/`: shore, wave, residue, geometry and drift; `shoreline/rendering/`: renderer; `shoreline/design/`: tokens and CSS.
- `shoreline/legacy/`: retained bottle entry and model for compatibility; the active experience remains shoreline.
- `ripple/model/`: graph and pond; `ripple/rendering/`: disturbance and peripheral rendering.

Run `node tools/build/check-public-sources.mjs` to check every declared public JS source. Source imports and tests use source paths; browser tests and published output retain the existing flat public paths. The compatibility bridge also supports declared single-line re-exports.

## Shared source ownership

| Path | Responsibility |
|---|---|
| `index.html` | HTML entry for the staged public artifact; URLs in markup target the public layout. |
| `src/app/index.js` | Navigation, error UI and experience dispatch. |
| `src/app/lifecycle.js` | Selected instance, mount/activation abort scopes, suspend, dispose and stale-completion protection. |
| `src/runtime/animation/ambient.js` | Shared ambient clock and atmospheric rendering. |
| `src/runtime/fullscreen/index.js` | Fullscreen controls and fallback. |
| `src/runtime/world/` | Shared world model, surfaces and tokens. |
| `src/data/` | Article reads, passage state and relation helpers (mixed concerns retained pending R04). |
| `src/styles/` | Common layout, interface and world styles. |
| `../../packages/knowledge/` | Shared fragment and seed logic also consumed by Node pipelines. |

The source tree is not directly served. Asset URLs and the two module-relative article/snapshot reads in the moved shell and articles module intentionally retain their original emitted-site semantics; the staging step flattens them to their existing public URLs. The temporary import relocation table retains original public module specifiers. Do not rewrite scene algorithms or data semantics in a mechanical relocation.

## Experience registration

The canonical registry is `src/app/experiences.js`; it gathers what each pack declares in `src/packs/<id>.js` (route, title, label, loader, data plan, mount adapter and retry policy). Add or modify an entry in its pack's declaration, regenerate accessible markup with `node tools/build/sync-experience-markup.mjs --write`, update the public layout if a new module is added, and extend the route contract and browser tests. Do not reintroduce per-tab mount branches in the shell.

Each entry also names its pack (`nature`, `city`, `otherworld`, or `tool` for the screens shown in every pack). The table `PACKS` in the same file lists the packs, their questions, whether they are in the switch from the start, and where each opens by day and by night. A new pack is one row there and its screens; give it shelf pictures with `node scripts/build-pack-pictures.mjs <url of a served build>` and commit `assets/packs/`. See DESIGN.md, Packs.

All registered experience loaders are dynamic imports. Keep the shell free of static imports of experience implementations. The published route smoke test checks that cold navigation fetches only the selected entrypoint; keep module-error recovery distinct from data-error retry.

Public JSON reads share the document-scoped `src/data/resources.js` cache. Article bodies are isolated per consumer and LRU bounded; shared snapshots are read-only. Do not bypass this layer for stored article or knowledge snapshot reads. Live analytics retain their no-store policy. Resource cache limits are encoded JSON bytes, not a total-heap guarantee.

The lifecycle manager retains mounted view state on tab switches and discards unfinished mounts. Do not attach DOM after a canceled asynchronous mount; check the lifetime signal after awaits. Activation scopes are renewed on reentry; legacy scene-specific visibility behavior remains until migrated in R04-D2.

Ambient scenes register active-only observers and event listeners using `scope.onActivate(activeSignal => …)`. Setup is repeated on activation; abort must synchronously cancel frames and disconnect observers. Preserve model state and use mount lifetime for persistent DOM handlers. This contract currently covers rain, ripple, wandering and shoreline; the remaining views are not migrated yet.

Map, rail and trial reading use activation-scoped resize observers and cancel pending navigation work on suspension. The map combines activation with nested-view lifetime; trial reading preserves the center sheet and retries missing neighbors on return. Do not remount solely to resume an observer or request.

Shared relation previews, storage reconciliation and fullscreen document listeners are activation-scoped. Close a transient preview or dialog when suspended; retain selection/history and completed article data. Local DOM handlers remain mount-scoped. External image loads already started by the browser are not guaranteed to abort.

Use the shared `src/runtime/animation/frames.js` scheduler for one-shot JavaScript frame requests. Assign a stable owner and mount lifetime; cancel pending requests on deactivation. Scene clocks and quality policies remain local. Scheduler counters describe queue activity, not measured FPS or CPU savings.
