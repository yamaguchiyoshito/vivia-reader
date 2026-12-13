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
