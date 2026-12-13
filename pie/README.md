# PIE Evidence Foundation (M1)

[Implementation specification](../docs/observatory/implementation-spec.md)

This milestone implements the source-independent core, not live data collection.
All test records are synthetic. Do not place actual source configuration, credentials,
conversation exports, personal assertions or evidence files in this public repository.

## Run
```sh
node pie/core/privacy-guard.mjs
node --test tests/pie-evidence.test.mjs
```

- contracts.schema.json: versioned contracts for Source, Evidence, Signal, Context,
  Dividual, Interest/Question/Practice nodes, Relation and Assertion.
- evidence.mjs: source registry, content hashing, revision IDs, in-memory store,
  cross-post candidates, adapter ingestion and coverage results.
- validate.mjs: restricted schema validator for the supported contract keywords.
- fixture.mjs: synthetic adapter, used for eight source instances.
- privacy-guard.mjs: scoped tracked-file allowlist and credential pattern checks;
  not a comprehensive personal data detector.

## Boundaries and next steps

The in-memory store is a test implementation. No private repository, durable storage,
live adapters, authentication, deletion handling or actual interest inference is enabled.
The caller must provide a properly scoped source registry and persist the successful
cursor only after the corresponding evidence is durably stored. Partial ingestion
preserves inserted records but does not advance the cursor.

Cross-post groups are candidates, not verified identity or independent evidence.
The fixture models two accounts belonging to the same person without assigning
either account a dividual. Source ownership never implies authorship.

Next: implement durable private storage and real GitHub / Cosense adapters,
then verify pagination, source coverage, attribution and explicit scope approval.
