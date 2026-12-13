# Personal Intellectual Ecosystem — Implementation Specification

- Version: 0.1.0
- Status: **Implementation-ready design; implementation not started**
- Date: 2026-12-13
- Parent concept: [vivia Observatory architecture](./architecture.md)
- Scope: multi-source evidence ingestion, plural-self/dividual hypotheses, living interest graph, temporal profile and feedback.

## 0. Decision summary

Build a source-independent personal intellectual history system. Do **not** generate a single profile directly from account names, keywords or activity counts.

The canonical pipeline is:

`Source → Evidence → Signal → Context → Dividual Hypothesis / Interest / Question / Practice → Profile Assertion → User Feedback`

The system must preserve the distinction between:

- observed facts and interpretations;
- person, account, context and dividual;
- interest object, question, practice and motivation;
- authored work, co-authored work, curated material, quotation and AI-assisted output;
- activity level and long-term significance;
- source publication time and system observation time.

A new source is added by registering an adapter and source configuration. It must not require changes to the canonical graph model.

## 1. Identity and source scope

The Sizu handles in this public specification are placeholders. The actual account-to-person mapping belongs in the private configuration, not public Git. The account ownership assertions for the local deployment are maintained privately.

### 1.1 Person and accounts

Use one canonical person record for the user. The following accounts are confirmed as belonging to that person:

| Account ID | Provider | Handle / URL | Ownership |
|---|---|---|---|
| `sizu_primary` | Sizu | `https://sizu.me/<primary-handle>` | self |
| `sizu_alias` | Sizu | `https://sizu.me/<alias-handle>` | self; alternate name |
| `qiita_ymgc3` | Qiita | `https://qiita.com/ymgc3` | self |
| `speakerdeck_ymgc` | Speaker Deck | user-supplied `https://speakerdeck.com/ymgc` | self; canonical handle must be verified |
| `github_yamaguchiyoshito` | GitHub | `https://github.com/yamaguchiyoshito` | self |
| `cosense_vivia` | Cosense | `https://scrapbox.io/vivia/` | self-managed project; article authorship varies |
| `notion_workspace` | Notion | connected workspace | mixed authorship |
| `chatgpt_history` | ChatGPT | available conversation history / user export | self-authored messages plus assistant output |

**Identity rules**

1. `alias-handle` is an account alias of the same person, not another person.
2. Account identity does not imply a distinct dividual. The two Sizu accounts must not be automatically mapped to two dividuals.
3. One account may express multiple contexts/dividual patterns; one dividual pattern may appear across multiple accounts.
4. Notion pages and vivia articles require item-level authorship classification. Workspace/project ownership is not proof that every block or claim was authored by the user.
5. Speaker Deck's exact canonical profile URL is a verification task. Preserve the user-supplied URL as an alias until resolved.
6. Start with public GitHub repositories only. Private repositories, private Notion pages and other restricted sources require explicit source-level scope approval.

### 1.2 Source registry initial records

| Source ID | Adapter | Initial scope | Initial mode |
|---|---|---|---|
| `chatgpt` | conversation-history adapter | user messages, conversation metadata; assistant messages only as interaction context | available history / export |
| `notion` | Notion API / connector adapter | authored and curated pages, page metadata, blocks | delta + targeted fetch |
| `sizu_primary` | public web adapter | public posts and metadata | full bootstrap + delta if available |
| `sizu_alias` | public web adapter | public posts and metadata | full bootstrap + delta if available |
| `qiita_ymgc3` | Qiita API adapter | public articles, tags, timestamps | API delta |
| `speakerdeck_ymgc` | public web / document adapter | public decks, descriptions, transcripts/PDF text where accessible | profile bootstrap + delta |
| `github_yamaguchiyoshito` | GitHub API adapter | public repositories, README/docs, commits, issues, PRs, releases | API delta |
| `cosense_vivia` | existing Cosense adapter | public page metadata, links, eligible article content | reuse existing snapshot pipeline |

A source record includes `source_id`, `provider`, `account_id`, `canonical_person_id`, `visibility`, `adapter_id`, `sync_mode`, `capabilities`, `cursor`, `last_synced_at`, `last_success_at`, `status`, and `retention_policy`.

