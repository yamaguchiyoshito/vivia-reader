# Knowledge Gardener

毎日20:15 JST、既存の `editorial/seed-state.json` を読み取って構造指標、前回との差分、接続・休眠記事・異なる連結成分間の候補を生成する。Cosenseへの書き込み、追加API呼び出し、生成AI、個人的な会話・関心情報の保存は行わない。

- `snapshot.json`: ページID、タイトル、更新日時、本文ハッシュ、有向辺。次回差分の基準。
- `latest.json`: 取得元時刻、構造指標、差分、候補と根拠語。初回は baseline=true。取得元時刻が変わらない場合は前回差分を保持するため、読む側は sourceAsOf を確認すること。
- `unresolvedReferences`: 選別された収録範囲で解決できない参照。リンク切れとは断定しない。
- 類似度は既存の特徴語・タグに対するIDF重み付きコサイン。意味の同一性ではない。構造距離は無向連結成分と2-hopによる区分。直結済みの組は除外する。休眠候補は片方が7日以内、他方が30日以上未更新。

実行: `node --test tests/knowledge-gardener.test.mjs`、`node scripts/knowledge-gardener.mjs editorial/seed-state.json gardener`。

出力は公開リポジトリの公開由来データのみ。Readerの画面やPagesの公開ファイル構成は変更しない。PRでは検証とartifact生成のみ。mainの定期・手動実行でのみ結果をコミットする。個人フィードバックやInterest Radarの個人プロファイルはここには保存しない。

## Exact analysis reuse

`analysis-receipt.json` binds the source bytes, analyzer/runtime and the two output digests. Exact repeat preserves the last observed delta and skips analysis before candidate enumeration. The persist job checks its computation revision and refuses stale results. See [pipeline architecture](../docs/architecture/pipeline-architecture.md).

## Exact candidate index (R06-A)

Candidate enumeration now uses an inverted index of normalized feature → ordered article IDs. Only pairs with at least two distinct common features reach the existing scoring/ranking logic. IDF, cosine summation order, thresholds, graph distance, recency, dormant classifications, output limits and tie order are unchanged. All global document frequencies and connected components are still recomputed on a changed input; this is exact candidate pruning, not approximate nearest-neighbor retrieval or partial incremental analysis.

For N articles, posting storage and per-row counters are O(N + total feature postings); enumeration work is proportional to the upper-triangular posting visits plus the qualifying candidates (and their per-row sort), instead of checking every pair's complete feature sets. Frequent terms or dense common features can still lead to quadratic time and the retained candidate result list can still be quadratic. No approximation or arbitrary term-frequency cutoff is introduced.

The test-only frozen all-pairs analyzer is pinned to 3f249e29e27097024a2f654b5cbe7168dff046a7; differential tests compare complete output on the current public source and deterministic synthetic fixtures with normalized duplicate terms, ties, edges, deletions and time changes. Run `node tools/gardener/benchmark.mjs` for three alternating reference/candidate samples, including 10,000 sparse synthetic articles and a dense case. The existing analysis receipt includes the changed implementation bytes, so it invalidates automatically; no schema or source timestamp changes. [Benchmark source](../tools/gardener/benchmark.mjs).

## Loop observation (P0)

`scripts/knowledge-loops.mjs` は同じ `editorial/seed-state.json` から、依存の向きを持つ2層の和グラフ上の有向閉路を列挙する。Gardener本体の `snapshot.json`・`latest.json`・`analysis-receipt.json` は読み書きしない。`loops.json` に前回との差分は含めない。

| 層 | 辺 A→B の条件 | 意味の代理 |
|---|---|---|
| `reference` | AがBへリンクする | AはBを前提にする |
| `specialization` | 正規化したAのタイトルがBのタイトルを真に含む（Bは2文字以上） | AはBについての記事 |

- `knots`: 2記事以上の強連結成分。閉路が属するもつれの単位。
- `loops`: 単純閉路。最小IDから始まる一意な表記で1回だけ出力する。`kind=reference` はリンクだけで閉じる循環参照、`kind=tangled` は少なくとも1歩がリンク層に無く、リンクだけでは閉じない閉路。
- `retroactive`: その一歩が、自分より後に作成された記事へ向かう（過去の記事が後から書き換えられて未来を指した）ことを示す。
- 順位は tangled 優先、次に短い順、次にID順。出力は上位40件、総数は `metrics` に残す。列挙上限（5000件・長さ8）に達した場合は `enumerationTruncated`・`lengthLimited` が true になる。
- 同名タイトルが複数ある場合はどの層でも解決しない。

これは構造上の代理であり、階層を越える自己言及（ストレンジループ）であることの意味的な証明ではない。階層シフトの向きと反転の検出は、リンク行の文脈がSeedから取れる辺が少ないため未実装。

特化層は記事数×一意タイトル数の部分文字列判定であり、記事数に対して二次。

実行: `node --test tests/knowledge-loops.test.mjs`、`node scripts/knowledge-loops.mjs editorial/seed-state.json gardener`。

Knowledge Gardenerのワークフローが本体の直後に実行し、`gardener/loops.json` を同じ `gardener` writerの出力として永続化する。出力は入力と実装だけで決まるためreceiptは持たず、既存ファイルとバイト一致なら `decision=reuse` で書き込まない。本体とループ観測のどちらかが `analyze` のときだけartifact生成と永続化を行う。コミットはmainの定期・手動実行のみ。
