# Performance verification protocol (proposed)

Budget configuration: [performance-budgets.json](../../config/performance-budgets.json). Values are targets, not measured results. Set blocking thresholds only after R00-B and documented variance.

## Reproducible scenarios
- Browser: pinned browser/Node versions and runner, 1440×900 DPR1 desktop, 390×844 DPR2 mobile, fixed snapshot/seed and cold/warm navigation. Measure per route, network transfer bytes (compressed/decoded separately), request count, first meaningful scene paint using an explicit scene-ready mark, and warm switch p95.
- Animation: 5s warmup, 30s sample, 5 repetitions; report interval p50/p95/p99, long tasks, render CPU time and effective fps. Use deterministic input replay for movement and idle; separately record normal/reduced-motion and constrained CPU. Do not equate render CPU duration with display-frame interval.
- Resources: count active frame callbacks/observers/timers by owner; warm all 12 views, then run 20 identical round trips and compare retained heap at equivalent quiescent points. Record GC/measurement method. Test inactive tabs and hidden document independently.
- Pipelines: sample at least 5 comparable runs where available; report queue vs execution time, step/job durations, API requests/retries, runner minutes, cache decisions, input changed/total counts, bytes and result digests. No-change, one-change, 10% change and full rebuild.
- Knowledge: synthetic 500/1k/5k/10k corpus, compare exact brute-force result with indexed algorithm including ties, frequent terms, disconnected graph, IDF change, deletion and time transition. PIE: synthetic 1k/10k/50k Evidence; verify anchors, coverage, confirmed review history and privacy; no private corpus upload.

## Record
For every sample record code SHA, data hash, schema/policy version, environment, scenario, repetitions, raw values and summary. Store public-safe results as CI artifacts; keep private measurements local. No actual performance result is asserted by this document.

## Acceptance
Performance changes must improve the measured hotspot without breaking semantic or visual invariants. Treat runtime budgets as proposed until baseline; investigate noise and repeat borderline runs. Record approved exceptions and their expiration/owner. R00-B adds runnable browser and pipeline benchmarks; this foundation PR only supplies static inventory tooling and the protocol.