Do not assume RSS or an API exists for Sizu or Speaker Deck. Each adapter must run a capability probe and record whether pagination, incremental updates, body extraction and deletion detection are actually available.

## 2. Architecture and component boundaries

![PIE component architecture](./figures/06-pie-architecture.svg)

### 2.1 Components

| Component | Responsibility | Must not do |
|---|---|---|
| Source Registry | source identity, scope, credentials reference, adapter capabilities | infer interests |
| Source Adapters | discover, fetch, delta, normalize provider data | create dividual labels |
| Evidence Store | immutable normalized observations and provenance | store inferred personality as fact |
| Attribution Resolver | person/account/author/AI contribution | infer authorship from account ownership alone |
| Signal Extractor | detect repetition, creation, deepening, transfer, curation | equate frequency with interest strength |
| Context Resolver | derive context candidates from evidence | equate account with context |
| Dividual Inference | propose recurring context-bound expression patterns | diagnose personality or force exclusive clusters |
| Interest Graph | interests, questions, practices and typed relations | collapse all concepts into one score |
| Temporal Profile Engine | state history, genealogy, deltas | delete dormant history |
| Feedback Layer | accept/correct/reject assertions and mappings | overwrite source evidence |
| Profile Renderer | timeline, graph, source explorer, profile delta | expose private evidence in public UI |

### 2.2 Source adapter contract

Implement each adapter behind the same interface:

```ts
interface SourceAdapter {
  capabilities(): Promise<SourceCapabilities>;
  discover(input: { cursor?: string; since?: string }): Promise<DiscoverResult>;
  fetch(item: SourceItemRef): Promise<RawEvidence>;
  fetchDelta(input: { cursor?: string; since?: string }): Promise<DeltaResult>;
  normalize(raw: RawEvidence, source: SourceConfig): Promise<Evidence[]>;
  healthCheck(): Promise<SourceHealth>;
}
```

Required result metadata:

- `next_cursor`: provider cursor or stable continuation token;
- `complete`: whether the requested range was completely retrieved;
- `observed_at`: when this system retrieved it;
- `source_revision`: provider version, updated timestamp or content hash;
- `deletion_state`: present / deleted / inaccessible / unknown;
- `warnings`: truncation, permission, rate limit, unsupported body, ambiguous author.

**Never infer deletion from a failed request, an empty search result or a permission error.** Mark inaccessible/unknown and preserve the prior evidence.

### 2.3 Adapter-specific implementation plan

| Source | Bootstrap | Delta cursor | Deep fetch policy |
|---|---|---|---|
| ChatGPT | available prior conversations and/or user export | conversation/message identifiers and export timestamp where available | prioritize user-authored messages; retain assistant output only as dialogue context |
| Notion | connected search plus paginated database/page discovery where authorized | page ID + `last_edited_time` | fetch blocks for authored/curated pages; preserve original author and block provenance |
| Sizu | enumerate public profile posts | post ID, publication/update date, stable URL; use RSS only if verified | fetch full public post text; separate the two self-owned accounts |
| Qiita | public user articles | article ID + `updated_at` | fetch full article body and tags |
| Speaker Deck | profile deck inventory | deck URL/ID + observed revision | extract title, description, slide text/PDF only when publicly accessible |
| GitHub | all public repo metadata for the supplied account | repository updated time, commit SHA, issue/PR updated time | README/docs first; commits/PR/issues second; source code only for selected relevant repositories |
| Cosense vivia | reuse `scripts/sync-scrapbox.mjs` and `editorial/seed-state.json` | page ID + updated/hash | reuse existing page detail fetch; do not build a second scraper |

ChatGPT history access is constrained by the history and export surfaces actually available in this environment. Do not claim an unrestricted ChatGPT account API. If only a partial history is accessible, store coverage metadata and label the corpus partial.

### 2.4 GitHub bootstrap policy

The public GitHub profile has a broad portfolio. The first pass should:

1. enumerate public repositories and metadata;
2. fetch README and top-level docs;
3. extract project purpose, problem, method, artifact type and status;
4. rank repositories for deeper inspection;
5. fetch commits, issues and PRs for selected repositories;
6. inspect source code only when it resolves a concrete uncertainty.

