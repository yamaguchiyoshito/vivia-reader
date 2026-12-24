# Reader design adoption — Quiet Instruments

VDS 0.2.0 / baseline vivia-v0.4.18. Normative source: https://github.com/yamaguchiyoshito/vivia-design-system/tree/fbf37d8eac2874da4be4bc2165b1e512725a2dbc

Brand: vivia identity + atlas paper/sage exploration palette. Artifact: interface / reading / GitHub Pages. LP rules do not govern the navigation and controls. The vendored vds-interface.css is generated from systems.interface of the pinned token JSON, without runtime network dependencies.

- Contemplative: trial reading and rain — Mincho/serif for the passage, article content and rain titles. Sans for controls, prompts and settings.
- Exploratory: rail, map, trails, islands — sans for labels and controls. Keep semantic visual geometry.
- Mixed: shelf and discovery — book-like objects and citations can use serif; operation surfaces use sans.
- Observational: measurements use tabular numerals and sans.
- Radius: round controls, 8px inputs, 16px independent panels, 24px floating controls. Content geometry remains meaningful.
- Reading: 20px passage (mobile 18px), 17px prose (mobile 16px), 1.95 leading, 600px maximum width. Cognitive space is intentional.
- Shuffle remains icon-only with accessible name. Data collection, routes, rain simulation and article selection are unchanged.

Rules: VDS-TYP-101–107, VDS-LAY-101–102, VDS-UIX-101–103, VDS-WEB-101. The logo is an unmodified approved original. Browser checks at 390/768/1440, keyboard/gesture and reduced motion are required; not certified by source edits. No new tracking or external font dependencies.

## Ambient Temporality — VDS 0.3.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/45f6c70853b37a3c806c03609b5afce8f0939a22

The rain view adopts VDS-MOT-101–108. The original static terrain, horizon, article lanes and water simulation remain. A separate atmosphere canvas overlays bounded changes in light, haze, sky tone and reflection at 250ms intervals. The initial state/noise phases follow the preview; its simplified renderer is not copied verbatim because the existing terrain and textures are preserved. The visible-active-time clock pauses on user pause, hidden/offscreen view and reduced motion; it does not depend on rain speed or density. Resize and landscape selection redraw at the current ambient time. The clock resets on page reload. The interface typography/radius values remain pinned to the unchanged 0.2.0 interface tokens. Browser and long-duration perceptual validation must be reported separately from source/unit tests.

## Ripple — Epistemic Propagation (VDS 0.4.0)

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/08f6f28d14fdb92550656ed60b111bbdbb8f033d

Ripple is a contemplative/exploratory view. VDS-EPI-101–108, VDS-MOT-101–108. Uses the complete local landscape article snapshot and available directed connections (not live Scrapbox coverage). Edges are traversed bidirectionally up to two hops; evidence preserves arrow direction. Shared direct neighbors are the intersection of both origin neighborhoods, excluding the origins. The physical water shader is independent of the graph; screen positions and amplitude are not metrics. Labels appear over 7 seconds and remain. All candidates are accessible in a list without waiting; reduced motion shows the settled state. History retains up to 12 discoveries and their earlier paths for the open page, with explicit clear. Background light uses the existing ambient model independent of propagation time. No analytics or external dependencies added. Browser and long-duration visual verification must be recorded separately.

## Pond Gaze — Ephemeral Presence (VDS 0.5.0)

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/3b1ca9c98b22d1443db92645e8dd9896d3651775

Replaces the permanent origin selectors, side panel and bottom history with a quiet full-surface contemplative view. Projection and inverse projection, fine single-color rings, broad reflection and an independent ambient clock follow the approved Pond Gaze prototype. Initial auto impact at 2.5s, then irregular 18–32s; direct surface clicks and keyboard activation also trigger impacts. Words fade in 2.3s, dwell 4.8s and fade out 5.2s, unless attended or pinned. Pinned words initiate another ripple; source and actual directed link evidence appear locally. History is only available on demand, retains up to 42 distinct candidates and their paths for the open page, and can be cleared. On resize and saturation, displaced candidates remain recoverable. The full stored article snapshot supplies random origins; each event samples at most two directly linked neighbors (one on narrow screens); overlapping active origins can surface a common direct neighbor only if the graph confirms it. Positions and amplitude are not semantic measurements. Pause, reduced motion, offscreen and hidden views stop autonomous time. Existing full-graph planning helpers remain compatible but the previous two-hop enumeration UI is intentionally removed. No new runtime dependencies or external tracking. Browser testing and long-duration perceptual evaluation are separate from unit tests.

## External Disturbance — VDS 0.7.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/a34f88a617134a5541ed698c4542ee92b43294f4

