# Reader source layout

The first mechanical migration places nine existing experience implementations under `src/experiences/<experience>/index.js`. Shell and shared runtime/model modules remain at the root until their own migration. No rendering or data semantics are changed.

| Experience | Public module |
|---|---|
| reading | reader.js |
| rail | rail.js |
| map | map.js |
| shelf | shelf.js |
| rain | rain.js |
| observe | observe.js |
| trail | trail.js |
| islands | islands.js |
| discovery | discovery.js |

Source imports resolve against the source tree. `config/public-site-layout.json` retains existing flat public module URLs and explicitly declares transitional import relocations. `tools/build/relocate-imports.mjs` verifies that each declared source/public import resolves to the same module and preserves query strings; the deployment stage produces the previous bytes. This is a migration bridge, not a new permanent bundler. Update the mapping when moving another module. Do not edit generated output.

Run `node tools/build/stage-site.mjs _site` from repository root. Serve `_site`, not the raw root. For mechanical-move PRs, the CI compares the entire artifact to the exact base checkout. Read [engineering rules](../../docs/engineering/engineering-rules.md) and [target architecture](../../docs/architecture/target-architecture.md).