Initial high-value repositories for a pilot include:

- `complexity-and-order`
- `consciousness-as-computation`
- `multi-scale-time`
- `living-the-written`
- `relevance`
- `historical-design-mining`
- `vivia-reader`
- `kanemokani-writing-profile`

This is a seed list, not a final interest classification. Repository topics and project names are weak evidence; README content and actual development history provide stronger evidence. Forked, generated, collaborative and AI-assisted work must be attributed separately.

## 3. Canonical data model

![Evidence and profile graph](./figures/07-evidence-graph.svg)

Use JSON records with stable IDs and explicit schema versions. Store source facts separately from inferred graph assertions.

### 3.1 Person

```json
{
  "person_id": "person:self",
  "display_label": "self",
  "identity_status": "user_confirmed"
}
```

Do not store sensitive personal attributes in this model.

### 3.2 Account

```json
{
  "account_id": "sizu_alias",
  "person_id": "person:self",
  "provider": "sizu",
  "handle": "alias-handle",
  "canonical_url": "https://sizu.me/<alias-handle>",
  "ownership": "user_confirmed",
  "aliases": [],
  "valid_from": null,
  "valid_until": null
}
```

### 3.3 Evidence

Evidence is an immutable record of an observed source item or interaction.

```json
{
  "evidence_id": "ev_<stable-hash>",
  "schema_version": 1,
  "source_id": "github_yamaguchiyoshito",
  "external_id": "repo:complexity-and-order:readme",
  "canonical_url": "https://github.com/yamaguchiyoshito/complexity-and-order",
  "item_type": "repository_document",
  "title": "複雑さと秩序",
  "authorship": {
    "person_id": "person:self",
    "status": "owner_unverified_authorship",
    "kind": "authored_or_curated",
    "ai_contribution": "unknown",
    "collaborators": []
  },
  "time": {
    "created_at": null,
    "published_at": null,
    "modified_at": null,
    "observed_at": "2026-12-13T00:00:00Z"
  },
  "content": {
    "content_hash": "sha256:<hash>",
    "storage_ref": "private-evidence://...",
    "excerpt": null,
    "language": "ja"
  },
  "context_candidates": [],
  "privacy": "private",
  "extraction": {
    "status": "complete",
    "method": "github_api",
    "confidence": 1.0,
    "warnings": []
  }
}
```

The example is illustrative, not an actual extracted record. Unknown dates remain null; do not substitute repository creation dates for document creation dates.

### 3.4 Attribution vocabulary

- `self_authored`
- `coauthored`
- `curated`
- `quoted`
- `other_authored`
- `ai_generated`
- `human_ai_collaboration`
- `mixed`
- `unknown`

The person who owns an account, the author of a source item, and the contributor to a generated artifact are separate fields.

### 3.5 Signal

A Signal is a reproducible interpretation of one or more Evidence records.

```json
{
  "signal_id": "sig_<stable-hash>",
  "signal_type": "deepening",
  "evidence_refs": ["ev_a", "ev_b"],
  "target_refs": ["interest:emergence"],
  "detector": "rule_or_model_version",
  "confidence": 0.78,
  "observed_at": "2026-12-13T00:00:00Z",
  "explanation": "同じ問いが異なる時期・ソースで具体化している"
}
```

Signal types: repetition, deepening, creation, curation, transfer, discussion, reactivation, divergence, convergence, explicit_retirement.

### 3.6 Context and Dividual

A Context is a situation, relationship, activity or environment observed in evidence. A Dividual is a **hypothesis about a recurring context-bound expression pattern**, not an account, fixed persona, diagnosis or exclusive cluster.

```json
{
  "dividual_id": "div_<stable-id>",
  "label": "provisional label",
  "status": "hypothesis",
  "context_refs": ["context:writing-public"],
  "pattern": {
    "expression": [],
    "interests": [],
    "questions": [],
    "practices": []
  },
  "evidence_refs": ["ev_a", "ev_b", "ev_c"],
  "confidence": 0.62,
  "review": "unreviewed",
  "valid_from": null,
  "valid_until": null,
  "supersedes": []
}
```

