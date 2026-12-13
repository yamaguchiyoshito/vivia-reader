# Pipeline architecture (proposed)

## Separate the clocks

| Trigger | Task | Must execute | Reuse if verified |
|---|---|---|---|
| Code PR/push | CI | Changed contract and impacted tests; full suite at release boundary | Dependency installation/cache |
| Daily knowledge sync | Ingest/derive | List consistency, changed bodies, source verification | Unchanged bodies and stable outputs |
| Hourly observation | Observe | Current counters, deltas and history retention | App build and full browser suite |
| Gardener input/time change | Analyze | Candidate calculation if relevant content/policy/time changed | Unchanged features |
| Publication verification due | Verify | Read-only Cosense status, asset integrity, conflict checks | Immutable figure checks with bounded policy |
| Validated component changed | Deploy | Manifest consistency, schema and smoke relevant to composition | Verified code artifact |

Preserve current schedules initially (06:23 JST sync, hourly :17 observe, 20:15 JST Gardener, 20:41 JST verify); optimize the work, not the user's freshness. Do not rely on push events from GITHUB_TOKEN to chain workflows. Explicit workflow_run/reusable workflow/dispatch or a composed job graph must prove trigger behavior. Preview jobs are read-only and never deploy.

## Fingerprint protocol
A task key includes schema version, canonical input digest(s), implementation digest (transitive code/lock/config), policy digest, and an explicit time bucket if time affects semantics. Output manifest includes content digest, source revision, verified code SHA and validation result. Exclude run timestamps from *content identity*, but retain them as observation metadata. Do not skip observation simply because previous source metadata is identical.

Before a task runs: validate inputs, calculate key, check verified output existence and checksum. On a miss, stage output in temp paths, validate, then publish atomically. A missing, stale or corrupt artifact forces revalidation/regeneration; Actions cache is an optimization, not a durable source of truth. Do not publish a mixture of mismatched schema versions or stale code and incompatible data.

## Persistence and concurrency
Coordinate writes to shared main/public state and Pages using one serialization/compare-and-set strategy. Do not rely only on unrelated workflow concurrency groups. Re-read expected source and target revisions before commit; on conflicts recompute or discard stale output, never force-push. Preserve last-known-good data on partial pagination, inconsistent lists, failed API calls or schema failure. Keep public publication ledger approval/verification semantics; no automated write retries after uncertain Cosense writes.

## Performance
Log task name, input key, cache decision, wall duration, request count, retries, changed/total items, output bytes and source revision (no private content). Test no-change, one-change, burst, malformed page, overlap, artifact missing, and policy/schema change. Reuse exact Cosense list results only within a documented freshness/consistency window; retain final-list verification and API throttle. Incrementally maintain Gardener features; recompute globally affected IDF, components, temporal ranks and thresholds as required. Compare exact candidate ranking to reference brute force before adopting an index.
