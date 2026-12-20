# 回廊 — Reader experience

Status: active implementation contract. VDS dependency: vivia-design-system 0.21.0 / VDS-WLD-195〜200.

- Night environment, public hash #corridor; catalog snapshot only on mount. No new data endpoint or speculative article fetch.
- Session pool: first 20 valid unique reviewed catalog entries. Position determines article ID and one of five cyclical question templates; each lap visits the same set once. An alternate sequence avoids immediate repeats at the seam.
- 2.5D DOM perspective: at most five local exhibits. A visible exhibit retains its ID; article source and original text are never rewritten. Questions are templates, not claims of actual relationships.
- Wheel, buttons and keyboard move forward/back; reset returns to entrance. Reduced motion snaps; lifecycle activation owns wheel/key handlers and stops animation on suspend. Explicit excerpt loads use the shared cache and abort scopes.
- History is in-memory, capped at 100 steps; switching tabs preserves the same mounted instance. Source links and #shidoku/<id> remain available. No publication, telemetry or storage writes.
- Future scope: adaptive semantic routing, speed-dependent detail, richer media and empirical recognition-change measurement.
- Verify: node --test tests/corridor.test.mjs tests/experience-registry.test.mjs; published staging and browser navigation smoke in CI. No claim of recognition improvement.