Rules:

1. Dividual inference is many-to-many: one Evidence may relate to multiple context/dividual hypotheses.
2. Unassigned is a valid state. Do not force every item into a dividual.
3. Account names may be evidence about a context, never the dividual ID itself.
4. Create a provisional dividual candidate only after at least three independent evidence items across two or more dates, unless the user explicitly names the context.
5. A stable label requires user confirmation. The user may merge, split, rename or reject a hypothesis.
6. Similarity of topics alone is insufficient. Include expression, intent, audience/context and practice evidence.
7. Never infer sensitive traits or diagnose psychological characteristics.

### 3.7 Interest, Question and Practice

```json
{
  "node_id": "interest:<canonical-id>",
  "node_type": "interest",
  "label": "自己組織化・創発",
  "aliases": ["self-organization", "emergence"],
  "evidence_refs": ["ev_a"],
  "status": "active",
  "confidence": 0.85
}
```

```json
{
  "node_id": "question:<canonical-id>",
  "node_type": "question",
  "label": "自律性はどのような相互作用から成立するか",
  "status": "incubating",
  "evidence_refs": ["ev_b"]
}
```

```json
{
  "node_id": "practice:<canonical-id>",
  "node_type": "practice",
  "label": "異領域の構造比較とアナロジー",
  "evidence_refs": ["ev_c"]
}
```

Interest is the object/domain; Question is the unresolved inquiry; Practice is the method of exploration or creation. Do not merge these node types.

### 3.8 Relation

Relations are typed, directed or undirected as appropriate, and evidence-backed.

Allowed initial predicates:

- `asks_about`
- `explores`
- `creates`
- `curates`
- `expresses_in`
- `transfers_to`
- `reframes`
- `supports`
- `contradicts`
- `generates`
- `mediates`
- `overlaps_with`
- `succeeds`
- `supersedes`

Every inferred relation stores `evidence_refs`, `confidence`, `inference_version` and `review_status`.

### 3.9 Profile Assertion

A Profile Assertion is a time-bounded hypothesis, never a raw fact.

Required fields: `assertion_id`, `subject_ref`, `predicate`, `object_ref/value`, `supporting_evidence_refs`, `contradicting_evidence_refs`, `confidence`, `valid_from`, `valid_until`, `generated_at`, `model_version`, `review_status`, `feedback_refs`.

Every user-facing statement about the profile must be traceable to at least one Evidence record. A high-confidence long-term assertion should normally have evidence from at least two independent source families or an explicit user declaration.

## 4. Temporal model and lifecycle

![Temporal interest and dividual lifecycle](./figures/08-temporal-lifecycle.svg)

### 4.1 Four distinct times

Store these separately:

- `created_at`: source item creation time;
- `published_at`: public release time;
- `modified_at`: source modification time;
- `observed_at`: time the adapter retrieved it.

For inferred nodes and assertions also store `valid_from`, `valid_until`, `generated_at`. Never infer the beginning of an interest from the first date the system happened to observe it.

### 4.2 Interest lifecycle

Activity state:

- `seed`
- `exploring`
- `active`
- `incubating`
- `dormant_candidate`
- `reactivated`
- `explicitly_retired`

Keep orthogonal axes:

- cognitive role: explicit / latent / background;
- profile role: core / active / emerging / peripheral;
- motivations: curiosity / affinity / commitment / utility / generative_drive / social_resonance;
- evidence confidence and source coverage.

Do not calculate one overall Interest Score.

**Dormancy rule:** silence is not retirement. A dormant candidate may be suggested after 90 days without relevant signals only when source coverage is sufficient. If sources were not successfully synchronized, status becomes `unknown_coverage`, not dormant. Only explicit user instruction creates `explicitly_retired`.

**Latent interest rule:** infer only when a concept or question is reused structurally in other domains, not merely because keywords overlap. Mark latent status as a hypothesis with supporting cross-domain Evidence.

**Incubating rule:** preserve unresolved questions that continue to shape other work even when direct exploration pauses.

### 4.3 Dividual lifecycle

Use provisional states: `emerging`, `forming`, `differentiated`, `interacting`, `integrating`, `dormant_candidate`, `transformed`, `user_rejected`.

