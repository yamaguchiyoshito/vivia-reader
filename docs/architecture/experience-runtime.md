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
