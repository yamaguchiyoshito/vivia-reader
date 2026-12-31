# Experience runtime (proposed)

## Registry
A single registry owns route ID, label, lazy entry loader, data dependencies, optional CSS and state policy. Preserve current tab IDs (shidoku, rail, map, wandering, rain, ripple, shoreline, shoka, trail, islands, discovery, observe), direct passages, and bottle alias. Loading an experience must not fetch unrelated view bundles or data. A new tab should need one registry entry, not another special-case mount branch.

## Lifecycle
mount → activate → deactivate → activate … → dispose. A per-activation AbortController cancels work that may not survive deactivation; a mount-lifetime scope owns persistent DOM/listeners and is released on dispose. Serialize only necessary state for bounded eviction; preserve passage, viewpoint, time semantics and user selection. Ignore stale mount results with route generation tokens; never attach outdated UI on rapid navigation. Failed loads must remain retryable with correct module version.

Shared runtime owns frame scheduling, visibility, reduced motion, observers, resize, resource disposal, scoped requests, instrumentation and accessible fullscreen primitives. Each scene owns its simulation clock policy, visual algorithm and encounter semantics. Hidden or disposed views schedule zero drawing; reduced motion and pause render on demand. Cache viewport dimensions on resize; benchmark existing per-frame layout reads before removing them.

## Performance and rendering
Split simulation step, render sampling and DOM updates; preserve event timing and continuity. Cache transforms, reuse bounded buffers, precompute map/rail layout only if it preserves selection and layout semantics, batch DOM reads/writes. Profile before Worker, OffscreenCanvas or GPU migration. Choose quality tiers with hysteresis; change resolution/detail rather than physical time or encounter conditions. Keep fixed-seed screenshots/time stacks and trajectory/occlusion tests for regressions.

## Data and cache
Use one loader for versioned read models, validated schemas, in-flight deduplication, bounded cache, explicit invalidation. Do not abort a shared fetch while another consumer is active. Keep article-body reads lazy and abortable. Proposed content-hashed asset build must maintain GitHub Pages base path, old publication references and a valid rollback release.

## Acceptance
All routes direct-load and switch; no stale mount after fast navigation; no background animation; retry after transient failure; memory stabilizes after warm cycles; state restores after fullscreen/tab changes; source links and keyboard interactions work; no visual/semantic regression; only measured performance targets become blocking.

## R04-A: registry and route dispatch (implementation candidate)

The canonical registry is `apps/reader/src/app/experiences.js`. Each entry owns id, visible label, document title, module loader, data plan, mount adapter and retry/error policy. Shared world/relation plans use a memoized promise with failure eviction. The shell no longer selects mounts through an experience-specific if/else chain. It owns hash navigation, panel visibility, the mount-lifetime abort controller and error UI. Existing shidoku and rail eager imports are intentionally retained until R04-B, as are the existing CSS and public module query versions (the shell and new registry get new cache-busting versions). Seed fallback stays conditional; observe owns its analytics requests.

Static accessible navigation and panel markup are generated from the same registry by `node tools/build/sync-experience-markup.mjs --write`. Commit the generated HTML; CI checks drift. The flat staged module path for the registry is experience-registry.js. The source layout bridge still verifies declared module identity. Routes, the bottle alias, saved passage behavior, retry policy, and one active panel must remain compatible. A canceled mount is checked after module/data resolution before attaching; full activation/deactivation resource scopes are still R04-D.

R04-A does not claim transfer-size reduction: reading and rail remain eager and the new module adds small overhead. R04-B will measure lazy loading in the same environment before changing it.

The new route smoke test directly opens every registered experience at 1440 px and navigates all experiences at 390 and 1440 px, checks the active section/title/aria-current, legacy bottle alias, saved-passage identity and unknown-hash fallback. Production full validation runs it alongside the existing ripple/world checks; a verified exact receipt can reuse these results.

## R04-B: demand-loaded Experience modules (implementation candidate)

All twelve registry loaders now use literal dynamic imports. The shell has no static imports of experience implementation modules. On cold direct navigation it fetches only the selected entry module, its shared dependencies and its data plan. On navigation to another view, the browser resolves the newly needed module; existing panel/model reuse remains unchanged. Stylesheets remain eager for this phase to isolate JS effects and avoid introducing a flash of unstyled content.