A dividual may overlap, split, merge or transform. Preserve old IDs and link successor records; never rewrite history to make the graph appear stable.

### 4.4 Cross-dividual transfer

Create a transfer hypothesis only when evidence supports a movement of a question, method, concept or artifact across contexts. Record:

- source and destination context/dividual hypotheses;
- transferred object (interest / question / practice / artifact);
- before/after meaning;
- source evidence and destination evidence;
- confidence and review status.

Do not call mere topic recurrence a transfer.

## 5. Ingestion and inference pipeline

![Ingestion and inference pipeline](./figures/09-ingestion-pipeline.svg)

1. **Discover:** retrieve item references and source coverage.
2. **Fetch:** retrieve metadata and permitted content.
3. **Normalize:** map source-specific fields into Evidence.
4. **Attribute:** determine person, account, authorship and AI contribution.
5. **Deduplicate:** use provider IDs first, canonical URLs second, content hash as fallback.
6. **Extract signals:** detect activity patterns with explicit provenance.
7. **Resolve context:** identify possible audience, activity, relationship and environment from explicit metadata and content.
8. **Infer graph:** create candidate Interests, Questions, Practices, Relations and Dividual hypotheses.
9. **Reconcile temporally:** compare with previous assertions and lifecycle state.
10. **Review:** surface high-impact or low-confidence changes to the user.
11. **Publish snapshot:** create a versioned profile delta and source coverage report.

### 5.1 Deduplication rules

- Same provider + same external item ID = same source item, new revision if modified.
- Different accounts with same canonical URL/content hash = possible cross-post; keep both account observations and link them as `cross_post_of`.
- Reposts/quotes are not self-authored content.
- AI-generated and human-edited versions retain lineage.
- A source correction creates a new evidence revision or tombstone; it does not silently erase prior observations.

### 5.2 Initial extraction strategy

Use a two-pass bootstrap to control cost and noise.

**Pass 1 — broad metadata**

Fetch all authorized item metadata: title, URL, dates, type, author, tags, repository/deck/page IDs, source revision. No large-scale full-text embedding.

**Pass 2 — selective content**

Fetch full content for:
- authored articles and public essays;
- authored/curated Notion pages;
- GitHub README/docs and selected project histories;
- vivia articles using the existing snapshot and page API;
- ChatGPT user messages and selected conversation context.

Do not fetch every source-code file, every Notion attachment or every assistant response by default.

## 6. Inference and scoring policy

Use separate dimensions, not a scalar interest score.

For each Interest, maintain evidence-derived observations for:

- persistence;
- recency;
- depth/intensity;
- initiative;
- generativity;
- breadth across contexts;
- affinity;
- curiosity;
- commitment;
- utility;
- source coverage;
- confidence.

These are evidence summaries, not objective psychological measurements. Keep raw signal counts and dates available so the user can inspect the basis.

### 6.1 Confidence bands

- **High:** explicit user statement, or multiple independent evidence items across at least two source families and more than one time period.
- **Medium:** repeated evidence within one source family, or multiple source families with uncertain authorship/context.
- **Low:** single mention, metadata-only inference, ambiguous attribution or incomplete source coverage.

Do not increase confidence just because the same copied content appears on multiple platforms. Cross-posts are one underlying act, not independent evidence.

### 6.2 Profile changes

Each run produces:
- new interest candidates;
- deepened or reframed questions;
- new practice patterns;
- dividual/context hypotheses;
- cross-dividual transfer candidates;
- dormant/reactivated candidates;
- contradictory evidence;
- source coverage changes.

The system should report only meaningful deltas, not restate the entire profile every day.

## 7. Storage, privacy and repository layout

**Do not store raw personal evidence or the resulting personal profile in the public `vivia-reader` repository.**

Use two storage planes:

1. **Public engineering plane:** schemas, adapters, tests, generic algorithms, documentation, public-source snapshots explicitly approved for publication.
2. **Private personal-data plane:** ChatGPT history, Notion content, Sizu content, full GitHub evidence, dividual hypotheses, interest graph, profile assertions and feedback.

