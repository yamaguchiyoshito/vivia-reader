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
