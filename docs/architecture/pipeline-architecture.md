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

Preserve current schedules initially (04:41 JST library sync, 06:23 JST seed sync, hourly :17 observe, 20:15 JST Gardener, 20:41 JST verify); optimize the work, not the user's freshness. Do not rely on push events from GITHUB_TOKEN to chain workflows. Explicit workflow_run/reusable workflow/dispatch or a composed job graph must prove trigger behavior. Preview jobs are read-only and never deploy.

## Fingerprint protocol
A task key includes schema version, canonical input digest(s), implementation digest (transitive code/lock/config), policy digest, and an explicit time bucket if time affects semantics. Output manifest includes content digest, source revision, verified code SHA and validation result. Exclude run timestamps from *content identity*, but retain them as observation metadata. Do not skip observation simply because previous source metadata is identical.

Before a task runs: validate inputs, calculate key, check verified output existence and checksum. On a miss, stage output in temp paths, validate, then publish atomically. A missing, stale or corrupt artifact forces revalidation/regeneration; Actions cache is an optimization, not a durable source of truth. Do not publish a mixture of mismatched schema versions or stale code and incompatible data.

## Persistence and concurrency
Coordinate writes to shared main/public state and Pages using one serialization/compare-and-set strategy. Do not rely only on unrelated workflow concurrency groups. Re-read expected source and target revisions before commit; on conflicts recompute or discard stale output, never force-push. Preserve last-known-good data on partial pagination, inconsistent lists, failed API calls or schema failure. Keep public publication ledger approval/verification semantics; no automated write retries after uncertain Cosense writes.

## Performance
Log task name, input key, cache decision, wall duration, request count, retries, changed/total items, output bytes and source revision (no private content). Test no-change, one-change, burst, malformed page, overlap, artifact missing, and policy/schema change. Reuse exact Cosense list results only within a documented freshness/consistency window; retain final-list verification and API throttle. Incrementally maintain Gardener features; recompute globally affected IDF, components, temporal ranks and thresholds as required. Compare exact candidate ranking to reference brute force before adopting an index.

## R03-A: exact verification receipt reuse (implementation candidate)

The hourly observation still collects the current data and preserves the existing cadence and deployment trigger. Every run stages a fresh public artifact and validates analytics/latest.json and analytics/history.json. The first optimization deliberately caches only the verification receipt, not a deployable artifact. The key covers all tracked input bytes except those two explicitly schema-checked files, plus Node, runner image, platform, architecture, pinned Playwright version and the staged non-analytics artifact digest. Code, knowledge, tests, config and policy changes invalidate the key; this conservative first implementation also invalidates for docs and other tracked changes.

Only the main scheduled and successful seed-sync-triggered publication runs may reuse an exact main cache hit with a matching valid receipt. Push and manual runs force full verification. Cache miss, expiry, malformed receipt, missing file or mismatched input performs full tests and browser smoke. Save a receipt only after successful full verification and rechecking the fingerprint. PR CI tests decisions using fixtures; it never seeds the main receipt cache. A cache receipt is trusted within the main Actions trust boundary and contains hashes only; it is not an attestation or persistent release record. If an existing immutable cache entry is malformed, full tests continue until eviction or manual deletion. Fresh staging remains mandatory, so a cache hit cannot serve stale site files.

This removes repeated browser setup and model validation on unchanged observation-only refreshes without changing schedules or skipping observation schema checks. Durable runtime savings are not yet measured. Separation of collection/publish, race-safe shared-state persistence, content-based derived-output caching and observation-specific browser coverage remain follow-up work. Do not mark R03 complete on the basis of this change alone.

## R03-B1: independent deterministic derived-output cache (implementation candidate)

