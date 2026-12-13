# PIE — Dividual Formation Engine (M8)

Status: active implementation plan. Baseline: M1–M7; M8.1 implements the ledger; M8.2 implements candidate extraction and encrypted cache. M8.3–M8.7 remain proposed. Implementation status is distinct from merge/deployment and real-data verification. Only synthetic data belongs in Git or CI.

## Purpose and invariants

Reconstruct evidence-supported paths from early interests, questions and objectives to recurring context-bound practice. Current profiles are projections, not historical ground truth. A topic is not a dividual; a known account is not its author. Formation, activity, stability and coverage remain independent. Missing evidence is not absence of an interest. No diagnosis, no automatic confirmation, no retrospective causal certainty. Multiple trajectories and competing hypotheses may coexist. Private content and derived records stay in the existing encrypted local store; no external model calls or automatic publication.

## Delivery plan

| Milestone | Output | Acceptance gate | Depends on |
|---|---|---|---|
| M8.1 | Strict event contract, bitemporal append-only ledger, committed Evidence validation, encrypted storage | Synthetic tests for late evidence, exact anchors, invalid scope/dates, replay, correction, tampering and atomic failure | M1/M2 |
| M8.2 | Seven-axis anchored signals (object, question, objective, method, value, context, commitment); deterministic rules and validated local proposal import | Unknown/quoted/AI evidence cannot create direct support; same inputs reproducible; cache keyed by revision and extractor versions | M8.1/M4 |
| M8.3 | Forward prefix analysis without current profile, backward search, reconciliation, objective transitions and change candidates | No future evidence leakage; disagreement preserved; source coverage recorded; comparison against annotated synthetic timelines | M8.2/M5/M6 |
| M8.4 | Stable trajectory IDs and genealogy edges (branch, merge, transfer); proto-dividuals | Acyclic time-directed edges; multiple memberships; preserve unknown ancestors and alternative links | M8.3 |
| M8.5 | Formation review overlay independent from M7 profile acceptance | Explicit self feedback only; rejected/superseded hypotheses preserved; no silent overwrite | M8.3/M7 |
| M8.6 | Historical backfill and incremental checkpoints | Late documents invalidate affected paths; interrupted run resumable; differential equality to full rebuild; synthetic-scale benchmark | M8.2–5 |
| M8.7 | Local-only formation timeline, genealogy, objective evolution and two-clock time machine | Evidence anchors inspectable; unknown dates/coverage visible; no private data in published Reader | M8.4–6 |

## M8.1 contract and implementation

The event payload is defined by formation_event in pie/schemas/contracts.schema.json and semantic guards in pie/core/formation-ledger.mjs. It carries trajectory_ref, optional dividual_ref, event_type, valid_time (inclusive UTC date interval with open bounds, day/range/unknown precision and explicit basis), assertion_type, explanation, exact evidence_anchors and supersedes. Unknown time stays unknown. Month/year intervals can be encoded as ranges; dedicated precision labels are deferred. A metadata date establishes a dated source observation only, not when a mental change occurred. All formation interpretations are inferences; review confirmation is deferred to M8.5.

Identity is a content hash scoped to person_ref, independent of recording time. A separate entry hash chains previous entry, event ID, UTC recorded_at and payload. Replays are no-ops. Corrections append a new event and reference an active prior event in the same trajectory; the prior event remains inspectable. Knowledge-time projection selects events recorded at or before a timestamp and excludes only supersessions then known. Valid-time reconstruction is a later milestone. The M8.1 ledger is not a measure of mental state.

The store exposes readFormationLedger() and appendFormation({personRef,payloads,recordedAt,sources}). It reuses PrivateStore single-writer ownership, secure reads, atomic fsync/rename and AES-256-GCM with separate AAD, stores formation-ledger.enc.json outside Git, and requires committed Evidence. Non-null dividual refs require a local graph for the same person. Source scope is validated at append; callers must provide the trusted local source registry. Only direct attribution with exact non-metadata anchors is accepted; pasted text cannot be perfectly identified. No CLI, model inference, automatic event extraction, formation review, data migration or production data runs are provided in M8.1. Existing M1–M7 contracts remain unchanged. Existing source-date limitations (e.g. revised document text and original creation time) must be respected by M8.2.

## M8.2 implementation

formation-signals.mjs is a pure seven-axis extraction engine and build-formation-signals.mjs is the private local CLI. Literal rules and semantic proposals produce anchored hypotheses; no signal automatically becomes a formation event. The cache reuses validated lexical matches per immutable revision and extractor/rules digest. Semantic proposals are revalidated and included in the analysis key with model/prompt provenance. Cross-document support units are recalculated across the eligible corpus, including exact duplicates. The store owns snapshot creation and encryption rather than accepting arbitrary cache files. A stale snapshot is rejected for normal reads when committed Evidence changes; source registry/rules fingerprints are recorded and a rebuild is required after configuration changes. Current snapshots are not a substitute for the append-only history. Source time distinguishes created/published/modified/observed; the newest metadata date is a conservative revision bound, not a mental-state date. Only records observed by as_of can enter the knowledge-time snapshot. A later prefix-analysis milestone must use version bounds, coverage and a separately selected historical cutoff, without present-day profile input.

Limits: lexical coverage depends on configured rules; meaning proposals are imported, not generated; quotation detection is conservative; no model accuracy or real-corpus performance claim. The current encrypted snapshot is rewritten as a single file. A bounded batch/checkpoint pipeline and objective inference belong to M8.3/M8.6.

## Analysis design (proposed)

Extract signals per evidence revision, deduplicate independent support units, then analyze dated prefixes and search backward from current hypotheses. Keep both interpretations. Detect changes using coverage-aware 30/90/365-day windows; compare distributions only with adequate observations; examine original spans before proposing a change. Objective revisions may refine, expand, substitute, invert, abstract or become instruments of higher objectives. A starting formation candidate gate is 5 independent units across at least 90 days, repeated objectives, 2 practice/decision supports and a context link; these are adjustable engineering heuristics, not scientific measures. Human acceptance remains separate.

Backfill metadata and indexes first, then selected content, then high-value inference and human review. Notion may lag independently. New older evidence can revise earlier paths; preserve prior as-known history. Keep checkpoints per source, revision and extractor; validate incremental vs full recomputation. Missing coverage cannot imply dormancy. Existing public metadata or excerpts are not full archives. Source adapters for additional providers and GitHub activity histories require separate verified scope and attribution contracts.

## Verification and rollback

Run node pie/core/privacy-guard.mjs and node --test tests/pie-*.test.mjs under Node 22. CI uses synthetic inputs only. The new ledger is opt-in, so rollback is reverting the change; retain encrypted local files for later compatible code, do not delete them. No performance claim until measured. Link: [PIE README](../../pie/README.md), [implementation specification](implementation-spec.md).
