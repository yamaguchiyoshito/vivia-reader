# Baseline — observed repository inventory

Pinned commit: [8721d1e3d3d689afa8ff189fb0f588503d007778](https://github.com/yamaguchiyoshito/vivia-reader/tree/8721d1e3d3d689afa8ff189fb0f588503d007778). Counts are from the complete Git tree, not a working directory or a minified build.

| Group | Files | Bytes |
|---|---:|---:|
| All tracked files | 250 | 4407701 |
| rootJS | 47 | 466201 |
| rootCSS | 5 | 15907 |
| workflows | 12 | 21860 |
| scripts | 18 | 86501 |
| tests | 25 | 133999 |
| data | 79 | 493728 |
| markdown | 12 | 141534 |
| pie | 25 | 158298 |

Machine-readable baseline: [baseline-inventory.json](baseline-inventory.json). Reproduce from a checkout that contains the baseline commit:

    node tools/architecture/audit-repository.mjs 8721d1e3d3d689afa8ff189fb0f588503d007778

## Observed facts
- app.js statically imports reader.js and rail.js; other views are often dynamic imports. A loaded panel is retained; animation stopping exists in multiple view implementations. This is not evidence of a measured leak.
- map.js/rail.js mix presentation, model and layout; shoreline and wandering already separate several model/rendering modules. Retain these useful boundaries.
- observe.yml schedules hourly collection and also runs all tests, site generation, Chromium setup and browser smoke tests before Pages deploy. Six branch-specific preview workflows repeat staging/validation patterns.
- sync-scrapbox.mjs already uses metadata-based delta collection, throttling, retry and final-list consistency checks. Do not discard those safeguards.
- knowledge-gardener.mjs enumerates all unordered article pairs; common-term filtering occurs within the nested loops. PIE engines repeatedly traverse Evidence and segments; scale measurements remain necessary.
- DESIGN.md combines historical candidate, rollout and recovery notes. README contains older snapshot/publication descriptions; later docs must distinguish history from deployed facts.

## Measurement status
Browser timings, memory, current animation performance, scheduled workflow duration and API request counts: **not measured at the pinned commit**. Workflow-run lookup for this exact SHA returned no runs for push/schedule/workflow_run. The README reports historical wandering p95 frame interval 33.4 ms at 1440 px in v0.15.0; it is not current baseline data.

Next capture: [performance rules](../engineering/performance-rules.md). Use synthetic public-safe fixtures for large-scale tests; keep private PIE measurements and data local.

## Subsequent measurement
The separate [2026-12-13 Quick baseline](baselines/2026-12-13-quick.md) is observed at the measurement PR commit. Do not conflate it with the original static inventory SHA.