Applies VDS-MOT-109–115 and VDS-WLD-006 to Pond Gaze only. Four rare non-instrumental events: distant wave (outside the frame), subsurface shadow (below the surface), drifting leaf-like object (water surface), and wind (observer's foreground grass and occasionally an airborne trace, without water deformation). The small foreground grass is a quiet stationary visual reference between events. No new labels, controls, audio, article selection or links. Separate, pointer-inert surface and foreground canvases share the visible-active clock; a scheduler allows one event at a time and at least 30 seconds between events, with a 60-second initial quiet period. Per-motif intervals are eligibility windows, not guaranteed actual periods. Distant and subsurface events can deform ring lines within 2.4 CSS px, never word coordinates, timing, hit targets or semantics. Pause freezes the current scene; reduced motion cancels and hides disturbances; resizing does not reset time. The current Pond Gaze tokens, data and remaining tabs are unchanged. Visual and long-duration perceptual testing are distinct from automated scheduler and geometry tests.

## Pond Gaze — fullscreen

The upper-right expand/collapse icon uses the same native Fullscreen API + viewport dialog fallback convention as Rain. Both paths move or enlarge the already mounted scene, including the on-demand residue dialog, instead of mounting another reader. Escape and the same icon exit; the history dialog takes precedence when open. The existing animation/ambient/outer disturbance clocks, scheduler, selected article and session residue are retained; resize may reflow or omit unprotected labels under the existing display limit, with their evidence retained in residue. Safe-area insets and 44px controls apply. No design-token or Rain changes.

## Epistemic Fragment — VDS 0.8.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/e9a04d73786d9430ea43a37ede581a92014d45d7

Pond Gaze now manifests complete 18–60 Unicode-code-point sentences rather than article titles. Build a single offline fragment index from the local full-body files first, or stored landscape excerpts only where no full body is available. Skip markup, code, tables, metadata, truncated sentences and articles without eligible text; do not synthesize or substitute titles. Full-body provenance records original raw line and UTF-16 offsets; excerpt provenance records excerpt offsets, not full-body location. The per-fragment ID includes the article ID, source and location plus text fingerprint. Variation avoids the last seven fragment IDs where possible. Selection reveals the article title, source and real article-level link paths, never inferring sentence-level links. Residue stores up to 42 exact fragments, not just article IDs; reselecting restores the same sentence. Full text wraps with no ellipsis; display maxima are three on desktop, two on narrow screens. Lifetime is 2.3s + max(4.8s, chars/6) + 5.2s; pause/reduced motion settle words for reading. Existing projection, fullscreen, outer disturbances and background remain unchanged. The graph is restricted to articles with eligible fragments for presentation, while evidence uses the original graph. The trial-reader extractor is left unchanged; strict fragment extraction is separate to preserve its existing behavior. Reading pace and independence of context remain unvalidated design hypotheses.

### Fragment delivery recovery

The published fragment index is fetched with a revision and HTTP revalidation. If it is missing, malformed or contains no valid records, the view reconstructs a conservative excerpt-only index from the already loaded landscape snapshot; provenance and the reduced coverage remain explicit. Importing the presentation module no longer requires Intl.Segmenter. The fallback uses complete Japanese sentences when segmentation is unavailable. Errors include diagnostic details and Ripple retry reloads the page to refresh the module graph. A headless browser smoke test on the staged Pages artifact covers normal loading and index-missing/legacy-segmentation recovery, including selection and residue. This does not establish the exact error in a particular user's browser or verify external deployment accessibility.

## Modes of Encounter — VDS 0.9.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/e6ed4f6b6757cdc93ec9a4324a087b1d7851d812/media/world-motifs.md

VDS-WLD-101–112, WLD-001–008, Quiet Instruments and Ambient Temporality. Three independent routes #wandering, #shoreline and #bottle; no required transition or new world simulation. world-tokens.js vendors the three motion profiles from VDS 0.9.0. Canvas 2D for the environment, native DOM buttons and dialogs for reading. Title + stored excerpt with source, not a sentence-first Epistemic Fragment profile. Existing Pond Gaze fragments and external disturbances stay independent.

Wandering: seeded route; 50% direct connection (either direction), 20% common stored topic, 30% global selection; empty candidate class falls back globally. Position and generated route persist in memory, with at most 250ms settle. Shoreline: independent wave and word lifecycle, 65% occurrence, no click-to-create wave, max 42 residue entries. Bottle: one fixed article ID per arrival, 40/30/20/10 selection by global/older-half/unread-in-page/direct-connection; no identity on the pre-opening button. The three modes share visited IDs only in page memory; no persistence, sending, or tracking. All new routes use the same cached shelf/landscape/connections/catalog snapshots.

Visibility, tab hiding, intersection, dialog, and reduced motion stop active time. Static/paused direct controls and native focus restoration provide access without waiting. Existing 10 tabs and data are not rewritten. Automated model/syntax validation is in the publish workflow. Browser layout, touch, accessibility and long-duration perceptual quality must be verified separately; not certified by unit tests.

### Modes of Encounter — fullscreen

All three views reuse fullscreen.js (native Fullscreen API first, modal viewport fallback). The single scene contains the existing stage, article/residue dialog and announcement; moving it does not recreate its model, route, bottle ID, history or clock. The upper-right 44px expand/collapse icon and Escape exit; article dialogs take priority. Safe-area padding and viewport height follow Pond Gaze. Tab hiding closes the reading dialog and exits expanded mode; resize repaints existing state. No new tokens or changes to Rain/Pond Gaze. The browser smoke suite tests both native and forced fallback at staged Pages widths, including reading in fullscreen and reusing the same scene. Physical device validation remains separate.

## Peripheral World — VDS 0.10.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/5a1cb8fac874821c45785d8be0fd05b4205b6738

Pond Gaze applies VDS-WLD-009–014. Fixed asymmetric composition: a cropped branch and sparse leaves at upper left, grass/reeds at lower left, a partly cropped immobile stone at right midground, and subtle edge reflections beneath the waves. The periphery is bounded by 13.5% of each side (11% under 540 CSS px; cap 184px). The central water remains available for original sentence fragments. Text placement reserves the two edge areas and retains residue for displaced candidates. Branches and grass share the existing wind envelope and direction, with no new random timing or movement; the stone is invariant, and reflection follows only the existing slow tone. Static periphery remains visible with reduced motion; pause holds the current appearance. The old foreground grass renderer is suppressed in Pond Gaze only to avoid duplicate plants; airborne traces and all disturbance types are retained. The drawing is non-interactive and reflows deterministically on resize/fullscreen. No semantic data or other motif changes. Browser tests verify edge containment and wind response; aesthetic evaluation is separate.

## Material Expression — VDS 0.12.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/05c502170a808dcdf308c5747b99fa6d26da6883

VDS-WLD-015–020 refine the existing Peripheral World objects without adding new objects or modifying edge reserves. Botanical shapes use continuously tapered cubic ribbons (branch and six grass blades), four connected twigs with seven varied, unoutlined leaves, three muted stone planes with partial ridge/waterline strokes, and four horizontal reflection washes that reach zero before the inner clip boundary. The same wind event drives the branch, grass and leaf responses with normalized gains 0.38, 0.78, 1.0 and onset fractions 0.12, 0.055, 0; the stone has zero response. All returns to the same calm geometry when the event envelope is zero. No independent animation/timing, no changes to article data, density, events or other tabs. Reduced motion and full-screen retain deterministic geometry. Browser smoke tests cover composition bounds, interaction, response and calm restoration; subjective aesthetic assessment remains separate.

## Situated Wandering — VDS 0.11.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/blob/da1bb983879435cfd6a1ef6a4584c1606e29f9e4/media/world-motifs.md

VDS-WLD-113–120 supersedes the former sequential placement strategy. A seeded 9×9 connected spatial world (spanning tree plus extra paths/loops) precedes walking; topology, 6 local topic fields, landmarks and article positions remain fixed in the page session. Quiet edges and occasional clusters are intentional; the first path provides an accessible nearby article. Topic selection is 70% local (mixed near boundaries), 30% global, with fallback; all stored articles are eligible, not all are placed in each finite world. Map coordinates are independent of the separate map tab, never semantic metrics. Fixed landmarks and 2.5D paths use a bounded perspective and near-plane clipping; far article presence does not disclose titles; nearby text and on-demand list preserve direct access to originals. Forward/back is independent of left/right gaze (±60°). Choose a path at junctions; wheel continuation does not auto-select multi-way forks. Return by reverse history or another route. Reduced motion uses direct input, no autonomous walking. Fullscreen and other tabs retain world state. No new APIs, storage, trackers, frameworks or other motif changes. New motion tokens are pinned in wandering-tokens.js; existing shared world-tokens.js remains unchanged. Automated topology, position, gaze, clipping and staged-browser tests are distinct from visual/perceptual evaluation.

### Situated Wandering — module delivery recovery

The v0.11.0 migration changed the exports of wandering-model.js. The entrypoint, view, model and token imports now carry a matching recovery revision to avoid mixed old/new modules in a returning browser. Failed initialization displays diagnostics and navigates to a fresh document on retry (a failed dynamic import cannot reliably be retried in the same document). Browser smoke covers a simulated stale unversioned module and an interrupted module fetch followed by retry. The original incident is consistent with cache mixing; the exact client exception has not been observed. No scenery, article data, or other motif change.

## Effortless Wandering — VDS 0.13.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/blob/33f875c85598138c511b1e62dc4da787bb5f3327/media/world-motifs.md

VDS-WLD-121–126 supersede the 0.11.0 grid and required junction stops. The finite preexisting world is now a gently irregular 48-node closed main path with eight spaced side paths, each rejoining three nodes later. The old profiles and other views remain unchanged. Forward input consumes its remaining distance across segment boundaries and continues along the main route or the current detour; back retraces actual traversal. No autonomous movement. An optional side-path selection queues/cancels a choice at the upcoming entry without moving; the next forward input traverses it. Only one nearby entry is offered; a 44px contextual icon is placed on the visible side path, or available in on-demand controls/Enter on the focused stage. No permanent direction-choice strip. Left/right gaze and reset are in the auxiliary menu; horizontal drag and arrow keys remain. The main forward/back, nearby words, and fullscreen controls remain directly available. Seed, articles, local topics, landmarks, quiet intervals and full-screen state persist. Motion profiles are pinned in wandering-tokens.js and the changed dependency graph uses a uniform cache revision. Model tests verify spacing, loops, no forced stops, distance conservation, optional queue/cancel, rejoin and reverse; the staged browser suite exercises the simplified controls, including the reduced-motion fallback and prior cache-recovery coverage. The exact feel and visual density require separate human evaluation.

## Epistemic Resonance — VDS 0.14.0

Normative reference: https://github.com/yamaguchiyoshito/vivia-design-system/tree/7d1225c6d513d8d73550e8b0243d52d01ce62d7c

Only Ripple switches to the independent seed identity. The editorial adapter reads the public Cosense project, checks complete/stable metadata, title index and body versions, retains derived state, and validates an atomic candidate before committing. No LLM, source-writing or new raw-body archive. Bootstrap is labeled explicitly; synchronized output no longer uses fixed excerpts. Exact and 3-gram Jaccard >=0.85 duplicates are removed without rewriting the text. Manual seeding is optional. 12–80 code points, sentence integrity and conservative context filtering. Structural kind is not semantic understanding. The selector samples available age bands and available encounter modes with the declared weights; selection weights are initial targets, not empirical ratios. At most 3/2 labels, original reading duration, existing landscape and outer disturbances. Provenance and reason are shown only on demand; direct links only when real edges exist, tag/term and time choices never imply causal or semantic relationships. Residue stores seed ID, text and encounter reason. The mirror is identical to the staged primary seed library, not the old article data. GitHub Actions runs collection daily/dispatch and builds on successful collection as well as existing publishing triggers.

### 波紋 — residue as cut-up material

The residue dialog (余韻) no longer links each entry to its article. A row keeps the exact fragment, its title and provenance as text, and selecting it still restores the same sentence on the water; the article link remains only on the on-demand detail of a selected word. Below the list, `カットアップ用プロンプトをコピー` copies a prompt for ChatGPT that carries the session's residue fragments with source, title, URL and collection order removed: fragments are whitespace-normalised, de-duplicated and shuffled, and the prompt asks for three cut-ups that add no words, do not restore or attribute the originals and are not rearranged to make sense. Reader calls no model and sends nothing; the text leaves only through the visitor's clipboard, with a read-only textarea as fallback when the clipboard is refused. The button is disabled with an empty residue. The fragments are already public sentences from the published seed library. No change to seed selection, encounter modes, residue capacity, motion or tokens. Whether the output reads as a cut-up is unverified: no model was called in tests.

## Landscape Continuity — VDS 0.15.0 (work branch)

Normative specification: https://github.com/yamaguchiyoshito/vivia-design-system/blob/8892ef242b6d651706f479f5bc0beeb6ddd2a857/media/world-motifs.md
Implementation plan: https://github.com/yamaguchiyoshito/vivia-design-system/blob/8892ef242b6d651706f479f5bc0beeb6ddd2a857/docs/wandering-landscape-implementation.md

The 64-node path and four seven-segment detours now traverse a real height field. Broad, gently sloped terrain ridges conceal opposing junctions without special-case render hiding. Geometry is validated before use; candidate generation is deterministic, with seed 42 as a checked fallback. Path samples and cumulative arc length govern both movement and road meshes. Rendering uses a bounded Canvas 2D software rasterizer with inverse depth, shared triangle geometry, atmospheric fog and procedural terrain/materials. Ground, roads, trees, stones and water share the same visibility geometry. Article centers and corners are tested against terrain and meshes and the rendered depth buffer; hidden focused articles return focus to the stage rather than relocating into view. Local words still provide the on-demand accessible list. Grass responds to a shared wind schedule; the main opaque tree silhouettes are static. Existing continuous walking, optional detours, reverse history, gaze, reduced motion and fullscreen remain. This is an implementation candidate, not a claim of human perceptual approval or measured frame-budget attainment.

Implementation deviations to review: the main path and detours use analytic smooth curves sampled into arc tables rather than explicit cubic spline control points; generated route spacing is a design target. The initial raster target is 0.65 CSS resolution capped at 800×480. Thin material detail is rendered in that same buffer; high-resolution contour overlays and leaf/branch wind deformation remain follow-up work. The implementation uses a bounded validated fallback seed rather than a serialized fixed-world fixture. The user-facing main branch must not be merged before review.

### Landscape candidate refinement — observed screen review

The first review artifact (run 48989507976, seed 42) showed visible path-strip gaps at forks, polygonal tree crowns, a nearly flat horizon band and weak ground/contact shading. This refinement replaces overlaid road triangles with a cached world-space union mask sampled on the depth-tested terrain; the same path samples and terrain geometry remain. The ground material adds continuous tonal fields, soft contact shade and slope shading. Distant hills vary with viewing azimuth and fade into the same atmospheric color as terrain. Trees use finer, irregular foliage lobes, tapered branches and sparse fine leaf detail. Near grass/leaf/twig details use the same wind with material gains and are drawn at CSS resolution with depth tests; opaque canopy silhouettes remain fixed and the terrain/probe proof remains unchanged. Bounded raster resolution is 0.72× CSS, capped at 960×540. Idle redraws and out-of-range article visibility work are avoided. Long in-scene labels occupy at most 340 CSS px on wide screens. Review script now records headless Chromium draw and RAF percentiles in a normal-motion wheel sequence in addition to the three reduced-motion screenshot widths. These are not physical-device benchmarks; the actual visual review and measured performance gates remain open. No other tab, sync, source data or public main is changed.

### Landscape candidate — motion/quality separation (revision 3)

Revision 2 review (run 48990628131) passed all checks. Headless Chromium render p95: 390 CSS px 33.7 ms, 768 px 45.9 ms, 1440 px 65.6 ms; startup 527/425/464 ms. Screenshots confirmed the fork/merge topology remained concealed and road-strip gaps were removed, but ground tone was uniform, the horizon still read as a band, trees were repetitive and low-poly, and the motion budget was not met. This revision bakes the world-space ground pigment once, sharpens the softly irregular road/soil boundary, softens canopy shadows, fades hills into the atmosphere, adds three seeded tree silhouettes, and separates motion raster resolution (0.44× CSS, capped 580×340) from settled detail resolution (0.82× CSS, capped 1080×620). Same terrain triangles, fixed article coordinates and exact ray tests in both quality modes. Conservative terrain tile culling, depth-only ground raster, cached vertices and scalar segment/triangle tests reduce work. Raster targets are reused; the camera settles for 160 ms before higher-quality redraw. The test report separates motion and still draw percentiles. These tuning constants are implementation parameters, not revised design-system rules. No physical-device or human review is asserted. Main remains unchanged.

### Landscape candidate — connected woodland (revision 4)

Revision 3 review (run 48991647259) passed all tests. Headless Chromium render p95 12.6/16.3/25.6 ms at 390/768/1440 CSS px; motion p95 11.6/14.7/19.6 ms. The fixed-seed screenshots still showed separated spherical crowns and straight stems. Revision 4 uses a continuous tapered trunk with shared rings, overlapping crown lobes anchored to a common branching hierarchy, closed foliage poles, rooted low shrubs and scenery anchors on detours. The ground and occlusion geometry stay unchanged. The motion raster uses 0.38× CSS up to 480×300; settled raster remains 0.82× up to 1080×620. Shared-vertex screen projections are cached; fine non-occluding leaf marks are budgeted while moving. Title surfaces are narrower. All revisions remain deterministic. The review captures moving-only RAF p95 as well as draw time; the CI also saves the staged static site for local inspection without publishing it. Actual perceived quality and device performance remain to be reviewed. Main is untouched.

### Landscape candidate — frame scheduling and review handoff (revision 5)

Revision 4 (run 48992557939) passed all automatic checks. Its headless Chromium motion draw p95 was 6.4/10.6/15.2 ms at 390/768/1440 CSS px; moving RAF p95 was 16.8/16.8/33.4 ms; startup 529/464/478 ms. The wide-screen draw itself fits 16.7 ms, but the actual frame cadence did not. This revision coalesces active movement, gaze and selection events into the existing single requestAnimationFrame loop; reduced motion and inactive direct controls retain immediate paint. Screen/depth rejection runs before exact article ray checks, without removing any exact visibility requirements. Wide motion raster is capped at 420×280, while settled rendering and all terrain/opaque geometry remain unchanged. Review records an active-input burst (zero synchronous draws), actual moving RAF percentiles and informational performance goals with 0.5 ms clock tolerance. A self-contained offline review HTML is generated from the same staged source and public snapshots, scoped only to Wandering, without changing the public main or requiring a server. The full staged-site zip remains the canonical multi-tab preview. Human aesthetic and real-device review are still separate from CI.

### Landscape Continuity — public rollout

The owner explicitly approved publishing revision 5 to GitHub Pages on 2026-12-13 JST. Candidate commit `d375bf7efd9d089279016e022da1310a78d4b8ab` passed the full candidate validation workflow (run 48993425648), including the geometry/model tests, browser smoke tests and offline preview. This rollout changes documentation only relative to that tested runtime; no change to the approved terrain, renderer, input handling, article data, or other tabs. Headless Chromium motion draw p95 at 390/768/1440 CSS px was 10.6/9.5/13.3 ms; moving RAF p95 was 16.7/16.7/33.4 ms. The wide-screen 60fps cadence goal remains unmet; real-device and human aesthetic evaluation have not been certified. Publish the tested candidate under the owner's instruction, retaining the previous main history and the existing seed synchronization / Pages workflow. Deployment success must be checked separately in Actions.

## Shoreline Liminal — VDS 0.16.0 (candidate branch)

Rules: https://github.com/yamaguchiyoshito/vivia-design-system/blob/d3fb1c36129e82e3ca7308c519fbbd764b6b8a60/media/world-motifs.md
Implementation plan: https://github.com/yamaguchiyoshito/vivia-design-system/blob/d3fb1c36129e82e3ca7308c519fbbd764b6b8a60/docs/shoreline-liminal-implementation.md

The shore is a fixed oblique view, with an asymmetric seeded wave schedule and local phase delays. It has a finite, shore-aligned depth/foam/wetness field, approximate velocity and water height per column, a 30 Hz fixed-step semi-Lagrangian foam update, independent wetness half-lives, and a small set of advected or anchored individual foam marks. The initial field is an analytic representative wet wave rather than a fully simulated prehistory. Canvas 2D inverse-maps the field to a smooth screen raster and draws a few incoming crests, tapered white lips, sparse irregular filled bubbles, and fixed peripheral stones/grass. The density shader integrates fine bubbles into soft white areas; it does not simulate microscopic bubble populations or use a regular closed-cell lattice. The 8% bright-foam coverage and 1.3:1 dense-region contrast are design proxies, not medical safety thresholds. Sparse bubbles are intentionally preserved. A fixed grid chosen at first render is reused across fullscreen/resize. Articles naturally appear at sampled locations that were covered and have been exposed, remain anchored, and use independent lifetimes and an independent RNG. Hover/focus freezes age instead of granting a new lifetime. Reduced-motion and paused direct access remains immediate; no new permanent panel or sound. The published main and all other motifs are unchanged by this candidate. Actual visual comfort and aesthetic quality, full-duration review, coverage including fine overlays, and real-device performance are not yet certified.

### Shoreline Liminal — public rollout (revision 1)

The owner explicitly approved publishing the tested revision 1 to GitHub Pages. Candidate commit `fc23d630d91d9633d262395b88f1d66f2a2440b4` passed the entire candidate validation workflow (run 49037510049): geometry/model/syntax tests, browser regression, baseline/candidate screenshots, accelerated 5/30/180/600-second timeline, and staged artifact. At 390/768/1440 CSS px, headless Chromium startup measurements were 106/140/154 ms; draw p95 was 11.4/16.4/14.2 ms, and observed frame interval p95 was 16.8 ms at all three widths (approximately 60 fps). Five-second peak bright field coverage was 6.182/6.240/6.248%; the timeline bright field proxy ranged from 2.13% to 6.14%. These figures exclude the fine overlays and are not real-device measurements. The timeline uses the 384x128 model grid with accelerated fixed-step time, not a continuous ten-minute human session. Static review shows differentiated sand/wetness/water and a quiet oblique composition, but a broad white ribbon remains prominent and sparse individual bubbles are subtle. Human comfort and perceived realism have not been certified. Publish under the owner's explicit instruction; the runtime is identical to the validated candidate. Retain the current main history, seed synchronization, and existing Pages deployment workflow. Deployment completion must be checked independently.

## Shoreline Drift v0.17.0 candidate

Integrated bottle into shoreline; shared clock and projection, local analytic velocity plus shoreward transport, independent random streams, sealed ID, on-demand static reception, legacy hash normalization. Approximate physical transport, not a full fluid coupling; release is a short outward motion; full visual review pending. Other motifs unchanged. No public deployment.

Revision 2: water-depth-driven partial glass film, small buoyancy offset, dry contact shadow and held dwell preservation. Adds a 100-seed trajectory/identity test. SVG film is a stylized approximation, not optical refraction or exact foam occlusion. Visual review pending.

Revision 3: foreground glass film samples the same shoreline front and foam field at projected bottle pixels. The mask approximates the bottle silhouette, with softened water coverage and restrained foam opacity. Not a physical refraction simulation. Review captures actual production UI with the real visible-time clock, rather than rendering an independent concept. Revision 2 passed all candidate CI (49040246688). Main unchanged.

### Shoreline Drift — public rollout (revision 3)

Owner explicitly requested Pages publication. Revision 2 passed full candidate CI (49040246688). Revision 3 candidate f250c7b4ce6c233452eb482c061c110e715ba7ca passed model/syntax tests and site staging (49040492098); its browser regression and natural-arrival screenshot review were not complete at the time of the publication request. Main publication retains the existing mandatory browser regression gate before deploying. No manual aesthetic, real-device, or precise optical validation is claimed. Only documentation differs from revision 3. Preserve current main history and all other motifs and seed synchronization. Deployment completion is checked independently.

### Shoreline Drift — revision 4, bottle size

Increase visible bottle length by a smooth factor of 1.18 at far distance to 1.40 at arrival (1.29 at midpoint), at the owner's request. Preserve trajectory, timing, perspective and article identity. The existing hit target (minimum 44 CSS px), foreground water mask, contact shadow and article exclusion rectangle all derive from the same enlarged pose length. This reader-specific tuning takes precedence over the initial size guidance in the VDS profile; no design-system release or other motif changes. Regression checks include the size curve at 390/768/1440 CSS px. Actual perceived size awaits user review.


## Shoreline Spatial Coherence — v0.18.0 candidate

The shore is a fixed rectified perspective ground plane. Z=1/(B(s)+.16)-1.25*n, X=(s-.5)/(B(s)+.16); x/W=.5+X/Z and y/H=-.16+1/Z. n is a camera-depth scene coordinate, not metres or an exact shoreline-normal coordinate. Existing shore base and nearshore field are retained; inverse mapping and a continuous offshore wave train use the common projection. Bottle starts fully above the viewport, and its constant scene length projects as min(.20W,.18H)/Z, independent of runup and elapsed time. Offshore transport is approximate and slows toward the shallows. Offscreen bottles are not focusable. User's earlier enlargement is superseded by a shared physical size calibration. No other motif is changed. Automated and human review remain distinct.

### Spatial Coherence — public rollout

Owner requested Pages publication. Candidate 61bd12376964ce518f1939823ec7b51a568bec27 passed all model/syntax and browser regression checks in run 49044936446, including the 100-seed natural offscreen entrance/landing test. Natural-arrival screenshot capture was still running at the merge decision; human perceived scale and visual comfort and physical-device performance have not been certified. The runtime is unchanged from the candidate. The projection is a normalized fixed-observer approximation, not calibrated metre-scale optics or hydrodynamics. Preserve the current main history, other motifs and seed synchronization; publish through the existing mandatory Pages regression gate. Deployment success must be verified independently.

## Dynamic Littoral — VDS v0.19.0 (candidate)
Design profile and plan: https://github.com/yamaguchiyoshito/vivia-design-system/blob/e05c745148c480b7dd6c5878b0168b2a6ca114bd/docs/shoreline-dynamic-implementation.md

The previous v0.18.0 projection and offscreen entrance remain. A deterministic event clock combines background drift, two infragravity-like components, a group envelope, and overlapping 4.8–8.2 s incident swash pulses. Front speed is a derivative of the bounded sum; water parcel flow has a separate envelope and reverses earlier. Offshore crest positions derive from the local arrival time of the same event, with c(d)=sqrt(c0²+a*d). Incoming crest intensity merges into the nearshore foam field. Nearshore field extends to n=.30; fresh/residual foam and wetness have distinct half-lives. Foam source and mark counts are tuned for the increased event frequency, not independent animation layers. The bottle follows a filtered flow plus existing mean drift, with immersion-dependent refloat and drag. A separately seeded encounter clock preserves 16–24 s opportunities and requires actual exposure; existing article lifetime, identity, and pause semantics are retained. Fixed 120 s model/render timestack and live browser review are added. Values are normalized scene approximations informed by observational literature, not fitted hydrodynamic predictions, and not a guarantee of perceptual comfort. Preserve latest main, including Knowledge Gardener and other motifs. Public deployment requires a separate request.

### Dynamic Littoral — public rollout

Owner explicitly requested Pages publication on 2026-12-13 JST. Candidate fc7285ab8574595904fc539511d802976a8e808f passed model/syntax, browser regression, live timing and renderer timestack review steps in workflow 49046886066. Natural-drift capture was still running at integration. Preserve the newer main publication-manager and observatory changes; the candidate runtime is unchanged. Merge both histories and use the existing Pages build/validation/deployment workflow. The 120-second timestack is a simulated diagnostic, not a fit to observed coastal data. Human visual comfort, perceived realism and physical-device frame timing remain unverified.

## Littoral Memory — VDS v0.20.0 candidate

[Design plan](https://github.com/yamaguchiyoshito/vivia-design-system/blob/49f18d303b3a7f0833cfdf9b70f06397ca58abb6/docs/shoreline-memory-implementation.md). The new profile overlays v0.19.0 without altering the previous tokens or the spatial projection. Wider long-period components, stronger but nonuniform incident waves, smooth signed retreat tails, and occasional weak-group long gaps extend the moving boundary. Retreat recovery does not count as a main incident pulse in the overlap metric. Residual film is a separately transported, bounded thickness proxy, initialized only on previously submerged cells upon exposure; offshore first-order upwind transport and wetness-dependent decay approximate drainage and infiltration. The initial damp-ground color outside the front remains a representative initialization, not simulated prehistory. Foam may move with residual film and subsequently anchor; bottle flotation continues to use main water depth only. The nearshore grid is 512x240 or 384x160. The old physical/semantic random streams, fixed camera, article anchor/lifetime and bottle size/arrival rules are retained. The new field is not a mass-conserving calibrated fluid solver; source thickness and time targets are aesthetic calibration values. Record measured goals and unachieved targets, and keep human visual review distinct. Public main is not changed until explicitly requested.

### Littoral Memory — public rollout

Owner explicitly requested Pages publication. Candidate 9626525313d1a189bfc422b8c03d7ce1bdc36e86 passed model/syntax, browser regression and 120/600-second renderer timestack capture in workflow 49048619682. Natural drift capture was still running at integration; the completed-step logs and artifact review were not available at that decision. Do not infer that every aesthetic calibration target was met from the functional test success. Candidate runtime unchanged. Preserve existing Observatory and other motifs. Publish through the mandatory existing Pages validation workflow. Human perceptual quality, physical-device timing and fit to measured coastal data remain unverified.

## Diurnal Environment — design-system PR #2 (candidate)

Proposal source: [Diurnal Environment / Day–Night design rules](https://github.com/yamaguchiyoshito/vivia-design-system/pull/2), revision `b795264387646f5929701ff121af83244b48d61b`. Do not identify this candidate with an already released VDS version.

- Day: 試読、路線、地図、書架、道筋、浮島、発見、観測. Night: 試読、散策、雨景、波紋、波際、星空、霧. All twelve prior route IDs remain addressable; 星空 and 霧 add #sky and #fog.
- The environment controls affordances and illumination: day is light and night is dark. The separate appearance choice (auto/light/dark) was removed on 2026-12-20 at the owner's request; the header keeps a menu only on the fog tab, for the fog's motion setting.
- Shared reading is a bridge; the same mounted article remains. An incompatible experience is suspended and the last visited exclusive destination of the target environment is restored (defaults: 地図 / 雨景). Direct exclusive hashes set their appropriate environment. History restores the environment for shared routes.
- Palette is inherited by CSS surfaces and used in material-specific canvas rendering: dark field `#101C16`, paper `#192822`, raised `#263D30`, ink `#F1EEE5`, muted `#B9C8AE`, focus `#C6AC73`. Existing light roles, serif/sans roles, source links, actions and geometry remain. No blanket filter, inversion or text transition.
- This is the first candidate for navigation and illumination. Do not introduce unimplemented future motifs or unverified association inference, automatic time/location sensing or new storage of article contents. The existing models and explicit provenance remain authoritative.
- Review: dedicated branch-only static artifact and desktop/mobile screenshots via `diurnal-preview.yml`. No Pages deployment.


## 星空 — temporary recognition (candidate)

- Night-exclusive `#sky`. The aim is not to produce knowledge records, but to change the observer's reading of existing knowledge. The field uses the night material even under an explicit light interface preference.
- Motif record (VDS-WLD-002): space — a field of view; time — one night; body — looking up; agency — connecting (active) and being offered a candidate (receptive); recognition — seeing a figure in what is already there (見立て).
- A visit opens on a sky drawn by chance (owner's decision, 2026-12-20; earlier the first sky was tonight's), captioned 「偶然に現れた空」. There is no `別の空` link: a control at each side of the field (`左を見る`, `右を見る`; 44 px, at mid-height) turns the observer's head, and each direction looked in has its own sky drawn by chance. Looking back finds the same sky with the lines left there, while the page stays open. No star's target lies under a control: within 48 px of mid-height a star keeps 70 px from the side edges. The sky looked at is there at once and enters from the side turned to over 320 ms (none with reduced motion). `今夜の空` shows the sky drawn from a seed of the night's date in Japan (a night runs from noon to the next noon), so every observer who asks for it that night meets the same stars in the same places. This shares a field, not a record: nothing about any observer is stored or sent.
- A caption under the dock always says which sky is shown and that position, size and light are not measures (VDS-ROL-003).
- Use the public trial-reading catalog; 18 article stars per sampled sky, up to 23 when other articles emerge. Decorative dust is non-interactive; random position, initial size and light are not measures of similarity, popularity or value. Use 44 px targets and native keyboard-operable buttons.
- Looking and connecting are separate acts (VDS-UIX-003: no required information behind hover). The first activation of a star only reveals it: its title beside the star and its passage in the dock. A second activation of the same star, or the dock's connect button, selects it. Titles are shown for the focused, hovered, looked-at and current star, so touch needs no hover. A looked-at star is not a selected one (`aria-pressed` stays false).
- Type follows the role of the text (VDS-TYP-101/102/103): the passage is the contemplated object and is set in the contemplative serif at passage size (20 px, 18 px on narrow widths, leading 1.95, measure 600 px); the title beside a star identifies it and is sans; loading and failure wording, actions and evidence are sans.
- Sequential selections alone create fine dashed gold lines, an observer's provisional interpretation. No links are silently asserted by proximity. The third star is a real article candidate: both endpoint links first, one endpoint link second, chance otherwise. Explicitly distinguish these cases; no AI-generated interpretation. When a catalog link is the reason, state which endpoint it concerns and its direction in words (VDS-EPI-102, VDS-CON-001); the candidate is still only a candidate.
- Gold is the possibility accent and is reserved for what is provisional: the observer's dashed line, the candidate's dashed ring and the hollow star. The current star is a fact of selection and carries a solid ink ring. State is never colour alone (VDS-COL-003): current, candidate and selected differ in shape as well.
- Once a line is drawn, the passages of its two ends are set side by side (stacked on narrow widths) under the note 「観察者が結んだ二つの一節」. Juxtaposition is the observer's act and asserts nothing (VDS-PRI-002).
- A catalog link between the two ends is a fact and is shown only after the observer has drawn that line, never before: a solid ink line set beside the dashed gold one, and the same fact in words with its direction, or the statement that the trial-reading catalog holds no such link. Ink, not gold; never line style alone (FIG EPI-005).
- The drawn lines are always available as text to assistive technology (the field's description, VDS-ACC-001) and to sight on request (`結んだ線を見る`). There is no permanent history panel.
- A passage that fails to load says so and offers `もう一度読み込む` (VDS-UIX-002).
- Asking elsewhere: once a line is drawn, `分析用プロンプトをコピー` writes a prompt to the observer's clipboard for use in ChatGPT or any other reader. The Reader itself still calls no model, shows no generated interpretation and sends or stores nothing; the copy happens only on that explicit action, and if the clipboard is refused the same words are shown to copy by hand. The prompt carries the saved text of the connected articles with their source URLs, lists the observer's lines as provisional, names catalog links (with direction) as the only links, includes the hollow star when placed, and asks for what the text says, inference and hypothesis to be kept apart (VDS-PRI-002, VDS-WLD-007).
- The reserved hollow star signifies a not-yet-articulated recognition; set it only by user action after two article selections. It stays a small hollow ring: it is not enlarged, lit or otherwise made to resemble the sixth point of B01-R1 (VDS-VIV-003). No naming, editing, completion, sharing, or save. The sky and its constellation are kept in the page's memory while the page stays open, so reading an article and coming back does not lose them (VDS-WLD-005, VDS-UIX-001). `線をほどく` erases the lines of the sky being looked at; reloading or closing the page erases every sky and its lines; nothing is written to storage. Trial-reading links use the existing direct article route.
- Fixed composition: article stars, their titles and their places never move, dim or wait (no forced animation, no adaptation delay on anything that carries information). Motion is limited to the layers in “星空 — motion” below. Dark field #101C16, material #192822, ink #F1EEE5, muted #B9C8AE, candidate #C6AC73. Reduced motion needs no alternate content; responsive grid changes only positions. Existing environment and appearance rules are unchanged.


## 霧 — Situated Fog / revision 2 (candidate)

Adopts [VDS PR #3 revision 2](https://github.com/yamaguchiyoshito/vivia-design-system/blob/22b1a112d39eec5fbc509c90be97a5cc999d6047/docs/situated-fog-implementation.md), not a released token profile.

- The user stands at a fixed virtual eye C=(0,1.6,0), looking horizontally through the existing 45° vertical-FOV night volume. No walking, pan, zoom, camera bob or automatic viewpoint change. Moon azimuth −25°, elevation 30°, relative direct illumination .35; preserve the existing 64³ R8 noise volume, calibrated-display luminance cap .075 and advected single-scattering approximation.
- Up to six existing public articles, one authentic normalized 8–40 codepoint fragment each with source span. Obtain at most 20 bodies in batches of four. No generation, adjacent passages, timed replacement, or persist. Independent seed-based world anchors: two slots each at 6–12, 14–24 and 28–42 virtual metres, two narrower yaw slots, heights .9–2.5. Seeded nonperiodic smoothstep drift between 90–160s time knots, amplitudes .65/.18/.40m. Same seed and clock as background; input never changes physical pose or density.
- CPU midpoint sample 12 steps along eye-to-word ray, integrating the shared extinction function. T≥.48 for 1.5 active seconds makes eligible; T≤.36 for 2 seconds makes ineligible; hysteresis in between. Project using the fixed perspective; reserve physical DOM bounds and source title area, 16/8px entry/exit inset, nonoverlap and maximum three words including held/focused words. Zero visible is normal, not a prompt.
- Unadorned serif native word button, 21/19px near, 17/16px middle, 16px far (rem equivalents); 1.95 leading; ≤360/280px desktop/mobile. Ink #F1EEE5, title #B9C8AE, focus #C6AC73, 44px targets. Only explicit activation holds the screen position and opens the authentic title link below (24/16px gap). Esc/repeat release, focus protects a word, no new context. Trial reading is the only outgoing semantic route. No extra controls within the field.
- Shared frame owner synchronizes the medium and projection; same world time freezes on existing policy conditions. Static/reduced/pause snapshots use a readable word if the pool is not empty; when necessary bypass density only, retaining identity and source. No new fetch, rendering scheduler or storage. On leaving, abort and dispose the activation pool and latches; page-memory world seed/time and previous offered IDs persist only within the document. Physical realism and long-dwell perceptual quality are subject to user review.

## 地図 — 島の変遷 (candidate)

Adoption basis: the Quiet Instruments rules at the top of this file (VDS 0.2.0 pin). The VDS repository was not consulted again for this change; no new token, colour or motion is introduced.

A section below the map shows how the islands changed between recorded classifications (`editorial/landscape-history.json`, published as `data/landscape-history.json`). It belongs to the exploratory profile: sans labels and controls, tabular numerals for counts, 44px date controls, 16px panel context inherited from the map.

- Form: one column per record, newest at the right, up to the latest 24. Each island is a block whose height is its article count on one scale for all records, with a 30px floor so the label stays readable; the floor means small islands are drawn taller than their count.
- Bands join islands in adjacent records that contain the same topic. Thickness counts shared topics (4px each). Bands are ink at low opacity, not island colours.
- Colour reuses the map's six island hues, assigned by island lineage traced back from the newest record, so an island keeps the hue it has on the map above. Islands with no successor are neutral. Run through a categorical palette validator, these six hues fail CVD separation and the normal-vision floor on both surfaces; they are therefore never the only cue. Every block carries the island name and count, and the selected record is repeated as a table.
- Selecting a record lists topics that moved between islands, appeared or disappeared since the previous record, then every island with its topics and counts.
- No animation. If the history cannot be loaded, the section says so and the map itself is unaffected. Other tabs do not request it.

Observed at 390 and 1440px in light and dark appearance with the two records available on 2026-12-19: no page overflow, no console errors, keyboard selection works. Not reviewed: 768px, more than a few records, forced colours, a screen reader.

## 路線 — 路線の変遷 (candidate)

Adoption basis: the Quiet Instruments rules at the top of this file (VDS 0.2.0 pin) and the conventions of 地図 — 島の変遷. The VDS repository was not consulted again for this change; no new token, colour or motion is introduced.

A section below the rail overview lists how the rail changed between recorded syncs (`editorial/railway-history.json`, published as `data/railway-history.json`). It is shown on the overview only and hidden inside a network, because it describes the whole rail.

- Form: a chronology, newest first, up to the latest 24 records, because the facts are names of sections and networks, which a list states exactly.
- 駅と区間の増え方 (above the chronology, from two records on): two lines over all records, stations and sections added since the first record. Both are counts of additions, so they share one axis that always includes zero; totals (about 1,090 against 314) are not plotted against each other and there is no second axis. Time is to scale. The distance between the lines is the growth in stations that sections have not reached; a sentence above the chart states the latest figures, including connected stations.
- Marks: 2px lines, 8px markers with a paper ring up to 40 records, lines named at their ends with the latest figure in ink (no legend), three or four muted grid values, first and last time on the time axis.
- Colour: stations `#386ca3` / `#5b9fe3`, sections `#ad760d` / `#bf8a22` (light / dark). Checked with a categorical palette validator on the paper surfaces `#F5F5ED` and `#192822`: lightness band, chroma floor, colour-vision separation (worst ΔE 21.0 light, 24.5 dark), normal-vision floor and 3:1 contrast all pass. The light pair is the map's blue and ochre; the dark pair is stepped darker than the map's, whose dark hues fail the band.
- Reading values: pointing at the chart, or focusing it and pressing the left and right arrow keys, shows one record's time, additions and totals beside a rule. The chronology below carries the same totals as text.
- Each record gives its time in Japan time, stations, sections, networks and single stations in tabular numerals, the difference from the record before in muted text, and the largest network.
- Changes are named, one per line because titles contain commas: sections opened and no longer present, networks joined, split, new and gone, and networks whose station count changed. More than 12 items of one kind are cut with a count of the rest.
- A network is called by its busiest station. The overview above uses preset names for some networks, so a name can differ between the two; the largest network is "Intelligent UI" in both.
- No animation. If the history cannot be loaded, the section says so and the rail is unaffected. Other tabs do not request it.

Observed at 390 and 1440px with the three records available on 2026-12-20, in day appearance and (1440px) dark appearance, and with a synthetic 60-record history that includes a drop in stations: no page overflow, no page errors, no failed requests, keyboard selection works. Not reviewed: 768px, a record with many changes, forced colours, a screen reader, touch.

## 堆層 — strata (candidate)

Adoption basis: the 堆層 script of the vivia. project (`scrapbox.io/vivia/custom-scripts`, `strata.js`), ported with its layout, colours and timings; VDS names 堆層 among the existing motifs that the world-continuity foundation does not replace. Rules consulted in VDS 0.20.0: VDS-COL-001/003/004 and VDS-MOT-001/002.

A day tab between 地図 and 書架 (`#strata`). Every shelf page is laid down by creation time (Japan time), newest on top. A gap of 90 minutes or more starts a new layer; at the fine scale a gap of 15 minutes does. Three display scales share one selection: 広域 draws the 90-minute layers as one continuous section, with layer height `22 + 9·√pages` px and a seam whose darkness grows with the gap; 標準 and 細部 separate the layers and state the gap in words. The right pane lists the pages of the section or of the selected layer with their times; choosing a time or a layer keeps the chosen item at the same screen position.

- **Data.** Creation time from `data/shelf.json`, links from `data/railway.json`, and two facts per page from `data/strata.json` (see pipeline architecture). No body text is published for this view. A page with no published facts yet has veins only.
- **Texture (section scale, decorative, `aria-hidden`).** A grain marks a page that embeds an image; a line marks a run of three or more consecutive one-sentence pages; a vein marks a link, with a trunk where one target is linked from several pages of the layer. When the selected page has exactly one link target that other pages also link to, that target's veins are drawn in the foil colour. Texture carries no information that is not also in the list and the linked pages (VDS-COL-003).
- **Colour (VDS-COL-001).** Three fixed mineral hues `#809886`, `#b29d75`, `#849ba0` cycle by layer index to separate neighbouring layers; they mean nothing else. The foil `#ab792e` (mixed 65% into ink) marks the shared reference. All are mixed into `--vv-paper`; text stays on the Reader's ink and subtle tokens. Contrast of the drifting titles on the mineral faces was not measured (VDS-COL-004 unverified).
- **Motion (VDS-MOT-001/002).** Changing the scale moves the existing bands to their new place in 340 ms as an aid to understanding. At the section scale up to three titles surface in the visible layers, one change every 2 s with a 550 ms fade, chosen so that every visible layer and page is visited before a repeat; this is ambience. It stops with reduced motion, a hidden page, an offscreen view, a suspended tab, and with the `題名を浮かべる` checkbox, which the source script does not have and which was added for VDS-MOT-002. Nothing is lost when it stops: every title is in the list.
- **Links.** A reviewed article opens in 試読 (`#shidoku/<id>`); every other page opens its public Cosense page in a new tab, marked `↗`.
- **Full screen.** The expand/collapse icon at the right of the heading uses the shared `fullscreen.js` (native Fullscreen API first, viewport dialog fallback), as in 星空 and 試読. The mounted view moves: layers, list, scale, selection and drift setting are kept, and only the scroll anchors are placed again. Escape and the same icon exit; leaving the tab closes it. Safe-area insets and a 44px control apply; no new token.
- **Memory.** The scale, the selection and the drift setting are kept in page memory only; nothing is stored or sent.
- **Differences from the source script.** Facts are precomputed by the library sync instead of being fetched per page in the browser; there is no hover preview card; the summary is a line beside the heading.

Not verified: the published page, forced colours, screen readers, touch devices, and whether the texture reads as intended once all facts are present over time.

## 図鑑 — zukan (candidate)

Adoption basis: the 図鑑 view of the vivia. project (`scrapbox.io/vivia/ymgc`, `script.js`: the grid controls, the white sheet and the order control), ported with its card grid, its defaults and its batch size. Rules consulted in VDS 0.20.0: VDS-COL-001/003/004 and VDS-MOT-002.

A day tab between 堆層 and 書架 (`#zukan`). Every shelf page is one card on a white sheet: the title, then the page's first image, or the excerpt where the page has no image. A card with neither shows the title alone.

- **Data.** Title, excerpt and creation time from `data/shelf.json`, the update time from `data/strata.json`, the number of pages linking to a page from `data/railway.json`, and the image address from `data/figures.json` (see pipeline architecture). Railway, strata and figures are optional: without them the cards show excerpts and the missing sort keys place pages last.
- **Images.** Only `https` addresses on Cosense files, Gyazo and YouTube thumbnails are published; anything else is dropped at sync time and the card falls back to the excerpt. Cosense files are requested as thumbnails. Images load lazily, without a referrer, and a failed image is replaced by the excerpt. The image is decorative beside its title (`alt=""`).
- **Controls.** 並べ替え (作成日時, 更新日時, 被リンク数, タイトル), 並び順 (the button states the current direction in words), 列数 (自動 or 2–12), サイズ (the minimum card width while 列数 is 自動), 縦横比 and 間隔, and 初期化. Defaults follow the source: automatic columns, 147px, ratio 1.1, 12px gap, newest first. Titles sort in natural order; equal keys fall back to the title, and an unknown key sorts last in either direction.
- **Batches.** 120 cards are placed at a time; the next batch is added when the end of the grid approaches the viewport. Changing the order rebuilds from the first batch.
- **Colour (VDS-COL-001).** The sheet is fixed white `#fff` with the source's ink `#263d30` and secondary `#46614c`, in both day and night appearance of the Reader, because the figures are drawn for a white ground. Rules, focus and accent use the Reader tokens. Contrast was not measured (VDS-COL-004 unverified).
- **Motion (VDS-MOT-002).** None. The grid changes at once when a control changes.
- **Links.** A reviewed article opens in 試読 (`#shidoku/<id>`); every other page opens its public Cosense page in a new tab, marked `↗`.
- **Memory.** The six display settings are kept in `localStorage` under `vivia-reader-zukan-v1`. It holds no page, title or reading history, and nothing is sent.
- **Differences from the source.** The source's 最終閲覧 and 閲覧数 orders are absent because the Reader publishes no access data; the 白背景 and 新規タブ switches are fixed (always white; reviewed articles stay in the Reader); the hover preview is absent.

Not verified: the published page with real image loading at scale, forced colours, screen readers, touch devices, and a third-party image host refusing the request.

## 星空 and 試読 — full screen

Both views expand through the shared `fullscreen.js` used by 波紋 and 波際: the native Fullscreen API first, a viewport dialog where it is unavailable. The same icon button toggles it, with the labels 全画面表示 / 全画面を解除; Escape leaves; leaving the tab leaves it too.

- The mounted scene is moved or enlarged, never rebuilt. 星空 keeps its stars, lines and the opened passages; 試読 keeps the article, its opened body and its scroll position.
- 星空: the button is the last of the dock's actions. Expanded, the field takes the height the dock leaves; the dock keeps at most 45% of the height and scrolls inside itself. The scene remains the panel's first child after returning.
- 試読: the button sits at the right end of the footer (in the footer row at 620px and below). The 操作方法 dialog travels with the paper and owns Escape while open, so one Escape closes the guide and the next leaves full screen.
- No new colour, type or motion. A failed switch is reported in the view's existing status line.

Observed on the staged site at 1440×900 and 390×844, natively and with the dialog fallback forced: the scene fills the viewport, state is kept across entering, leaving and changing article, leaving the tab closes it, no page errors. Not reviewed: 768px, real iOS Safari (which lacks element fullscreen on iPhone and therefore uses the dialog), screen readers, forced colours.

## 星空 — motion (candidate)

Applies VDS-MOT-001/002 and Ambient Temporality (VDS-MOT-101–108). The three layers of VDS-MOT-102 are independent. The values live in `sky/motion.js` (`SKY_MOTION`) as candidates; they are not design-system tokens yet.

| Layer | What changes | Time |
| --- | --- | --- |
| Response | The observer's dashed line grows from the earlier star to the later one | 320 ms |
| Response | A catalog link, if any, is then drawn in the direction the catalog states: source to target, or outward from the middle when the two link each other | 480 ms |
| Recognition | The candidate's dashed ring (and its dot, when the star is new to this sky) appears once | 1,200 ms after 800 ms |
| Recognition | The stars of another sky appear; the sky itself is there at once | 300 ms |
| Environment | Dark adaptation: decorative dust goes from 35% to all of it by rank, each speck over 6 s | 75 s |
| Environment | Dust breathes in four groups, ±8% of its opacity, two-scale seeded noise | scales 47–113 s, not periods |
| Environment | A veil (opacity 0.10–0.78) crosses the field above the dust and below lines and stars | scales 150–300 s |
| Disturbance | A meteor: a one-pixel ink head with a short trail, descending | 0.7–1.2 s, 4–9 min apart |
| Hour | The field is tinted by at most 6% toward #668C7C away from 01:00 in Japan; the base colours are the deepest night | wall clock, not animation |

- VDS-MOT-001: the state, the text for assistive technology and the candidate's wording are complete before any of this starts. Any input, redraw or resize ends the growth at its final form. Direction is carried by the existing words; the growth only repeats it.
- VDS-MOT-103: positions are the ground of the observer's lines, so there is no rotation of the sky, no parallax and no drift of stars. Article stars do not twinkle: a blinking control reads as a notice or a rank.
- Stopping is checked on every 250 ms tick as well as on change events, so a missed or late `visibilitychange`/media-query event cannot leave the environment moving.
- VDS-MOT-105/107: the environment updates four times a second, is independent of input, and its numbers are bounded in tests (a 250 ms step under 0.4%, five seconds under 5% for breathing).
- VDS-MOT-106/108: the environment's time is visible, active time. It continues across changing sky, full screen and reading an article; it stops, without a jump on return, when the tab is left, the page is hidden, the field is out of view, motion is reduced, or `星空の動き` is switched off in the header's `星空の設定`. Stopped by the setting it keeps its current state; with reduced motion it shows the settled sky (all dust, no veil) and lines appear complete.
- Meteor (External Disturbance, VDS-MOT-109–115). It comes from nothing the observer did and means nothing: its times are visible, active time from a seed that differs with every page load, never from input, selection or the sky shown (VDS-MOT-109). The first minute is quiet; the first crossing falls within the next four minutes, later ones 4–9 minutes apart, one at a time (VDS-MOT-113). It is ink, never gold, is drawn above the dust and below lines and stars, receives no input and changes no star, title, line or text (VDS-MOT-114). Its path passes no article star within 44 px (24 px, just outside the 44 px target, when the field is narrower than 610 px and stars stand closer); an occurrence with no such path is skipped. It appears and fades without a jump, is not announced, and does not occur with reduced motion or while the environment is stopped (VDS-MOT-115).
- A rule considered and rejected: holding a meteor back for some seconds after a selection. VDS-MOT-109 forbids changing the rate by what the observer does; the clearance from stars is what keeps a crossing from reading as an answer.
- Revised after viewing on a real display (owner, 2026-12-20): dark adaptation 180 s → 75 s (too slow), veil maximum 0.42 → 0.78 and its scales shortened (too faint over minutes). With 75 s the dust changes by up to about 8% of its specks in five seconds at mid-adaptation, which is more than VDS-MOT-105's first hypothesis allows for a background; after adaptation the hypothesis holds.

Checked with a controlled clock at 0, 5, 30, 180 and 600 s at 1440 and 390 px, and with reduced motion: 87 of 250 specks visible at first, 149 at 30 s, all by 75 s; a meteor was observed at 1440 and 390 px and none with reduced motion; screenshots were compared by eye at 1440 px only. Not reviewed: real-time viewing over minutes, the veil's visibility on real displays, contrast of the tinted field at the edges of the night by measurement, 768 px, screen readers, forced colours.

## 庭 — tended land (candidate)

The rules below were agreed in design review and the 庭 view follows them; what was built is described under Implementation. The `GDN-` identifiers are local to this file and are not design-system rule numbers. Rules consulted in VDS 0.20.0: VDS-WLD-001/003/006/007/008, VDS-WLD-015–020, Perceptual Comfort, VDS-COL-001 and VDS-MOT-002.

Concept: neither city nor wilderness but 里 — ground that a hand keeps tending, continuous with ground the hand has left and that is returning. The form is a dry garden (枯山水) seen from the veranda. One stone stands for one map topic (`tags` in `data/landscape.json`).

Meaning

- **GDN-001 — One Material, One Meaning / 一素材一義.** Raked gravel states how recent the tending is, moss states how long the hand has been away, a stone states that a topic exists. One state is never told by two materials.
- **GDN-002 — Absolute Days / 絶対日数.** A page's stage is the number of days from its last update to the moment of viewing, with boundaries at 3, 21 and 90 days. Rank and relative share never decide a stage.
- **GDN-003 — Stone Invariance / 石の不変.** Position, shape and size of a stone do not change with recency. Size follows the number of pages only. Moss may cover a stone; it never moves it.
- **GDN-004 — Moss Is Departure / 苔は離れた手.** Every stone has a moss collar of the same width. Neglect is only the moss that has left the collar for the gravel: pale within 90 days, dark beyond.
- **GDN-005 — Rake as Clock / 砂紋は時計.** The more recent the tending, the more closed and raised the rake lines. Older, they flatten, break, and vanish under moss. Rake lines are never added as ornament.

Composition

- **GDN-006 — Subtraction / 引き算.** The scene holds the wall, gravel, stones, moss, the borrowed ridge line and the veranda frame. No pond, lantern, tree, blossom or artificial light. Refinement is never bought by adding an element.
- **GDN-007 — Odd Groups / 奇数の群.** Stones are set in groups of three, five and seven; the stone with most pages leads its group. No even spacing, grid or mirror symmetry.
- **GDN-008 — Designed Emptiness / 設計された余白.** The empty ground running from the middle of the veranda to the back is decided first and the groups are placed outside it. Nothing is placed to fill it.
- **GDN-009 — Fixed Seat / 動かない席.** One fixed viewpoint on the veranda. No zoom, rotation or plan view. The composition is fixed and a redraw draws no new random numbers.
- **GDN-010 — Level Wall / 水平の塀.** The wall is one level plane closing the depth of the garden. Its stains are age; they carry no data.

Perception and colour

- **GDN-011 — Perceptual Comfort / 知覚の安全.** Closed shapes of equal size are never packed together. Concentric rake lines belong to a group, not to each stone. No stipple, gloss or high-contrast stripes.
- **GDN-012 — Three Minerals / 三つの鉱物.** Colour is the three 堆層 minerals — water, earth, leaf — mixed with paper and ink. Night is the same garden darker; it adds no hue.
- **GDN-013 — Soft Foot / 溶ける足元.** A stone's foot sinks into moss or gravel and shows no cut edge. Shadows fall from one direction for every stone.

Reading and motion

- **GDN-014 — Named on Request / 求められて名乗る.** A stone shows its name only when chosen. The choice states the topic name and the number of pages in each stage in figures; colour and shape alone carry no meaning.
- **GDN-015 — Stillness First / 静止が基本.** Stones and rake lines do not move. Only the light may change, and with reduced motion nothing moves. Provisional: motion has not been designed.

Known tension: the collar of GDN-004 means moss is not purely a sign of neglect (GDN-001). It is kept because a stone without it reads as laid on the gravel rather than set in it.

### 庭 — implementation

A tab shared by day and night (`#garden`), after 霧 and before 書架: like 試読 it stays when the environment changes, and night is the same garden darker (GDN-012).

- **Data.** Topics and their pages from `tags` in `data/landscape.json`; each page's last update from `data/strata.json`. A page in several topics is counted in each. The update times are optional: without them the stones are set, the rake lines are drawn at a neutral depth, no moss leaves the collars, and the heading says the state is not drawn. A page with no published update time is counted as unknown, in no stage.
- **Time.** Days are counted from the moment the view is mounted (GDN-002); the picture does not advance while it stays open.
- **Composition.** `garden/model.js` fixes it from topic names and page counts alone (GDN-003, GDN-009): groups of 7·5·3·5·3·7·3·3 for the present 36 topics, the topic with most pages leading each group. Two compositions exist, one at 620 px of view width and above (1316×740) and one below (700×860); changing class lays the stones again, otherwise a resize only rescales.
- **Reading (GDN-014).** Each stone is a button over the canvas, in order of page count, labelled with the topic name and its figures. Choosing one shows its name on the scene and the figures below; choosing it again withdraws them. The canvas itself is hidden from assistive technology.
- **Full screen.** The shared `fullscreen.js`; the scene is moved, not rebuilt.
- **Motion (GDN-015).** None.
- **Colour.** The scene's colours are fixed values in `garden/index.js`, mixed from the three minerals, paper and ink; the surrounding text uses the Reader tokens. Contrast was not measured.

Observed on the staged site at 1440×900 and 390×844, day and night: 36 stones, a painted canvas, choosing and withdrawing a stone, the view and the choice kept across the environment change, full screen entered and left, the missing-update-times case, no page errors. The empty ground of GDN-008 is checked only as "no stone within 5% of the width around 45%, nearer than depth 0.2" at the wide composition.

Basis: static mock-ups at 1440 px compared by eye — the real data of 2026-12-20 (every page within 21 days, so no moss beyond the collars) and a simulated neglected state, day and night. Not designed or reviewed: the empty ground of GDN-008 by measurement of the space between stones, the 390 px composition by design review (it is a scaled rearrangement, compared by eye once), 768 px, motion, contrast by measurement, screen readers, forced colours, touch devices, small far stones as pointing targets.

## 書架 — book forms (candidate)

The day tab `#shoka` keeps its data, order and links; what changes is how one title becomes a book and how a day is laid on the shelf. Rules consulted in VDS 0.21.0: VDS-COL-001–004, VDS-TYP-101/106/107, VDS-MOT-001/002 and World Continuity (書架 keeps its own motif). The model is `apps/reader/src/experiences/shelf/model.js`; it is pure and tested by `tests/shelf-model.test.mjs`.

- **Determinism.** Format, spine pattern, cover and posture come from the title alone (two independent hashes); clustering and the colour family come from the day's arrival times and first title. Nothing is random and no new data is published.
- **Title on the spine.** One to four vertical columns at 16, 14 or 13 px, chosen as the largest setting that holds the whole title. Lines break between words (`Intl.Segmenter`), particles and closing marks stay with the word before, opening marks with the word after. A trailing parenthesis, or the part after a colon or dash, is a subtitle in its own smaller column (13 or 12 px) set at the foot. Latin runs sideways and breaks at spaces. A title that overflows the smallest setting ends in “…”; the full title stays in the slip, the tooltip and the accessible name.
- **Formats.** 薄冊, 文庫, 新書, 四六判, 菊判 — heights 178–242 px. The pool depends on the title's length and a book moves to the next taller format until its title fits. A 薄冊 holds a short title only and carries no time.
- **Spine patterns.** 無地, 題箋 (paper label), 帯 (band behind the time), 箔線, 背継ぎ (cap) and 枠. All six use the book's own cover/print pair; the label is #f6f0dc on #2b2f26.
- **Covers, piles, leaning.** The first book of each cluster faces out: a line drawing (eight motifs) with the title, or type alone in a frame when the title is long. Two or three consecutive short titles may lie flat as a pile, oldest at the bottom. The last upright book of a cluster of four or more may lean on its neighbour. A chosen upright book rises 9 px; a chosen flat book slides 9 px. Selection is also carried by `aria-pressed` and the marker tab, not by colour.
- **Clusters and boards.** A silence of 90 minutes — the 堆層 boundary — starts a new cluster, closed by a bookend. From 691 px the day wraps onto as many boards as it needs and the slip stays in view beside them, below the masthead; below that width the day remains one board that scrolls sideways. A day of more than 60 books opens with its first 48; the rest are laid out on request.
- **Day link.** The chosen day is carried in the address as `?day=YYYY-MM-DD` (Japan time; `unknown` for books without a date) beside the unchanged `#shoka` hash, written with `history.replaceState` so choosing days adds no history entries. A link with a valid day opens that shelf; an unknown or missing day opens the newest one and the parameter is dropped. The newest day leaves the address clean, and the parameter is removed when the tab is left.
- **Slip.** The title is held to three lines and the passage to seven (six on narrow screens), with the last line faded only when text is cut. A book with no excerpt shows a short slip with the title and time alone.
- **Colour families.** A cluster is bound in one of four families — 森 (green), 鉄 (slate), 土 (clay), 砂 (sand) — so the facing cover and the spines beside it read as one set; before, each book drew its colour independently and a cover rarely matched its neighbours. Families rotate from cluster to cluster, starting from the day's first title. Each family has four tones, deep to paper: the cover takes the deep tone, spines take any. The print of the two light tones is the family's own dark rather than a neutral, so bands and caps repeat the deep cover colour. Purpose of the fixed values (VDS-COL-001): book cloth and its print inside the shelf scene only; six of the sixteen pairs are the earlier palette, ten are new tones of the same four hues. The date tiles' miniature shelves use the same tones.
- **Contrast.** Print on cover, deep to paper: 森 6.21, 4.74, 6.87, 7.16; 鉄 5.67, 5.71, 6.93, 6.90; 土 5.60, 4.66, 7.42, 7.39; 砂 5.00, 6.16, 6.07, 7.43; label 11.98 (computed from the fixed values, WCAG relative luminance; asserted in the model test). The band inverts the same pair.

Observed on the staged site with Noto Serif CJK JP at 1440×1000, 768×900 and 390×844, day: all 1,336 books across 26 days measured with no title outside its spine, cover or flat book; the 152-book day opened in two steps; the slip following the scroll; arrow keys moving through 48 books in order; the short slip for a book without an excerpt; no page errors. With the shelf of 2026-12-24, 27 titles (2.0%) end in “…”; before the change 25% did. Not observed: the dark appearance, reduced motion, Yu Mincho and Hiragino metrics, and real devices.
