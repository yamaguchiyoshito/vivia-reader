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