Entry/module dependency import failures are tagged separately from data/mount failures. For normal remount policies a failed module import retries with a fresh document and cache-busting navigation query; ordinary data failures continue to retry in place. Existing wandering and ripple recovery policies remain in force. Unit and browser tests assert exact route behavior and no unselected entrypoint requests, and exercise reader/rail module-failure recovery and map data-failure recovery.

The paired cold-navigation benchmark stages the R04-A and R04-B revisions with identical public data, uses the same Chromium/runner and local gzip HTTP serving, and alternates samples in fresh browser contexts. It records entrypoint requests, JS encoded bytes and proxy readiness latency separately. The measured transfer saving is not an assertion of production latency improvement. CSS lazy loading, request/cache unification and lifecycle scopes remain separate work.

## R04-C1: shared document-scoped public JSON data (implementation candidate)

`apps/reader/src/data/resources.js` owns the public snapshot and article resource caches. The shell delegates snapshot loading to this module; the article API delegates body loading to the same singleton used by trial reading, rail, relation previews and world surfaces. Public data URLs and query versions for seed/fragment snapshots remain unchanged. All changed module consumers use a consistent version suffix, including the previously same-directory relation import, so a fresh shell cannot mix old and new resource identities through browser ESM caching.

- One in-flight fetch per exact resource URL. Cancellation is per subscriber; only when every subscriber cancels does the underlying request abort. A canceled old completion cannot replace a newer request. Failed HTTP/parse/schema loads are not retained.
- Completed article values use LRU: at most 64 entries and 2 MiB of source UTF-8 JSON. Each article consumer receives a separate object with the previous `lines: [{text}]` API.
- Snapshot values use a separate LRU: at most 8 entries and 16 MiB of source UTF-8 JSON. They retain the existing shared document snapshot identity and must be treated as read-only. Existing model validation and conditional seed fallback remain. These bounds apply to completed cache entries, not total JS heap or in-flight work; mounted scenes and their own derived state retain references.
- Keep existing adjacent-passage prefetch and per-reader derived-passage cache. No new speculative fetching, persistence across page navigation, TTL, or background refresh. Observation data still uses its existing no-store path and mount lifecycle.

The test suite covers cancellation isolation, last-subscriber abort, stale completion, retry, LRU and byte limits, schema errors and caller mutation. Browser checks assert no additional body request when restoring a saved passage and one network request for 16 actual same-article API calls in a fresh document. Do not equate request reduction with whole-page latency or heap reduction. R04-D will separately address mounted experience lifetime and inactive resources.

## R04-D1: lifecycle ownership and stale-mount prevention (implementation candidate)

`src/app/lifecycle.js` owns the selected instance and the states mounting, active, suspended and disposed (removed records report unmounted). Each instance owns a mount-lifetime signal and a renewable activation signal. A selected instance keeps its existing DOM and model while suspended. Selecting an already mounted instance renews the activation scope without remounting. Direct saved-passage navigation replaces the old reader instance. Pending mounts are discarded on route exit: signals abort, the panel is cleared, and identity checks prevent stale completions or errors from becoming the current instance. The registry checks the lifetime signal before calling the mount adapter; asynchronous reading and observation mounts also check it after awaits. Single snapshot and seed requests subscribe with the lifetime signal. Shared composed model promises intentionally retain document lifetime and are not canceled by one route. Analytics continue to use no-store.

The shell disposes mounted instances on non-persisted pagehide, not on BFCache entry. Existing scene visibility observers, clocks, DOM and simulation semantics are retained. The new activation signal is a contract for subsequent migration; mounted legacy scene listeners/observers and adjacent-passage prefetch are not yet all activation-scoped. No LRU eviction of mounted views, heap cap, unified RAF scheduler or CPU reduction is claimed here. R04-D2 will migrate active-only work and verify hidden-resource behavior without resetting state.

Unit tests cover pending A-B-A navigation, stale failures, activation renewal, direct resume and disposal. Published browser smoke blocks the map module, leaves during the pending mount, verifies no late attachment, and reopens it.

## R04-D2a: activation-scoped ambient resources (implementation candidate)