Recommended private storage is a dedicated private repository or encrypted local store. Selection of the actual private store is a deployment decision; this specification does not create one.

Suggested code layout:

```text
vivia-reader/
├── docs/observatory/
│   ├── architecture.md
│   ├── implementation-spec.md
│   └── figures/
├── schemas/interest-graph/v1/
│   ├── source.schema.json
│   ├── evidence.schema.json
│   ├── signal.schema.json
│   ├── dividual.schema.json
│   ├── interest.schema.json
│   └── assertion.schema.json
├── adapters/
│   ├── chatgpt/
│   ├── notion/
│   ├── sizu/
│   ├── qiita/
│   ├── speakerdeck/
│   ├── github/
│   └── cosense/
├── core/
│   ├── normalize/
│   ├── attribution/
│   ├── deduplicate/
│   ├── signals/
│   ├── context/
│   ├── dividual/
│   ├── interest-graph/
│   └── temporal/
├── tests/
└── .github/workflows/
```

Private data plane:

```text
personal-intellectual-data/  (private)
├── registry/sources.json
├── evidence/YYYY/MM/*.jsonl
├── signals/YYYY/MM/*.jsonl
├── graph/nodes.jsonl
├── graph/relations.jsonl
├── profile/assertions.jsonl
├── profile/snapshots/YYYY-MM-DD.json
├── feedback/events.jsonl
└── sync/state.json
```

The public code repository may contain schema fixtures with synthetic data only. Do not place personal excerpts, private Notion titles, conversation text or inferred profile data in public CI logs or artifacts.

## 8. Source sync and operations

### 8.1 Sync cadence

- Initial bootstrap: once per source, with explicit coverage report.
- Delta sync: daily for APIs that support reliable cursors.
- Full reconciliation: monthly or when cursor integrity is lost.
- Manual refresh: on user request.
- Sizu/Speaker Deck: cadence depends on confirmed access and change-detection capabilities.
- ChatGPT: sync only when a supported history/export input is available; record coverage and export date.

### 8.2 Failure handling

- Rate limit: respect provider retry guidance and back off.
- Authentication failure: mark source `auth_required`; do not clear old evidence.
- Partial page: mark `partial`; do not advance cursor past unprocessed items.
- Deleted/private item: record tombstone only when provider confirms it.
- Schema drift: quarantine the record and alert; do not silently discard fields.
- Duplicate or ambiguous author: retain as unresolved attribution.
- Inference failure: preserve Evidence and previous profile snapshot.

### 8.3 User review workflow

The user can:
- confirm / reject a dividual hypothesis;
- merge / split / rename a dividual;
- confirm / correct an interest or question;
- mark a theme as work-required rather than personally interesting;
- explicitly retire an interest;
- correct authorship or account mapping;
- exclude a source or delete its stored evidence;
- request reprocessing after an inference model change.

Corrections are append-only feedback events. The current profile is regenerated from Evidence + feedback, not manually patched without provenance.

## 9. Initial profile hypotheses and pilot

The first profile is a **reviewable hypothesis**, not an identity assessment.

Pilot clusters to test against the source corpus:

1. complexity, self-organization, autonomy and emergence;
2. time, memory, narrative and identity;
3. meaning, relevance, analogy and creative thought;
4. music, arrangement, recording and artistic expression;
5. knowledge spaces, hypertext, spatial interfaces and personal knowledge;
6. AI as a tool for intellectual augmentation and creation.

The public GitHub repositories `complexity-and-order`, `consciousness-as-computation`, `multi-scale-time`, `living-the-written`, `relevance`, `historical-design-mining` and `vivia-reader` are initial Evidence candidates, not confirmed dividuals or definitive interests.

Long-term interest lineage across old private notes and current public artifacts is a hypothesis until the original notes and intervening evidence have been reviewed. Keep the actual private note references and inferred lineage in the private store.

## 10. Acceptance criteria

### Source ingestion
- Every Evidence has source ID, external ID, canonical URL or explicit missing reason, observed time, attribution status and content hash.
- Every adapter reports completeness and cursor.
- Re-running the same source revision creates no duplicate Evidence.
- Failed/partial sync never produces deletion or dormancy conclusions.