R03-A main push [run 49062064403](https://github.com/yamaguchiyoshito/vivia-reader/actions/runs/49062064403) succeeded, recorded a cold validation miss and saved its verification receipt. A real scheduled receipt hit is still unmeasured.

Fragments and seeds now have separate content keys. Fragments depend on landscape and stored body JSON plus their implementation. Synced seeds depend on editorial/seed-state.json (including its asOf) and seed compiler/model; bootstrap seeds instead depend on landscape, shelf, connections and stored body JSON. Both keys cover the shared stage/cache/layout code and Node/ICU/Unicode/locale/platform identity. View counts, unrelated Reader code and other inputs are excluded unless they change an actual dependency. Adding/removing a body, changing rules or changing asOf invalidates the relevant task. Do not freeze the source timestamp for performance: it affects seed age and Gardener temporal ranking.

The cache contains only the explicitly generated public JSON bytes, encoded with their checksums, task name and key. When enabled, restore uses an exact key without fallback prefixes; staged JSON is verified on every hit (including seed mirror equality, mode/source time, and fragment source offsets). Missing, malformed or mismatched content rebuilds using the current generators. An unavailable cache service cannot block the normal build. No cache envelope, editorial state or private content is deployed. Full artifact verification and fresh observation checks still apply. Cache entries are saved by main only after successful verification; PR tests use local fixtures and do not populate production caches. Rebuilds remain the default for local/preview builds unless a cache directory is explicitly supplied.

Measure task wall time, decision and output bytes via DERIVED_TASK. Compare full cold and warm staged output paths/hashes and exercise independent invalidation and corruption recovery. These timings exclude GitHub cache transport, so net workflow improvement must be measured after deployment. The remote cache is disabled by default: set the repository Actions variable VIVIA_DERIVED_REMOTE_CACHE=true only for a measured trial. Local explicit cache reuse is available independently. The existing derivation path remains the default on production runners, avoiding extra network steps where the measured compute saving is below transport overhead. A separate follow-up will eliminate duplicate sync/derive work without changing observation-time semantics. R03 is not complete.

### Observed local result (2026-12-13)

[PR CI run 49062449947](https://github.com/yamaguchiyoshito/vivia-reader/actions/runs/49062449947) at 7ea9f507f172508244948305f5d3c620bb724eea: 144 staged files matched byte for byte across cold, warm, missing and corrupted cache cases. Single recorded cold/warm pair (task-local elapsed time, milliseconds, excludes cache transport and fingerprint planning):

| Task | Cold (build + local cache write) | Warm (read + verify) | Saved |
|---|---:|---:|---:|
| Fragments | 66.99 | 11.55 | 55.44 |
| Seeds | 580.65 | 68.49 | 512.16 |
| Total | 647.64 | 80.04 | 567.60 |

This is not a p95, and cold includes cache write rather than the previous uncached production baseline. The sub-second saving does not justify enabling two remote cache operations on every hourly run without end-to-end evidence. Compare total job time including restore/save and cache-hit rates before enabling it. No repository variable was changed by this PR.

## R03-B2: eliminate repeated analysis and guard public state commits

[PR #22 main run 49062597355](https://github.com/yamaguchiyoshito/vivia-reader/actions/runs/49062597355) passed build and deployment with remote derived cache disabled.

- Synchronization already calls compileLibrary, whose seed validation is required before accepting the source snapshot. Persist its exact serialized state atomically and remove the second identical compilation in the sync workflow. Public staging still independently validates/compiles the source, intentionally avoiding a cross-job cache transfer for sub-second work.
- Knowledge Gardener checks an analysis receipt before all-pairs evaluation. The key includes the complete source bytes (including asOf), implementation hash and Node/ICU/locale. Receipt checks cover both snapshot and latest output bytes. Exact repeat skips analysis, artifact upload and persistence job. An implementation change recomputes; a same-time recomputation preserves the previous observed delta when the structural snapshot remains identical. Conflicting same-time source or damaged prior state is refused; a new source time remains an analysis input. This is not the later algorithmic optimization. Loop observation (scripts/knowledge-loops.mjs) runs after it in the same workflow and writes gardener/loops.json through the same gardener writer; the evaluation brief (scripts/loop-evaluation.mjs brief) follows and writes gardener/loop-brief.json the same way. Neither keeps a receipt; both reuse when the bytes are identical. The artifact and persistence job run when any of the three decisions is analyze.
- All writers (five since R03-C) use tools/persistence/persist-main.mjs with the exact input commit and a fixed output allowlist. For split jobs, the compute job emits its actual checkout SHA and the persist job checks out that SHA before downloading only the intended artifact files. Compare the current main tree against the computation base. Allow advancement only for disjoint known public writer outputs; Gardener additionally protects its upstream seed state. Any other change (including implementation/approval change), same-output update or non-descendant main is rejected. Commit only owned outputs and rebase only over proven disjoint changes; a normal non-force push rejects a race. Do not replay an old result after a rejection. A later invocation recomputes from fresh input.
- This is conservative optimistic concurrency, not a shared queue or guaranteed delivery: simultaneous conflicting writers or code changes can cause a run to fail safely. No external Cosense write is introduced. No automatic retry after an uncertain publication operation. Observer data is validated before its Git commit as well as before deployment.

CI uses local isolated bare Git repositories to prove allowed and rejected interleavings; it does not write to main. The current public seed snapshot provides a reproducible analyze/reuse timing sample. Live multi-writer scheduling and full workflow duration still require observation. R03 remains partially complete until production behavior is verified.

## R03-C: daily regeneration of the public library (implementation candidate)

Until this change `data/shelf.json`, `data/connections.json`, `data/landscape.json` and the trial-reading bodies were one manual snapshot from 2026-12-09, while seeds, observations and Gardener output advanced daily. On 2026-12-19 the shelf held 546 pages and the synced seed snapshot 1006.

`scripts/sync-library.mjs` regenerates them from the same anonymous, read-only Cosense endpoints as the seed sync (page list, title index, page detail). It reuses the existing builders unchanged: `build-shelf.mjs`, `build-connections.mjs` and `build-landscape.mjs` now export the functions their command lines call.

| Output | Rule | Fetches page detail when |
|---|---|---|
| `data/shelf.json` | Every listed page except the excluded system titles; excerpt from the list description, else from the opening lines | The page is new or changed and its list description yields no excerpt |
| `data/connections.json` | Links between shelf pages with the citing line; `linked` from the list | The source page is new or changed, or one of its links gained a target or the target was renamed |
| `data/landscape.json` | Full reclassification of all listed pages; topics and islands are expected to change as the project grows | Never (list only) |
| `data/railway.json` | Every shelf page with the titles it links to, in shelf order; the rail draws all of its networks from this | Never (title index only) |
| `data/strata.json` | The update time and two facts per shelf page version (read by 図鑑 and 庭; 堆層 no longer draws them), as `[updated, embeds an image, body is one sentence of at most 60 graphemes]`; no text is stored | The page is new or changed and the list preview does not prove both facts; at most 60 such bodies per run (`STRATA_FETCH_LIMIT`), the rest wait for a later run and are drawn without grains or lines |
| `data/figures.json` | The first image address of each shelf page for 図鑑, taken from the page list; only `https` addresses on Cosense files, Gyazo and YouTube thumbnails are kept, and no text is stored | Never (list only) |
| `data/galaxy.json` | 銀河の変遷, rebuilt whole on every run from the rail index, the citations and the page list's creation and update times: stars `[id, title, epoch, turned]` in order of birth (`turned` is the number of days after its creation day, in Japan time, on which the page was last updated; 0 when it was not updated on a later day), lines `[a, b, epoch, cited]`, and per epoch the integer positions of the stars born by then. A star is dated by its page's creation time. A line is dated by the identifier of the line that carries the link when that identifier is a time within the life of the carrying page (imported pages and lines have arbitrary identifiers), otherwise by the later birth of its two stars; never earlier than its two stars. Each epoch is laid out from the one before it. Deleted pages and links are absent from every epoch | Never (derived only) |
| `data/named-words.json` | 名の言葉, the words the library named and the later pages that use them. Kept by the library sync from the bodies of changed pages only (at most 60 extra bodies a run); what was read is remembered in `editorial/named-words-state.json`. |
| `data/<id>.json` | Body and first figure of the articles already in `data/catalog.json` | The article is new or changed |
| `editorial/library-state.json` | Title, created, updated and commitId per page, used only to detect change | — |
| `editorial/landscape-history.json` | One summary per structural change of the map: page counts and, per island, its topics with article counts | — |
| `editorial/railway-history.json` | One record per change of the rail: stations, connected stations, sections, every network as busiest station with its station and section counts, and what changed against the previously published `data/railway.json` (sections opened and closed, networks founded, merged, split and dissolved) | — |

Invariants: `data/catalog.json` is never written, so the reviewed trial-reading set stays manual. The rail no longer takes its stations from the catalog: it reads `data/railway.json` and shows every network, with preset geometry for the titles it knows and automatic layout for the rest. A catalog article that was renamed, deleted or whose first line no longer equals its title keeps its previous body and is counted in the run log. Lines that reference a private ChatGPT conversation are excluded from bodies and excerpts, as in the original builders. An empty or incomplete list, a title index that disagrees with the list, a page that changes between list and detail, or a list that changes during collection fails the run and leaves the previous files in place. Output is validated before it is written, and all files are written to a temporary directory before being renamed into place. No page body other than the catalog articles is stored.

A run with no public change produces byte-identical files and no commit. The first run has no state and fetches every page that needs detail; later runs fetch only what changed. Persistence uses the `library` writer of `tools/persistence/persist-main.mjs`, which owns the nine fixed paths above plus already tracked `data/<24 hex>.json` bodies. Observe is triggered by `workflow_run` after a successful library sync, stages the new data and runs full verification because the receipt fingerprint changes.

The landscape history is published as `data/landscape-history.json` and shown below the map (see DESIGN.md, 地図 — 島の変遷). It holds topic names and counts only.

The rail history is published as `data/railway-history.json` and shown below the rail overview (see DESIGN.md, 路線 — 路線の変遷). It holds public page titles and counts only. `scripts/build-rail-history.mjs` repeats the rail view's link rules (system titles excluded; exact title, else the only title that normalizes alike); a test compares its last record with the published index. A record is appended when stations, sections or networks differ from the last record, or a section was opened or closed. The first two records were derived from the two committed versions of `data/railway.json` (commits 20be2d5 and ad72ca2) with their commit times; later records carry the sync time.

### Observed dry run (2026-12-19)

One run of `scripts/sync-library.mjs` against the live public API from a development container, writing to a scratch directory (nothing was persisted): 1033 listed pages, 1030 shelf entries, 547 page-detail requests, 319 cited connections, 471 of 1030 pages mapped onto 36 topics in 7 islands, 75 article bodies; 3 min 14 s wall time. The unversioned page endpoint answers 404 for this project, so detail comes from `/api/pages/v2/`, as in the seed sync.

Compared with the 2026-12-09 snapshot: all 546 earlier shelf entries are still present and 540 excerpts are identical; all 186 earlier connections are still present with identical citations and line ids; 71 of 75 article bodies are byte-identical and 4 differ.

On a site staged from that output: `node --test tests/*.test.mjs` plus the staging tests passed, and `smoke-ripple.mjs` and `smoke-reader-routes.mjs` passed. `smoke-world.mjs` was not usable in that container: it fails on the unchanged data as well, with Playwright 1.63.0 instead of the pinned 1.51.1. Also verified with fixtures: `tests/library.test.mjs` and `tools/persistence/persist-main.test.mjs`.

Not verified: the workflow itself on a GitHub runner, including the persisting push and the Observe run it triggers, and `smoke-world.mjs` on regenerated data.

## P05A — shared excerpt parser

[Core v0.1.0](https://github.com/yamaguchiyoshito/vivia-core/releases/tag/v0.1.0) owns the pure `routeExcerpt` transform. The Reader checkout includes [the pinned module](../../packages/knowledge/excerpt.js) and a [release lock](../../config/vivia-core.lock.json). Only explicit sync and release verification fetch code. No npm dependency, browser request to Core, extra public module or extra build checkout is required.

| Consumer | Preserved Reader behavior |
| --- | --- |
| scripts/build-shelf.mjs | Remove title and private conversation lines, try the opening fallback, request 180 UTF-16 units and two lines. |
| scripts/build-landscape.mjs | Keep page filtering, URL handling, categories and topic ranking here. Request 260 units and four lines. |
| apps/reader/src/data/articles.js | Import and re-export the same function and keep it as the default preview formatter. Page reads, images, DOM and source URL handling stay here. |

Staging replaces exactly one import and re-export pair with the verified source before relocating imports. This keeps the flat articles.js URL, its bytes and the offline Wandering preview parser intact. An invalid pin, modified module or missing bridge stops staging before publication. Library sync checks the module before access. Fragment and bootstrap seed cache keys include the parser, lock and verification tool. Synced seeds still depend on editorial state. The validation receipt covers tracked code and pins.

### Verification and recovery

Run from the Reader root with Node 22. For the initial equivalence test use a separate checkout of [795e7f0](https://github.com/yamaguchiyoshito/vivia-reader/commit/795e7f0743cfbf5e72f607a848ddc1b9bbc1ace2).

```sh
node tools/build/reader-excerpt.mjs check
node --test tests/reader-excerpt.test.mjs tests/library.test.mjs tools/build/*.test.mjs
node tools/build/compare-excerpts.mjs ../reader-before
(cd ../reader-before && node tools/build/stage-site.mjs ../site-before)
node tools/build/stage-site.mjs ../site-after
node tools/build/compare-sites.mjs ../site-before ../site-after
```

The comparison uses the base's 75 public article bodies, both excerpt settings and both complete CLI outputs from the same Node/ICU runtime. Synthetic cases cover filtering and fallback behavior. Only counts, lengths and digests enter the log. The public staging check compares the complete inventory including generated files.

- Offline recovery runs `node tools/build/reader-excerpt.mjs rollback`. It restores the checked-in Reader baseline from tools/build/baselines/reader-excerpt.txt and switches the lock to reader-baseline. The baseline is a frozen recovery fixture from the base commit, lines 9–27. Keep it independent of future releases.
- Return to the pinned release with `node tools/build/reader-excerpt.mjs sync`. Both the release descriptor and module must match the exact commit and local digests before replacement. Use `verify-release` to check without writing. Re-run the comparisons and commit the provider change for a persistent switch.
- This migration requires both providers to produce the original module bytes. Any change to the transform needs a separate compatibility review. Revert the isolated Reader PR to remove the wiring entirely. No article or publication ledger restoration is needed.

## P05B — fragment and seed processing

[Core v0.2.0](https://github.com/yamaguchiyoshito/vivia-core/releases/tag/v0.2.0) owns the following four inputs. [The Reader pin](../../config/vivia-knowledge.lock.json) locks the version, commit, manifest digest, sizes and SHA-256 digests. The excerpt pin stays on v0.1.0. Neither staging nor the browser fetches code.

| Core source under packages/ | Checked-in Reader copy | Responsibility |
| --- | --- | --- |
| parser/fragments.js | packages/knowledge/core/parser/fragments.js | Japanese segmentation, exact original spans and IDs, index validation, excerpt recovery |
| model/seeds.js | packages/knowledge/core/model/seeds.js | Normalization, character count, classification and library integrity |
| parser/node/seed-compiler.mjs | packages/knowledge/core/parser/node/seed-compiler.mjs | Node-only extraction, provenance, deduplication and compilation |
| model/schemas/epistemic-seed.schema.json | schemas/epistemic-seed.schema.json | Individual seed v1 contract at its existing Reader path |

Reader injects the permitted ranges, kinds and origins. The original fragment and seed entries own selection, timing, age bands, recent history, loading and recovery. [The compiler adapter](../../scripts/seed-compiler.mjs) owns exclusions, opt-out tags, the explicit seed page and policy version. Unchanged extraction rules retain policy version 1. Bump it when extraction semantics change so incremental sync revisits unchanged pages. The schema constrains seed and article ID syntax more strictly than runtime validation. The library validator also checks unique normalized text, valid pages and edges, source mode and UTF-16 spans. Core tests exercise both contracts.

[Staging](../../tools/build/stage-site.mjs) verifies the local assets and replaces the exact adapter imports with marked Core source regions in fragments.js and seed-model.js. The two original flat file digests are frozen in stage-site.test.mjs. Node code and the schema stay outside the published inventory. Changes to bridge syntax or Core regions require review against the pre-change site.

### Cache and verification

Fragment keys include the parser. Seed keys include the model, schema and Node compiler in both modes. A pin or verifier update invalidates both keys. Synced seeds depend on the saved editorial state. Bootstrap uses the public snapshot. The lock and all four regular, tracked files must pass verification even on a cache hit.

Use Node 22 in a full checkout. For a later upgrade, copy the four assets from a single release to the paths above and update the pin in the same PR. Verify the tag and exact commit against the local digests before adoption. Keep the previous checkout in a separate worktree. For the initial migration use the following commands.

```sh
git worktree add --detach ../phase1 40feea4a030ff4900ac0cfc0f780475a6675e9e2
git worktree add --detach ../before-p05b e1fdd5a8f263777612879620cca0b260d8eace30
node tools/build/reader-knowledge.mjs check
node tools/build/reader-knowledge.mjs verify-release
node --test tests/*.test.mjs tools/build/*.test.mjs tools/persistence/*.test.mjs
node tools/build/compare-knowledge.mjs ../before-p05b ../phase1/data --phase1
node tools/build/compare-knowledge.mjs ../before-p05b
(cd ../before-p05b && node tools/build/stage-site.mjs ../old-site)
node tools/build/stage-site.mjs ../new-site
node tools/build/compare-sites.mjs ../old-site ../new-site
```

The fixed input contains 1,376 pages, 1,443 fragments and 1,716 bootstrap seeds. The PR base contains 1,395 pages, 1,456 fragments and 1,731 bootstrap seeds. Compare original slices, IDs, fallback with and without Intl.Segmenter, order, CLI bytes and mirror. In both comparisons the synced path uses the same pre-migration records (11,145 seeds) and checks their provenance. The saved state omits the original full bodies. Routine synchronization may change output counts and timestamps after deployment.

### Rollback

Revert the isolated P05B squash commit on a new branch with `git revert <P05B-squash-sha>`. The old Reader implementation and build scripts are self-contained. Leave editorial state, article data, P05A and UI pins intact. On the migration PR, CI reverses the diff in a separate worktree, checks the entire tree against the base, then stages and compares every file offline. On later rollbacks compare both implementations with the same data checkout and run the Reader smoke tests. No Core release removal or source write is required.

## P05C — directed links and citation context

[Core v0.3.0](https://github.com/yamaguchiyoshito/vivia-core/releases/tag/v0.3.0) supplies two graph modules. [An independent lock](../../config/vivia-graph.lock.json) pins their version, commit, manifest digest, sizes and content hashes. The excerpt and seed pins remain on v0.1.0 and v0.2.0 respectively. The shared [release verifier](../../tools/build/core-release.mjs) checks the tracked copies offline. Explicit release checks also compare the tag assets to the source at the pinned commit. If the raw host returns 502, 503 or 504 twice, the last attempt uses the GitHub Contents API with the same commit and path. A digest mismatch always fails the check.

| Core file under packages/knowledge/core/graph/ | Reader entry | Boundary |
| --- | --- | --- |
| relations.js | [relations.js](../../apps/reader/src/data/relations.js) | Core builds pages, the ID map, incoming membership and outgoing references. Reader keeps article access, fallback excerpts, images, ranking, session state and DOM. |
| connections.js | [build-connections.mjs](../../scripts/build-connections.mjs) | Core resolves exact and unambiguous normalized titles and extracts the first matching context. Reader supplies lines, reads files, writes the output, and owns incremental reuse in sync-library.mjs. |

The existing CLI arguments and citation and buildConnections exports are preserved. [The graph adapter](../../tools/build/reader-graph.mjs) verifies both copies and inlines the pinned relation construction into the flat browser module. The original digest is part of the staging test. Neither graph module is requested separately by the browser. The library workflow checks the pin before any external read. Existing citation semantics and the incremental state version are unchanged.

### Equivalence

Use Node 22 and a full checkout. The baseline for this migration includes the P05B seed refresh. Keep both worktrees separate.

```sh
git worktree add --detach ../graph-phase1 40feea4a030ff4900ac0cfc0f780475a6675e9e2
git worktree add --detach ../graph-base 104ac8ef9b8d01ab13c5ac65f9cab1e0baeec891
node tools/build/reader-graph.mjs check
node tools/build/reader-graph.mjs verify-release
node --test tests/*.test.mjs tools/build/*.test.mjs tools/persistence/*.test.mjs
node tools/build/compare-graph.mjs ../graph-base ../graph-phase1/data
node tools/build/compare-graph.mjs ../graph-base
(cd ../graph-base && node tools/build/stage-site.mjs ../graph-old)
node tools/build/stage-site.mjs ../graph-new
node tools/build/compare-sites.mjs ../graph-old ../graph-new
```

| Snapshot | Books | Incoming IDs | Sources | Directed edges with saved citations | Contexts checked against public bodies | Source body unavailable |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Phase 1 | 1,376 | 258 | 303 | 442 | 97 | 345 |
| PR base | 1,395 | 261 | 306 | 447 | 97 | 350 |

The [comparison](../../tools/build/compare-graph.mjs) serializes Map and Set iteration order, retaining every saved citation and original line ID. It rebuilds the topology using the published railway title index and linked membership. Public article files retain text without original line IDs. For both implementations the CLI comparison assigns synthetic line numbers to the same 75 bodies. Only available source contexts can be compared to the saved text. The other references retain their saved citation checks. The logs contain counts and hashes.

### Rollback and upgrades

Revert the P05C squash commit on a branch and rebuild with the same data. CI rehearses this by applying the reverse patch to a separate worktree and checking the entire tree and staged inventory. Preserve later library and seed snapshots. For an upgrade, verify both copied modules and their pin together. Reassess incremental citation reuse before adopting any change to link resolution or citation semantics.

## P05D — anonymous Cosense reads

[Core v0.4.0](https://github.com/yamaguchiyoshito/vivia-core/releases/tag/v0.4.0) supplies the two modules in [the Cosense pin](../../config/vivia-cosense.lock.json). The Reader keeps the existing excerpt, seed and graph versions. Both sync workflows verify tracked regular files, sizes and SHA-256 digests before running the sync entry points. An explicit release check compares downloaded bytes with the pinned commit. The modules are absent from the staged browser inventory.

| Owner | Path | Contract |
| --- | --- | --- |
| Core | packages/knowledge/core/cosense/node/public-reader.mjs | Anonymous GET, timeouts, retry limits, page counts, ordered page and title indexes, duplicate and cursor checks |
| Core | packages/knowledge/core/cosense/public-page.js | Encode the title as one path segment and validate public library detail responses |
| Reader | [public-cosense.mjs](../../scripts/public-cosense.mjs) | Bind the public project, existing user agent and the two detail call patterns |
| Reader | [sync-library.mjs](../../scripts/sync-library.mjs) | Catalog allowlist, private-line removal, article and texture budgets, history, snapshot comparison and library persistence |
| Reader | [sync-scrapbox.mjs](../../scripts/sync-scrapbox.mjs) | Seed eligibility, source commit checks, reuse and removal, closing page scan, validated state replacement and compatibility exports |

Only the three canonical public read paths for the configured project are accepted. Credentials are omitted and redirects are rejected. A request has a 30-second timeout and at most four attempts. HTTP 429, server failures and transient transport or JSON errors use waits of 1, 2 and 4 seconds unless a positive Retry-After in seconds overrides the wait, capped at 60 seconds. Other client errors stop immediately. Page and title scans each allow at most 1,000 batches with 350 ms between them. Reader retains its 300 ms detail throttle. The two sync jobs share the vivia-public-cosense-read concurrency group to avoid overlapping requests on a shared-code push. Their separate schedules, optimistic main writes and Pages workflow remain in place.

The library requires matching page ID, title and update time and nonempty lines carrying text and line IDs. Seeds additionally check the commit if both versions specify it and can retain a null line ID. The two consumers own their distinct eligibility rules and compare a second list with the initial snapshot before writing. A rejected read leaves the previous published state in place. Capture authentication and publication are outside this dependency.

### Verification

Use Node 22 with a separate checkout of the pre-migration Reader. The [offline replay](../../tools/build/compare-public-reader.mjs) injects identical synthetic, paginated responses and clocks into both versions. Compare request and wait order, serialized results and persisted bytes. Each consumer runs 12 cases, including eight expected refusals. The scenarios cover initial, warm and incremental runs, deletions, missing or duplicate rows, missing links, cursor cycles, 403, changed detail, changes during collection and the two distinct detail rules. Core tests cover 429, retries and hard limits. [Reader tests](../../tests/reader-cosense.test.mjs) also invoke both CLIs against a simulated access denial in scratch directories.

```sh
git worktree add --detach ../read-base 67d49ed4d3c64742415069a7e2eab7c73bb2d431
node tools/build/reader-cosense.mjs check
node tools/build/reader-cosense.mjs verify-release
node --test tests/*.test.mjs tools/build/*.test.mjs tools/persistence/*.test.mjs
node tools/build/compare-public-reader.mjs ../read-base
(cd ../read-base && node tools/build/stage-site.mjs ../read-old)
node tools/build/stage-site.mjs ../read-new
node tools/build/compare-sites.mjs ../read-old ../read-new
```

### Recovery

For a future upgrade replace both local assets and their lock together. For a reversal of this migration, revert the P05D squash commit on a new branch and keep all subsequent library, seed and history snapshots. The migration CI reverses the isolated patch in a separate worktree, verifies its tree against the base and compares staged output offline. No operation on Cosense or on a prior Core release is required.

## Publish checks in parts (2026-12-29, implemented)

The browser checks were nearly all of a publish: 12 to 18 minutes of 13 to 19, on one runner, in order (runs 52430169509, 52430491840, 52451180182). The site itself stages in 3 seconds. Three changes shorten the wait; the first removes nothing.

- **Parts.** `scripts/smoke-reader-routes.mjs` is cut at `// part:name` marks into the parts named in `scripts/smoke-parts.mjs`; the scene scripts form one more part. `observe.yml` stages once, hands the staged files to one runner per part, and runs the model tests beside them. `tests/smoke-parts.test.mjs` fails if a check sits outside every part. A new check goes inside a part; a new scene script goes in `SCENE_SCRIPTS`.
- **Only what changed.** `tools/build/select-checks.mjs` compares the commit on Pages (the latest successful `github-pages` deployment) with the commit being published. A change that stays inside one screen's own folder runs the parts that name that screen, and always `routes`, which opens every screen once. Documents, node tests and the two observation files need no browser part. Everything else runs every part: shared sources, data, tools, workflows, a screen that another screen reaches into, a shared line of the contract, an unreadable or unrelated published commit. A manual run (`workflow_dispatch`) runs every part.
- **Quick run.** Publishing sets `VIVIA_SMOKE_QUICK=1`: each check at the 390 width only, and the 星空 motion check stops after its quiet first minute. Not checked when publishing: the 768 and 1440 layouts, the sky's three-minute adaptation and its meteor.

The full run is `Diurnal environment preview` (every part, every width, the whole sky) on a branch before the merge, or a manual run of `Observe and publish vivia`. What the quick run and the selection give up is exactly what those two still cover, so a desktop-only regression merged without the preview is published unchecked.

Measured on the branch (same workflow, GitHub-hosted runners): one runner 11 min 52 s (run 52435288641); seven parts 3 min 23 s (run 52460606415); nine parts with model tests beside them 3 min 22 s (run 52462156436; the longest part varied from 2 min 8 s to 3 min 6 s between the two runs). The quick run of all nine parts took 2 min 20 s (run 52463360968; the longest part, `water`, 1 min 51 s, the others about 1 min), and the selection step read the published commit there. The two longest parts of the quick run were then cut again (`cities` from `maps`, `lifecycle` from `water`), eleven parts in all.

## A late run does not publish over a newer one (2026-12-29, implemented)

On 2026-12-29 the run for commit ccd1a14 published at 12:27 UTC, and a re-run of an earlier push (ff2879b) published at 12:28 over it: three merged changes left the site for ten minutes, until a manual run put them back (run 52520957968). The `vivia-pages` concurrency group keeps runs from overlapping but does not keep an older commit from publishing later.

`tools/build/publish-guard.mjs` runs in the publish job just before the deployment. It reads the commit on Pages (the latest successful `github-pages` deployment, as `select-checks.mjs` does) and skips the deployment when that commit already contains the one this run built and is not the same commit. The run still ends green, with a notice that names the newer commit. When either commit cannot be read or compared, it publishes as before. A newer build whose checks failed never reached Pages, so an older good build is still published in that case. The deployment record names the commit that started a run; an hourly or manual run adds its observation commit after that, so the site can be slightly ahead of the record. The guard then errs toward publishing, never toward skipping a newer build. Not covered: two deployments started within the same seconds, which the concurrency group already prevents. `tests/publish-guard.test.mjs` holds the decision and the order of the two steps.

## Built modules (2026-12-29, implementation candidate)

Staging no longer copies each reviewed JavaScript source to a flat public name and rewrites its imports by table. `tools/build/bundle-reader.mjs` builds them with Vite (a build-time tool only; `package.json` pins it and the Reader still ships no runtime dependency). Nothing under `apps/` or `packages/` changes for this.

- **One module stays one module.** The build keeps a public module per reviewed source (`preserveModules`), with the public names of `config/public-site-layout.json`. What a screen loads, and when, is what the source imports say; no screen's code is merged into another's.
- **The address is the version.** Each module is published at `m/<hash of its content>/<public name>`. A module that did not change keeps its address across publishes, and a changed one gets a new address, so a returning reader never mixes an old module with new ones. The `?v=` strings in the sources are ignored by the build and do nothing; removing them is a later, separate change.
- **The old addresses still answer.** Every public name remains at the site root as a two-line module that passes on the built one (`export * from "./m/<hash>/name.js"`). A check, a tool or a cached page that asks for `./map.js` gets the same module instance the app uses.
- **Only reviewed sources.** A module that is neither in the layout nor one of the pinned Core modules fails the build (`Unreviewed public module`). The three verified replacements (relations, fragments and seeds, excerpt) are no longer spliced into text: the build follows the same imports to the pinned sources, and staging still runs each replacement's structural and lock checks.
- **Data stays beside the page.** `data/resources.js` finds `data/` next to its own file. A built module sits two folders down, so the build rewrites that one expression to the site root; the build fails if the expression is not found exactly once.
- **Provisioning.** `stage-site.mjs` runs `npm ci --ignore-scripts` when the bundler is absent, so every workflow that stages keeps its single command.

`importRelocations` is gone from the layout file, and staging refuses a layout that brings it back. The sources no longer write `?v=` on module specifiers: a specifier with a query is another module to Node and to a browser, so `tests/frame-scheduler.test.mjs` fails on one. A new screen adds its files to `files` and nothing else. The `?v=` on the style sheets and the entry script in `index.html`, and on data snapshots, is unchanged.

Checked locally on the candidate: everything but JavaScript is byte-identical to the legacy layout (index.html differs only in its entry tag); 134 modules built; a second staging gives the same inventory; all 35 routes open; the unit suite passes except the one test that needs full git history; the publish checks pass part by part in the quick run except `smoke-world.mjs`, which fails on this machine at the same two「小径へ」buttons on main as well. Not checked here: the full-width run (CI's `Diurnal environment preview`), Safari, a device, GitHub Pages itself.

Rollback: revert the commit. The sources were not changed, so the previous staging works as before.

## React shell (2026-12-29, implementation candidate)

The shell (wordmark, packs and their shelf, day and night, the tabs, and the empty frame of each screen) is drawn by React 19. Nothing a screen draws inside its frame is React's, and no file under `apps/reader/src/experiences/` changes.

- **Two modules.** `app/index.js` decides one value, `view` (the route, whether the shelf is open, where the keyboard goes next), exactly as `show()` decided it before. `app/shell.js` draws that value and reports what the reader did. `shell.js` is plain `createElement` calls, so it stays ordinary JavaScript for the syntax check, the layout list and Node.
- **The page's contract is unchanged.** All 35 frames stay in `<main>` and the unselected ones carry `hidden`; the tab links keep their ids and attributes; `index.html` is not edited and still arrives with the first visit's header written in it. React draws the same header in its place and the frames in `<main>` in one synchronous step.
- **`lifecycle.js` is unchanged and still owns every screen.** After React has drawn a route, one layout effect runs the old steps in the old order (appearance, focus, tab strip, header height, title, `lifecycle.select`). React's `<Activity>` is not used: it runs the same cleanup for a screen that rests and a screen that is removed, hides by style rather than by `hidden`, and would have replaced a module that five test files cover.
- **React as public modules.** `react`, `react-dom` and `scheduler` are pinned in `package-lock.json` and published one file per module as `vendor-*.js`, by the same rule as the Reader's own modules. 70 kB gzipped, loaded once with the shell.

Checked locally on the candidate: the unit suite; every part of the publish checks in the quick run (`smoke-world.mjs` fails on this machine at the same two「小径へ」buttons as on main); the header compared with the current build in 36 states (six screens, two widths; at rest, shelf open, after switching to night): identical pixels. Not checked here: the full-width run, Safari, a device, a screen reader.

Rollback: revert the commit.

## Shared outer parts, first screen (2026-12-29, implementation candidate)

`apps/reader/src/ui/parts.js` holds what a screen repeats around its scene: the head line (`ViewHead`), an icon button, the small sheet for one chosen thing (`Sheet`) and the legend (`Legend`), with their styles (`PARTS_CSS`, night tone). 灯火 is the first screen to use them.

- **A screen moves by itself.** The registry and `lifecycle.js` are unchanged: `mountTown(panel, data, scope)` still mounts into its frame. Inside its shadow root the screen starts its own small React root, drawn before `mountTown` returns, and unmounted when the screen is disposed. Other screens are untouched.
- **Scene and surroundings are apart.** `town/scene.js` is the painting and the water's motion, as it was, with no React in it; it is given the elements and returns `choose(id)`. `town/index.js` is the head line, the lights' buttons, the sheet and the legend, and the state that joins them (which light is chosen, whether the legend is open).
- **Same page.** The elements keep their class names (`town-head`, `town-card`, `town-info`, `town-legend`) beside the shared ones, so the publish checks are unchanged. Nothing was made uniform: the sheet's padding and corner radius are 灯火's own values, which seven screens share; the other screens' variants are for a later, separate decision.

Checked locally: the unit suite; the publish checks (the part that covers 灯火 at every width, the rest in the quick run; `smoke-world.mjs` fails here as on main); 灯火 compared with the current build in 14 states (at rest, a light chosen, another light, legend, keyboard choice, sheet closed, fullscreen; 1440 and 390, clock fixed): identical pixels, focus and pressed state. Not checked here: Safari, a device, a screen reader.

## Shared outer styles, by class name

`apps/reader/src/ui/style.js` holds the styles of the outer parts (`PARTS_CSS`: `vv-head`,
`vv-icon`, `vv-sheet`, `vv-legend`) and has no React in it. `ui/parts.js` re-exports it and draws
the same classes. A screen that still builds its own elements takes the styles by putting the
shared class beside its own (`vv-head cities-head`) and states only where it differs, such as the
width of its legend. Its own class names stay, so the checks that find elements by them do not
change. Town, cities and section take the head line, icons, sheet and legend this way; airships,
sprawl, towers and weight take the head line and legend (and the legend icon, except weight). The
light sheets of those four still state their own rules. `tests/view-head.test.mjs` accepts a head
row either stated in the screen or taken from `ui/style.js` together with the `vv-head` class.

## Second screen with React outside: cities

`experiences/cities/scene.js` is the picture only: the cut paper, the passage between places, the
folds, and where the traveller is. It owns that state and tells what stands around the picture as
one plain value (`onView`): the sentence, the pages that can be pressed, which icons there are,
the words of the city, what is chosen, whether it is moving. `experiences/cities/index.js` draws
that value with React and the shared parts, inside the screen's shadow root, as town does. The
scene tells from outside React (a frame, a resize), so the outer part draws each value before the
scene goes on (`flushSync`), except the first one, which arrives while React is still starting.
Class names, `data-kind`, `data-stop`, `data-moving` and `data-painted` are as before, so the
checks did not change. `ViewHead` takes `live` for a head line that is announced, and `Sheet`
leaves out the line of numbers when there is none.

## Third screen with React outside: section

`experiences/section/scene.js` is the picture and its state (near or far, the first scene, what is
chosen), told as one value; `experiences/section/index.js` draws the head line, the icons, the
marks over shafts and boxes, the sheet and the legend. A mark is placed with the same words the
scene always wrote (`style.cssText`), so its place is the same to the last digit. One thing is
not as before: the marks are no longer made anew each time they are placed, so the keyboard focus
on a box stays where it was when the sheet is closed with Escape, when the legend opens, when a
picture arrives and when the size changes. Before, it fell back to the page. `Sheet` takes `style`.

## Fourth screen with React outside: towers

`experiences/towers/scene.js` is the picture and its state (the chosen word, near or not, the
legend, because a tap on a wall closes it). `experiences/towers/index.js` draws the head line, the
icon, one button for each word, the sheet and the legend. The scene still lays each word's button
on its name as it paints, every frame of a walk, and marks the chosen one: where a word stands is
part of the picture. The sheet is this screen's own, with the pages that used the word, and keeps
its light tone and its own rules; it takes the place the scene works out for it.

## Fifth screen with React outside: sprawl

`experiences/sprawl/scene.js` is the picture and its state (the valley, the chosen word, near or
not, the windows gone through, the legend). `experiences/sprawl/index.js` draws the head line, the
icon, one button for each word, the window's button, the sheet and the legend. The scene still
lays each word's button on its tower and the window's button on the window as it paints, and
writes what that button says: where they stand is part of the picture. The head line (how many
windows were gone through) and the sheet come to React as values. The sheet is this screen's own
and keeps its light tone. A key goes to the scene first (any key ends the opening); React moves
the focus back to the icon only when Esc closed the legend.

## Sixth screen with React outside: airships

`experiences/airships/scene.js` is the picture (WebGL) and its state (the chosen ship, the
legend, the standing place). `experiences/airships/index.js` draws the head line, the icon, one
button for each ship, the sheet and the legend. The scene still lays each ship's button on its
ship as it paints and marks the chosen one, and takes a click on a button itself, before the
stage does. The head line also carries what the scene has to say when it cannot draw. The sheet
is this screen's own and keeps its light tone; it is no longer made again at every new size, so
the focus stays on its close button through a resize.

## Seventh screen with React outside: weight

`experiences/weight/scene.js` is the picture (WebGL2), the viewer's moves (pressing, dragging, the
wheel, the keys) and its state. `experiences/weight/index.js` draws the head line, the icon, one
button for each listed page, the three places to stand, the sheet and the legend. The scene still
lays each page's button on its house, marks the place to stand and paints its small picture, and
moves the title under the pointer: these follow a hand that is still moving. The sheet comes to
React as a value (what it says, the way along the rope, where it lies) and is this screen's own.
The city is built before React draws, because the list of pages comes from it. When the picture
cannot be drawn, the scene says so and React shows the one sentence in the stage.

## Eighth screen with React outside: maze

`experiences/maze/scene.js` holds the walk, draws it, and lays the rooms, the doors and the words
left in the walls over the picture: they are made again at every step and follow every frame, so
they stay the scene's. `experiences/maze/index.js` draws the head line, the two icons, the sheet,
the sentence for a screen reader and the note. A sheet (a room, the first room, the way carried
out) comes to React as a value: a title or a link, a line, and what can be done from it; it is
made anew each time it is shown. The head line is told only when it changes, because the scene
reckons it at every frame of a walk. This screen keeps its own style module and does not use the
shared parts.

## Ninth screen with React outside: zenji

`experiences/zenji/scene.js` lays the surface, plays it and sounds it. It also writes the figures
(the head line, the plate, the ends of the band) and the marks of the controls (pressed, label,
disabled, the value of the band) straight into the elements React made, because they change at
every frame of a play; React draws those elements once and never gives them children or changing
attributes of its own. `experiences/zenji/index.js` draws the frame around the surface and the
sheet of a page, which comes as a value and is made anew each time it is shown. This screen keeps
its own style module and does not use the shared parts.

## Tenth screen with React outside: offing

`experiences/offing/scene.js` paints the islands and the sea of cloud, takes the reader's hand
(drag, press, keys) and plays the days. It writes the sentence of the head, the card of a room
(text, link, place) and the band of time straight into the elements React made, because they
follow the picture frame by frame; React draws those elements once and leaves them alone.
`experiences/offing/index.js` draws the frame and holds the one thing that is plain state: whether
the legend is open. The islands are worked out once in `mountOffing` and given to both.

## Eleventh screen with React outside: wall

`experiences/wall/scene.js` draws the wall (WebGL2), moves the lamp and the eye, and takes the
press on the wall and the keys of the list. It tells one value: which way the step goes, whether
the legend is open, whether the card is shown, the page the lamp is on, and the note.
`experiences/wall/index.js` draws the head line, the two icons, the card, the legend, the list of
pages and the note from that value. The scene marks the pressed page in the list and moves the
tab stop itself. `wallGeometry` and `TIMING` are passed on from `index.js`. With this, every
screen that had a card of its own has its outer parts in React.

## Screens without a card: corner

The screens that have no card follow the same split. `experiences/corner/scene.js` loads the
frames, sets the sentence on the lit wall, takes the walk (wheel, keys, drag) and the turn into
another alley, and shows and fills the link over the sentence, the icon for the next alley, the
spoken line and the note itself. `experiences/corner/index.js` draws the stage, the three icons
and the reading guide; the only state React holds is whether the guide is open. Ids and class
names are as before.

## Screens without a card: platform

`experiences/platform/scene.js` holds the WebGL picture, the clock of one train (coming in,
standing, leaving), boarding, and the head line, the slip and the list of pages, which it writes
itself as the train moves. `experiences/platform/index.js` draws the stage, the icons, the slip,
the list's frame and the reading guide. React holds whether the guide is open; Escape puts the
guide away first and otherwise asks the scene to let the reader off the train.

## Screens without a card: seatrain

`experiences/seatrain/scene.js` keeps the ride: the clock, the two views, the words, the
controls, the tag of a house and the list of stations, all of which it writes itself.
`experiences/seatrain/index.js` draws the head line, the stage with its controls and the legend.
React holds whether the legend is open; Escape puts the legend away first and otherwise asks the
scene to close what is open, innermost first.

## Screens without a card: galaxy

`experiences/galaxy/scene.js` keeps the picture, time, the view, the search and the sheet of a
chosen star, which it fills itself. `experiences/galaxy/index.js` draws the head line, the icons,
the band of time, the legend, the chronicle and the key below. React holds whether the legend is
open and which of the two readings is shown (the galaxy, or 星座 from an observer); the scene says
when that changes, and asks for the legend to be put away when the sheet opens or full screen
ends. `bindFullscreen` is called from `index.js`, at the point where the scene asks for it.

## Screens without a picture: observe

`experiences/observe/index.js` has no scene: the screen is numbers and bars, so all of it is
React. The period chosen is the only state, and the report is worked out from it when it is drawn.
`mount` reads the two analytics files as before and draws each stage before the next read begins.

## Screens without a picture: zukan

`experiences/zukan/index.js` has no scene either: the cards are elements, so all of it is React.
The state is the grid settings, how many cards are shown, and how many times the cards were laid
out anew (a new sort or order starts from the first 120 with fresh cards, as before). A range
keeps its value in the element, set after each draw, so that no `value` attribute appears.

## Screens without a head line: fog

霧中 has no head line or legend: around the picture there is only the line that says what is
happening (searching, nothing found, could not read, try again). `experiences/fog/index.js` draws
the stage and that line; `experiences/fog/scene.js` keeps the fog, the words and the held word.
The screen is built anew at each activation, straight in the panel as before. Leaving is told from
inside the shell's own drawing, so the root is taken down in a microtask and the panel emptied
after it: emptying the panel first makes React fail on a node that is already gone.

## Screens whose head comes from frame(): discovery

発見 takes its head row and paper from `data/relations.js` `frame()`, which is pinned and stays as it
is. `experiences/discovery/index.js` draws the stage inside it once (the two sides, the space
between them, the two arrows, the text for copying by hand); `experiences/discovery/scene.js`
writes the pair, moves it and copies. React keeps no state here. The first pair was always set
while the stage was out of the document, so nothing moves on opening; the scene takes the stage
out for that one call to keep it so. The preview card is not React's: the scene puts it before
the stage, where it stood.

## Screens without a picture inside frame(): islands

浮島 has no picture. Its head row and paper still come from the pinned `frame()`; everything
inside is React in `experiences/islands/index.js`. What the screen shows is worked out in one
place (`view()` in `mount`) and handed to React whole. Each drawing carries a new key, so the old
screen is taken away whole and nothing typed, opened or focused carries over, as before. The
preview card is not React's: it is closed before every drawing, which puts it back beside the
content.

## Screens without a picture inside frame(): trail

道筋 is the same kind as 浮島: the pinned `frame()` gives the head row and paper, and
`experiences/trail/index.js` draws the rest in React. The tools stay on the page, so the pressed
button keeps the focus; the stops and the sentences carry a key per drawing and are made anew for
each pair, which also binds the preview to each title once. Whether the route stands upright is a
second state, set from the width and the length of the route.

## Outer parts in React: traces

覆字 follows 全字. `experiences/traces/scene.js` keeps the surface, the band of days, playing, the
view and what is chosen, and writes what changes with every frame (the line of numbers, the band,
the play, repeat and tone buttons) straight into its element. `experiences/traces/index.js` draws
the head, the sheet for one write, the list of words and the settings. The scene tells React each
of those three on its own (`tell({sheet|list|setup})`), with a number that makes the part anew when
its content is drawn again, so focus and what stays in a hidden part are as before.

## Outer parts in React: branches

冬梢: `experiences/branches/scene.js` keeps the wood, the gaze and what is chosen, and writes what
follows the picture frame by frame (where the two tags stand and whether they and the word are
seen) straight into the elements. `experiences/branches/index.js` draws the page around it: the
line that says what is there, the way back down, the two lists, the tags, the note. The scene tells
React only the parts that change (`show(next)` is merged), so a part out of sight keeps what it
last held. React sets no handler: the stage is the control and the scene listens on it.

## Outer parts in React: garden

石庭: `experiences/garden/scene.js` keeps the picture (the sand, the stones, the veranda), the
composition for a width class, the chosen stone and the sand on its way, and writes what follows
the light and the size (the colours handed to the page, the picture coming up once it is whole)
straight into the elements. `experiences/garden/index.js` draws the page around it: the one row
above, the stones as buttons, the words about the chosen stone, the key. The scene tells React two
things, `list` when the composition changes and `say` each time it paints; both carry a number, so
the buttons and the words are made anew as before. The garden keeps its own switch
(`bindFullscreen`), called from index.js. With no topic there is no stage and no scene.

## Outer parts in React: dive

水底: `experiences/dive/scene.js` keeps the lake (the water, the letters, the bubbles, the weed)
and the course of one dive. `experiences/dive/index.js` draws the elements round it, with the ids
they had: the two canvases, the titles, the way up, the still sentences, the hint, the link. The
scene finds them by id as before. What it lists it tells React (`tell({titles|lines|still})`, each
with a number so the list is made anew); what follows the dive (what is hidden, the hint, the link)
it writes straight into the elements. A pressed title goes back to the scene as `pick`.

## Outer parts in React: seams

継目: `experiences/seams/index.js` draws the frame once (the row above, the strip, the bar of
orders, the place where a pair is read, the dialog, with the ids they had) and sets no handler.
`experiences/seams/scene.js` keeps the table: the order of the papers, the strip and its seams,
the pair being read, the dialogs. It finds the elements by id as before and fills what changes
with the order and the choice. Here React holds only the frame: the papers and the pair are laid
out by measuring what was just written, so they stay with the scene.

## Screens without a picture: shelf

書架 has no picture, so `experiences/shelf/index.js` is React throughout: `Shelf` (the head), `Day`
(the books of one day, the slip, the days below) and `Book`. Each choice of day makes the whole
shelf anew (a key that counts the draws), as the shelf was written again before, so scroll and
focus are set by hand afterwards as they were. Two things stay outside React's hands. The slip
follows the book under the pointer, so `Day` writes it straight into the elements. And the pointer
arriving is heard on each book itself (`pointerenter`), because React hears no arrival when the
shelf is made anew under a still pointer.

## Outer parts in React: rain

雨景: `experiences/rain/index.js` draws the frame once (the controls above, the three canvases,
the place for the falling titles, the preview, the settings sheet) and sets no handler.
`experiences/rain/scene.js` keeps the rain: the land and the water, the titles and their
depths, the preview, the settings, and the switch to the whole screen, which is the rain's own.
It finds its elements in the shadow root as before. The titles are placed frame by frame and
measured as they are written, so they stay with the scene. `autofocus` on the sheet's close
button is set as an attribute by hand, since React would focus the button at once instead.

## Outer parts in React: strata

堆層: `experiences/strata/index.js` draws the frame once (the sentence above, the three pictures
of distance, the way to read it, the section and the list beside it, the note) and sets no
handler. `experiences/strata/scene.js` is handed those elements and fills the layers, the list,
the sentence and the note, and keeps the distance and the chosen page. The layers are measured
as they are laid and their bands are kept from one distance to the next so that they can be
seen to move, so they stay with the scene. The view keeps its own switch (`bindFullscreen`),
which index.js calls when the scene asks for it. With no dated page there is no section and
no scene beyond the one sentence.

## Outer parts in React: rail

路線: `experiences/rail/index.js` draws the frame once (the heading, the row of controls, the
diagram's canvas and its buttons' layer, the route row, the preview, and the block for 路線の変遷
when there is a history) and sets no handler. `experiences/rail/scene.js` holds the network,
the station plan, the diagram and everything that is pressed, and finds those elements by
their classes as before. The station buttons are kept from one drawing to the next and moved
with the canvas while panning, so they stay with the scene. `attachFullscreen` is called from
index.js at the moment the scene asks for it. With no station the one sentence is written as
before and there is no frame.

## Outer parts in React: sky

星空: `experiences/sky/index.js` draws the outer parts for each visit (the hint and its tools,
the field with its layers and the two turning controls, the notes, the dock, the dialog for the
whole screen) and sets no handler. `experiences/sky/scene.js` keeps the skies, the stars, the
lines, the passages, the environment's clock and everything that is pressed; it receives the
elements once the frame exists and starts from there (`begin`). That is at once on a first
visit; when the tab is entered while the shell itself is rendering, React draws the frame just
after, and the scene starts then. There is no Shadow DOM, so on leaving the root is unmounted
in a microtask and the panel emptied after it. When the lifecycle discards a visit (a reload, a
closed page) it empties the panel first; the frame's nodes are then put back for the moment of
the unmount, so that React finds what it takes away. 霧中 leaves the same way. The view keeps its own switch (`bindFullscreen`),
called from index.js.

## Outer parts in React: ripple

波紋: `experiences/ripple/index.js` draws the frame once (the pond's layers, the three controls,
the hint, the card for a chosen word, the dialog for 余韻, the dialog for the whole screen) with
the same ids and no handlers, and holds the stylesheet. `experiences/ripple/scene.js` keeps the
water, the swell, the words, 余韻 and everything that is pressed, and finds the elements by id
as before. The words are made and removed by the clock and measured as they are placed, so they
stay with the scene. The view keeps its own switch (`bindFullscreen`), handed over by
index.js. On leaving for good, `#scene` is put back into the shadow root before React takes
the frame away.

## Outer parts in React: reading

試読: `experiences/reading/index.js` draws the frame once (the desk with its track and the
controls at its sides, the line for a trouble, the foot, the notice, the guide, the dialog for
the whole screen) with the same ids and no handlers, and holds the stylesheet.
`experiences/reading/scene.js` keeps the deck, the sheets and their turning, the typeface and
everything that is pressed, and finds the elements by id as before; it asks for the frame
(`frame()`) at the moment it used to write it, after the first passage is read. The sheets are
laid three at a time and slid by the hand, so they stay with the scene. The scene moves the
guide into the paper and, for the whole screen, the paper into its dialog; on leaving for good
everything is put back where React drew it before the frame is taken away. `readArticle` is
still exported from index.js for the front page.

## Outer parts in React: map

地図: the frame here is thin. `experiences/map/index.js` draws the stylesheet, the head row (the
heading kept for assistive technology and the count) and the section for the record of changes,
once and without handlers, and calls `attachFullscreen` when the scene asks. `experiences/map/scene.js`
builds the islands anew for every view (each step into an island or back makes a new one) and
sets them between the head row and that section, as before; React's three nodes are only put
back in the same order around it. Everything pressed, the camera, the preview and the lists
stay with the scene.
