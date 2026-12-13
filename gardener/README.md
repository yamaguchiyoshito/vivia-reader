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