### Attribution and dividuals
- Both Sizu accounts map to the same confirmed Person.
- Neither Sizu account is automatically equated with a Dividual.
- Notion curated/quoted/other-authored material is not treated as self-authored.
- AI-generated content is not attributed as a personal claim without human adoption/edit evidence.
- Dividuals remain provisional until user review.

### Profile and temporal logic
- Every Profile Assertion links to supporting Evidence.
- Contradictory Evidence can coexist with supporting Evidence.
- Silence alone never produces explicitly_retired.
- Cross-posts do not count as independent evidence.
- Previous profile snapshots remain reproducible after model updates.

### Privacy
- No personal Evidence or Profile Assertion is committed to the public repository.
- Private sources are opt-in and scope-limited.
- No credentials, cookies or session identifiers are stored in Git.
- Public CI fixtures contain synthetic data only.

### Product quality
- Profile Delta explains what changed, why, and from which sources.
- User can inspect and correct every major assertion.
- New adapters can be registered without changing canonical Evidence or graph schemas.

## 11. Delivery plan

| Phase | Work | Deliverable | Exit condition |
|---|---|---|---|
| 0. Governance | Source scope, ownership, privacy and coverage | Source Registry v1 | all eight sources classified |
| 1. Foundation | JSON schemas, private store contract, adapter interface, sync state | Evidence Store v1 | schema validation and deterministic IDs pass |
| 2. Bootstrap | GitHub, vivia, Notion, Qiita, Speaker Deck, Sizu, ChatGPT available history | initial Evidence corpus | coverage report; unresolved items labelled |
| 3. Graph | concept/question/practice extraction, relations and dedup | Interest Graph v1 | all assertions trace to Evidence |
| 4. Plural self | context extraction and provisional dividual hypotheses | Dividual Graph v1 | account/context/dividual separation tests pass |
| 5. Temporal | lifecycle, genealogy, transfer and Profile Delta | Profile History v1 | replayable snapshots and no silent retirement |
| 6. Review | correction UI/workflow and feedback events | Profile Review v1 | user can correct and regenerate |
| 7. Integration | Interest Radar, Knowledge Gardener and vivia Reader | Observatory integration | end-to-end source-to-insight trace works |

### Recommended implementation order

Build the foundation before connecting all sources:

1. Source Registry + canonical schemas + private storage boundary.
2. GitHub + vivia adapters (strong metadata and existing infrastructure).
3. Notion + Qiita adapters.
4. Sizu + Speaker Deck adapters after capability verification.
5. ChatGPT history adapter based on available export/history access.
6. Signal extraction and Interest Graph.
7. Context/Dividual inference only after a sufficiently broad corpus exists.
8. Temporal lifecycle and Profile Delta.

This order deliberately delays dividual clustering. Inferring personas from a partial corpus would create false boundaries that later data would merely reinforce.

## 12. First implementation milestone

The first coding milestone is not "generate a profile". It is:

**M1 — Evidence Foundation**

- Add versioned JSON Schemas for Source, Evidence, Signal, Context, Dividual, Interest, Question, Practice, Relation and Profile Assertion.
- Add adapter interface and contract tests.
- Add deterministic ID, deduplication and source coverage logic.
- Add synthetic fixtures for every source type.
- Add privacy guard that fails CI if private data paths or credentials appear in public artifacts.
- Do not ingest or commit personal source content yet.

M1 is complete when a synthetic item from each of the eight sources can pass through discovery → normalization → attribution → deduplication → Evidence validation and produce the same result on repeat execution.

Only after M1 passes should the first real source bootstrap begin.

---

## Appendix A — Decisions that must remain explicit

- Person is a confirmed identity mapping; Dividual is a revisable hypothesis.
- Account is a source identity; Context is a situation; neither is equivalent to Dividual.
- Evidence is immutable; interpretation is versioned and replaceable.
- Interest is not a single scalar score.
- Dormant is not deleted; retired requires explicit user intent.
- Authorship, curation and AI contribution are separate.
- Source coverage is part of every profile interpretation.
- The public vivia-reader repository is not a personal-data store.
- The system observes patterns in expression and activity; it does not claim to discover a person's hidden or essential self.
