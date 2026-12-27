# 覆字 / Traces — implementation contract

- Route `#traces` (unchanged), label 覆字, shared day/night, pack 痕跡 (`traces`, added from the shelf; a direct link opens it as a visit). Meaning and appearance: DESIGN.md, 覆字.
- Data: required `word-writes` (stored index), `shelf` and `catalog`. `scripts/build-word-writes.mjs` reads every shelf page of the public project anonymously and keeps, per page, the order in which it writes the sixteen chosen words; no sentence or body is stored. The sync does not run it. A page that left the shelf is left out at read time.
- Model (`model.js`, pure): `chooseWords`, `buildWordWrites`, `validWordWrites`, `writingModel`, `trends`, `weekly`, `layout` (seeded, one continuous writing that wraps; a write never moves), `front`, `coverOf`, `pick`.
- Rendering (`render.js`): one canvas. Seen whole, writes are stamped from a sheet of the sixteen words; nearer than 1.3× they are drawn as text. A day change, a resize, a zoom or an appearance change redraws on the shared frame scheduler; leaving the tab cancels it. Device fonts decide the letterforms.
- Validation: `node --test tests/*.test.mjs`; stage with `node tools/build/stage-site.mjs _site`; `node scripts/smoke-traces.mjs _site` (390/768/1440: count shown, no overflow, 44px controls, an inked surface, an earlier day, the list and its links, choosing a write, the dark ground, return to the tab, no errors). Safari, Firefox, devices and aesthetic judgement are not certified by automation.
- Rollback: revert the feature commit; `data/word-writes.json` can stay.