The four animated ambient views (rain, ripple, wandering and shoreline) now register active-only resource setup through the lifecycle scope's `onActivate` contract. Each activation owns a fresh ResizeObserver, IntersectionObserver, visibility listener and reduced-motion listener; rain also scopes viewport resize and fullscreen keyboard/change listeners. Deactivation synchronously aborts the scope, disconnects the observers, cancels queued frames, pauses the clock, cancels rain preview timers and world article reads, and closes modal surfaces. Reentry reads current dimensions and reduced-motion settings and preserves the mounted model, paused state, selections and accumulated simulation time. The common world surface retains its legacy mount-only fallback for the old bottle entry. Fullscreen helper listeners and local DOM listeners retain mount lifetime. Existing rendering algorithms and clocks are not replaced.

The browser contract checks observer counts (2 active / 0 suspended per migrated scene, including repeated reactivation) and no frame or simulation-time advance while shoreline is off-route under normal motion. No heap cap or whole-site CPU improvement is claimed. Rail/map transitions, reading gestures/prefetch, relation/storage listeners and remaining fullscreen edge cases are separate R04-D2b work; R04-E owns unified frame scheduling.

## R04-D2b1: navigation-intensive resource scopes (implementation candidate)

Map, rail and trial reading migrate their viewport ResizeObserver and global event listeners to the renewable activation scope. Map nested island views additionally own a child lifetime; the effective signal combines child and activation scopes so switching island views does not accumulate active listeners. Map and rail cancel transition/pan frames and hover timers on suspension; reactivation settles the selected destination using current dimensions and palette. Rail evicts unfinished/failed preview entries and retries them on return, preserving completed preview entries. Trial reading aborts in-flight neighbor reads and shuffle with the activation signal, protects against stale pending-cache removal, cancels unfinished gestures/turns and retains the center sheet (including opened body). It resumes only missing neighbor reads. A canceled uncommitted page-turn leaves the current sheet intact; map/rail settle to the already selected destination on return.

Published smoke tests verify one active / zero suspended ResizeObservers across repeated navigation and retained opened trial-reader sheet. Pending relation previews, storage listeners, shared fullscreen bindings and general frame scheduling are still separate R04-D2b2/R04-E work. This is resource-lifetime verification, not a measured whole-site heap/CPU claim.

## R04-D2b2: relation previews, storage and fullscreen scopes (implementation candidate)

The shared relation preview cancels its hover/close timers and active local article request on close, suspension or disposal. Document/window positioning and dismiss listeners belong to the active period. Relation model reads now accept a consumer AbortSignal. Shelf reconciles the saved passage on reentry; islands reconciles stored connections before redrawing only if the mapping changed. Trail scopes the responsive orientation listener. Discovery retains selected candidate/history state and completed article data, aborts unfinished reads, invalidates stale prompt/image callbacks, and rerenders the selected comparison on return. Image loads already handed to the browser are not guaranteed to be canceled at network level; serial guards suppress stale DOM changes and fallback attempts. No new speculative prefetch.

The shared fullscreen helper scopes document fullscreen/key listeners and closes the native/fallback surface on suspension; outstanding asynchronous fullscreen requests check the activation signal before attaching. Scene-specific motion, persistent local DOM handlers and existing caches stay unchanged. Browser checks exercise relation preview closure/reopen, retained comparison selection and fullscreen fallback route exit. Full heap cap, general scheduler, speculative prefetch and comprehensive external-image cancellation are outside this increment.

## R04-E1: shared frame queue and ownership instrumentation (implementation candidate)

`src/runtime/animation/frames.js` is a document-scoped, versioned singleton. Rain, ripple, map, rail, and the shared world surface (wandering, shoreline and legacy bottle) use owner-labeled clients. A client requests/cancels one-shot callbacks; the runtime maintains at most one pending native requestAnimationFrame, dispatches callbacks in request order with the original browser timestamp, and defers recursive requests to the next frame. Cancellation or mount-signal abort removes queued work; inactive owners cannot schedule or execute callbacks. The existing activation cleanup remains the primary pause/resume mechanism. Map child views have independent lifetime signals. Stats expose native requests/frames, max batch, current queue depth and per-owner request, execution, cancel and skip counts; stats do not measure CPU duration or FPS.

