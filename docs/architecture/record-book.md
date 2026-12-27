# 記録帳 / Record book — data contract

Status: active for 覆字 (`#traces`) only. Everything else in this document that says "proposed" is not implemented.

## Purpose

One file that holds everything a work may read about one person's writing, so that a work does not need an index of its own. It is the first step of a proposal (not adopted) to offer works to people other than the owner of this library; see the project discussion of 2026-12-27.

## Current behavior

- File: `data/record-book.json`, published as `data/record-book.json`. Module: `apps/reader/src/data/record-book.js` (pure, published as `record-book.js`).
- Built by `node scripts/build-record-book.mjs` from the public project, anonymously and read-only (about ten minutes). The library sync does not run it: the file is as of the day it was built (`asOf`).
- 覆字 reads the record book and nothing else about the writing. `catalog` is still read: it is the Reader's own list of pages that open in 試読, not a record of the writing.

| Field | Tier | Meaning |
| --- | --- | --- |
| `schemaVersion` | — | 1 |
| `asOf` | — | Seconds; when the bodies were counted |
| `source` | — | `{kind:'cosense', project}` |
| `words` | standard | The words written most, chosen by count alone (`chooseWords` in `traces/model.js`) |
| `pages[].id`, `title`, `created`, `updated` | required | From the page list; `updated` is never before `created` |
| `pages[].chars`, `lines` | required | Code points and lines of the published lines |
| `pages[].words` | standard | The order in which the page writes the chosen words, one digit per write; empty when it writes none |
| `pages[].days` | standard | `[[day, lines], …]`: how many lines were written on which day, counted from the day the page was made (Asia/Tokyo) |

Links and views (optional tier) are not stored.

## Invariants

- No sentence and no page body is stored. A body is read, counted and let go. Lines the library sync keeps out of published bodies are kept out of every count.
- `validRecordBook` refuses a book whose days do not hold every line, whose pages repeat, or whose word order names a word that is not in `words`.
- A page that changed its title or left the shelf since the shelf was built is skipped, not guessed.

## Proposed, not implemented

- A record book per person, kept by vivia, for people other than the owner; daily changes kept instead of overwritten; times rounded to the day in a public gallery; words chosen per person for writing that is not in two-kanji words.
- `recordBookUntil` cuts a book at an earlier time. It exists to check a work against less writing; no screen uses it.

## Verification

`node --test tests/record-book.test.mjs tests/traces-model.test.mjs`; `node scripts/smoke-traces.mjs _site` after staging.
