# Vivia Architecture Renewal

Status: active execution plan, not deployed architecture. Baseline: 8721d1e3d3d689afa8ff189fb0f588503d007778 (2026-12-13).

## Objective
Cognitive locality: reduce the irrelevant code humans and agents read, the irrelevant modules browsers load, and the irrelevant work scheduled jobs execute. Preserve the diversity of knowledge encounters rather than merging their semantics.

## Non-negotiable invariants
- All 12 tabs and existing hash navigation, including #bottle → #shoreline and #shidoku/<article-id>, remain functional; preserve browser state, accessibility, reduced motion, fullscreen behavior and source links.
- For equivalent seed, input and time, retain intended layouts, article selections, wave events, simulation continuity, and visual material. Performance tuning must not silently change these.
- Preserve existing data inclusion/exclusion rules, source provenance, fallback semantics and last-known-good publication.
- Maintain the public/private boundary of PIE; no local private data or derived profiles in public Git, CI or Pages.
- Approved publication assets at immutable commits remain valid; retain approvals and idempotent write/verification safety.

## Execution backlog

| ID | Scope | Depends on | Exit evidence | Status |
|---|---|---|---|---|
| R00-A | Pin static inventory and add repeatable audit | — | Inventory reproduced from baseline SHA | merged; CI passed |
| R00-B | Browser baseline (all routes; detailed scenes, load, frames, memory); job timing/API counters; synthetic data benchmarks | R00-A | Raw JSON, scenario/environment, commit and samples | quick CI passed and merged (#15); full protocol pending |
| R01 | Establish ownership, rules, index and target design | R00-A | Indexed docs, explicit proposed/observed status, quality gates | merged; CI passed |
| R02 | Mechanical moves by domain; preserve public paths; centralized site staging | R00-B, R01 | Identical public route/data contracts; unit/E2E/visual checks | R02-A merged (#16); R02-B1 merged (#18); R02-B2 merged (#19); Reader placement complete (#20 merged, 47 JS checked, 144 output files matched); remaining pipeline/PIE domain moves are separate |
| R03 | Separate scheduled observation, derive, validation, deployment; fingerprints and publisher coordination | R00-B, R01 | No full tests for unchanged validated code; last-good/overlap tests | R03-A merged (#21), main cold run passed; R03-B1 merged (#22), production cold deployment passed; R03-B2 merged (#23); main push build/deploy and seed sync passed; scheduled warm and multi-writer evidence pending |
| R04 | Experience registry, lazy modules/CSS/data, lifecycle and bounded cache | R02, R00-B | All routes, navigation race, resource leak and request tests | R04-A merged (#24), all-route browser checks passed; R04-B merged (#25), paired transfer comparison passed (55.0% mean reduction); R04-C1 merged (#26), 165 tests and browser gates passed, main deployment passed; R04-D1 merged (#27), 169 tests and published browser race checks passed; R04-D2a merged (#29), 171 tests and ambient observer/frame gates passed; R04-D2b1 merged (#31), 178 tests and navigation lifecycle gates passed; R04-D2b2 merged (#32), 178 tests and relation/fullscreen lifecycle gates passed; R04-E1 merged (#35), corrected browser scheduler gate passed; R04-E2a merged (#37); R04-E2b render hotspot profiling merged (#38); R04-E2b1 stationary terrain-depth reuse candidate, rechecking integrated #42 baseline; module delivery remains open |
| R05 | Profile and optimize map, rail, ripple, wandering, shoreline | R04 | Per-scene benchmark and fixed-seed visual/semantic equivalence | R05-A1 merged (#42), exact field and raster equality, desktop/mobile median kernel reductions 6.8%/7.0%, published browser tests passed |
| R06 | Exact candidate index, PIE segment/cache and incremental processing | R00-B, R01 | Differential equivalence, synthetic-scale timings, privacy and provenance tests | R06-A merged (#34); public 778-article 81.6% and sparse 10k 87.6% median reduction; dense regression noted; PIE scaling pending |
| R07 | Enforce architecture, contracts, docs, performance and visual regression checks | R02–R06 | Automated gates with documented exceptions | planned |

R02 and R03 may proceed independently after baseline measurement when they touch disjoint paths. Split R05/R06 by domain. No phase requires a big-bang rewrite.

## Review and release
One PR per coherent change. For each PR attach: scope, baseline/candidate SHA, changed inputs, test commands/results, before/after measures where applicable, semantic invariants, rollback procedure, and updated docs. An unmeasured gate remains pending, not passed. Repository owner authorized agent-led merges after verified gates on 2026-12-13. Verify the exact PR head and CI results; do not bypass failed/pending gates or broaden deployment scope.

Mechanical moves retain history, keep old public data/asset paths until consumers are verified, and use compatibility facades only where necessary. Rollback: revert the isolated PR; if a new data version was published, restore the last validated manifest/artifact, without replaying Cosense writes.

## Sources and navigation
- [Static baseline](baseline.md)
- [Target architecture](target-architecture.md)
- [Pipeline design](pipeline-architecture.md)
- [Experience runtime](experience-runtime.md)
- [Engineering rules](../engineering/engineering-rules.md)
- [Performance rules](../engineering/performance-rules.md)
- [Documentation rules](../engineering/documentation-rules.md)
- [Machine-readable index](renewal-index.json)

- [Benchmark runbook](../engineering/benchmark-runbook.md)
- [Quick baseline 2026-12-13](baselines/2026-12-13-quick.md)