Preserve existing scene clocks, rendering algorithms, frame cadence, reduced motion, pause, pan/zoom and interaction semantics. No frame dropping, adaptive quality, priority reordering, global simulation clock or layout-read changes in this increment. CSS transitions remain native. Unit gates cover batching, timestamps, recursive scheduling, cancellation, errors and inactive owners. Browser gates verify shared runtime identity and zero pending native work after leaving animated views. R04-E2 will profile and decide whether frame budgets/on-demand scheduling yield measured improvement; do not claim throughput or latency gains from infrastructure alone.

## R04-E2a: bounded opt-in frame profiling (implementation candidate)

The scheduler exposes startMeasurement({owner,capacity,budgetMs}) and an idempotent stop(). One owner is measured at a time. The default retains 8192 frame records (hard maximum 16384); aggregate counters cover the whole session. Disabled profiling makes no callback clock reads or sample allocations. Records separate callback wall-time sum, owner-frame interval and callback count. The quick/full benchmark adds these metrics for idle/moving wandering, shoreline, ripple and rain alongside existing probe and render metrics. No automatic frame dropping or quality adaptation. Performance improvements require paired evidence in R04-E2b/R05.

## R04-E2b1: exact stationary terrain-depth reuse (implementation candidate)

The R04-E2a quick profile (PR #37, head c85ab933d06a43cbb907581c81b675c53f6d3641, run 49070324396) measured desktop callback p95: wandering idle 40.3 ms, wandering moving 18.1 ms, shoreline 19.8 ms, ripple 0.3 ms, rain 0.7 ms. None of these sampled scenarios had multiple callbacks per owner/frame. This selects the stationary wandering raster as the first optimization target, not scheduler throttling.

The landscape renderer reuses a single terrain-only Float32 depth snapshot when raster dimensions and all four camera coordinates are exactly identical and the still-quality mode is selected. The world reference invalidates the snapshot. Capture precedes ground shading, opaque scenery and moving grass; these operations, atmosphere, fine details and article occlusion remain unchanged. Moving frames follow the original raster path and do not copy terrain depth into the cache. No quantization, resolution reduction, time change or altered visibility policy. At most 1080 × 620 × 4 = 2,678,400 additional retained bytes per renderer; no heap-saving claim. Diagnostic build/hit counters make the reuse observable.

The paired comparison stages the pinned parent and candidate with unchanged data/style assets, uses the same pinned Chromium and deterministic synthetic walking world, fixed poses and timestamps, compares every output pixel and sampled occlusion, checks camera/resize/world invalidation and the moving path, and records alternating render timings. Timing is not a hard gate until representative measurements establish variance; exact output, bounded cache and deterministic reuse are hard gates. The next scene-specific hotspot remains shoreline. Full runtime frame interval and actual device performance require separate measurement.

## Diurnal environment candidate: registry scope and illumination

Each entry declares `environment: 'shared' | 'day' | 'night'`; the registry remains the only list of public experience IDs and source dependencies. The static navigation is generated with the day set exposed; the shell applies the route's scope before selecting the lifecycle instance. The presence of a link in the markup is not authorization to expose it in another environment.

Manual mode changes push history (even on a shared route), preserving the shared full hash; exclusive direct routes take precedence over stored preference. Appearance has no separate choice: it follows the environment (day light, night dark). Local storage contains only the environment preference; an appearance value stored by an earlier version is ignored and dropped at the next save; last exclusive destination is document-scoped. Unknown hashes and the existing bottle alias retain the existing route resolver. Lifecycle ownership and demand loading are unchanged. Appearance changes emit one scoped rendering notification; active renderers update materials without reseeding world or article state. Reduced-motion/pause and hidden-panel constraints remain.

Acceptance: exact 8/5 visible tab sets, existing 12 direct routes, shared article instance and position, mode-specific last destination, appearance following the environment, history navigation, source link and alias preservation. See `tests/experience-registry.test.mjs` and `scripts/smoke-reader-routes.mjs`. Branch preview is a candidate, not a publication.


## 星空 candidate: ephemeral scene ownership

The new night-only `sky` entry uses the existing catalog data plan and a lazy module, adding a thirteenth route. Design is specified in [DESIGN.md — 星空](../../DESIGN.md#星空--temporary-recognition-candidate). Its activation owns the DOM, ResizeObserver and cancellable selected-article preview. Unlike other scenes, suspension erases the constellation and return samples a fresh sky. It does not use browser storage, persist a graph, or mutate any public data. The standard direct `#shidoku/<article-id>` route is the only reading handoff; existing Reader passage behavior remains unchanged. Unit tests verify sampling, evidence tiers, manual lines and responsive cells; published browser checks verify night availability, keyboard and pointer actions, third/hollow stars, unchanged storage, direct reading and erasure on exit.


## 霧 candidate: Situated Fog revision 2

The night-only fog activation now owns a bounded pool of up to six source fragments (max 20 body requests, max four concurrently). model.js extracts normalized contiguous source spans without adjacent context. entity-field.js owns deterministic article-independent anchors, poses, projection, CPU transmittance and visibility hysteresis/collision. volume-renderer.js exposes the existing volume reference; motion.js supplies the same active time, viewport, volume and motion state on the existing shared fog paint tick. The DOM reuses up to six entities; measure only on font/viewport/content change, reserve source title area, limit visible entities to three. A hold or keyboard/pointer latch affects only displayed position; no physics input or extra frame client. Pagehide/disposal abort requests and erase the activation pool and attention state. Only world seed/time and previous offered IDs live in page memory. The existing appearance policy pauses both projections and medium; static fallback keeps at least one readable fragment when the pool is nonempty. See [DESIGN.md](../../DESIGN.md#霧--situated-fog--revision-2-candidate) and [VDS PR #3](https://github.com/yamaguchiyoshito/vivia-design-system/pull/3). Long-dwell perceived quality and device timing remain review tasks.

## Pack declarations (stage A of the pack contract)

A pack declares itself in `apps/reader/src/packs/<id>.js`: its id, two-kanji name, question, whether it
is there from the start, the screens it opens on by day and by night, the screens that picture it on
the shelf, and its screens. A screen is declared as before (id, label, environment, loader, data plan,
mount adapter). `packs/tools.js` holds the three tools, which belong to no pack. `packs/plans.js` holds
what the declarations are written with: the data plans, `experience()` and `pack()`.

`app/experiences.js` gathers the declarations into `EXPERIENCES` (first tools, the packs in the order of
the switch, last tools) and `PACKS`, and keeps every function it exported. Nothing that reads the
registry changes: ids, order, labels, loaders, plans and the plans two screens share are the same.

To add a pack: write its declaration, import it in `app/experiences.js`, add its row to
`config/public-site-layout.json`. `tests/pack-declarations.test.mjs` checks the shape of every
declaration. A minimum amount of record, a pack's own colours and typeface, and who owns a pack are
not part of the declaration yet.

## What a screen can draw from the records (stage B of the pack contract)

A screen may name an `amount` in its declaration (`experience(..., {amount})`). It answers `null`
when the screen can be drawn from the records as they are, or `{state, text}`: `none` when there
is nothing for it to draw, `thin` when the picture is mostly empty. The rule and the sentence are
the screen's own, in its `model.js`, and are counted in the screen's own unit: named words for 言塔,
one pass over the smallest face for 覆字, pages with an interval for 各刻. A page count is not a
measure any screen uses.

The shelf asks the screens of the packs not yet added, once, the first time it opens
(`askFits` in `app/index.js`), and shows their sentences under the pack; the cover of a screen with
nothing to draw is dimmed. A pack whose screens can all be drawn gets no line. A screen that names
no amount is not spoken of. With the published record no screen answers, so the shelf is unchanged.

## A pack's look (stage B of the pack contract)

A pack may name a `look` as the last argument of `pack(...)`: `look(scheme, colors)`, where
`colors` gives every name in `LOOK_COLORS` (the `--vv-*` colours the frame is drawn with: ground,
paper, ink, tabs, controls, focus) and `scheme` says whether that ground is dark or light. The
shell (`settle` in `app/index.js`) sets those custom properties on the root while a screen of
that pack is shown, by day and by night, and removes them on any other screen, tools included.
`data-appearance` is not changed, so no scene is told; the wordmark and `theme-color` follow the
look. A pack that names none wears the Reader's colours.

物質 names one: its two pictures stand on the same deep green by day and by night, and the frame
takes that ground. The pictures themselves are unchanged. A typeface is not part of a look yet.

