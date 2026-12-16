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

これは構造上の代理であり、階層を越える自己言及（ストレンジループ）であることの意味的な証明ではない。階層シフトの向きと反転は決定論的には検出せず、下記の意味評価の提案から受け取る。

特化層は記事数×一意タイトル数の部分文字列判定であり、記事数に対して二次。

実行: `node --test tests/knowledge-loops.test.mjs`、`node scripts/knowledge-loops.mjs editorial/seed-state.json gardener`。

Knowledge Gardenerのワークフローが本体の直後に実行し、`gardener/loops.json` を同じ `gardener` writerの出力として永続化する。出力は入力と実装だけで決まるためreceiptは持たず、既存ファイルとバイト一致なら `decision=reuse` で書き込まない。本体とループ観測のどちらかが `analyze` のときだけartifact生成と永続化を行う。コミットはmainの定期・手動実行のみ。

## Loop semantic evaluation

`scripts/loop-evaluation.mjs` はモデルを実行しない。外部の評価者（定期実行のChatGPT等）に渡す根拠パケットを作り、返ってきた提案を現在の公開ソースに照合する。受理した評価はすべて仮説であり、本人の評価（採用・保留・既知・棄却）でも公開の承認でもない。

- `brief`: `gardener/loop-brief.json`。上位40閉路の記事・ステップ・種子文（記事ごと最大12文。他の構成記事のタイトルを含む文、句法分類のある文、原文順の順）と `binding` を出力する。`binding` は閉路の形と構成記事の本文ハッシュに結び付く。
- `validate`: 提案ファイルを検証し、受理した評価と、理由付きの却下一覧を出力する。

提案ファイルの契約:

| 項目 | 内容 |
|---|---|
| ファイル | `schema_version=1`、`producer={name,model_version,prompt_version}`、`proposed_at`（UTC ISO）、`evaluations` |
| 評価 | `loop`、`binding`、`operation`（その閉路をたどると説明・生成・移植・問い直しできること）、`steps` |
| ステップ | 閉路のステップと同じ順。`from`、`to`、`shift`（`up`: 参照先の方が一般・抽象、`down`: 具体、`lateral`: 同水準または判断不能）、`inverts`（参照元が参照先の主張を否定・反転する）、`anchor`、`explanation` |
| アンカー | `{seed_id,quote}`。種子はそのステップの両端の記事のいずれかに属し、現在の本文ハッシュと一致し、`quote` は種子文の部分文字列（4文字以上）。`null` は `shift=lateral` かつ `inverts=false` のときだけ |

契約に従わないファイルは全体を拒否する。未知の閉路、古い `binding`、根拠と一致しないアンカーは評価単位で却下し、理由を残す。余分なキー（判定・採否など）は受け付けない。

受理した評価からコードが次を計算する。

- `levelCirculation`: 一周の `shift` の和（up=+1、down=−1）。0でなければ、各ステップの階層判断を単一の階層で説明できない（`level-crossing`）。
- `inversions`: 反転ステップ数。奇数なら一周すると主張が否定されて戻る（`inverting`）。
- どちらでもなければ `feedback`。

根拠は種子文だけであり、本文全体の読解ではない。種子文のない記事を含むステップは `lateral` にしかできない。

実行: `node --test tests/loop-evaluation.test.mjs`、`node scripts/loop-evaluation.mjs brief editorial/seed-state.json gardener`、`node scripts/loop-evaluation.mjs validate editorial/seed-state.json <proposals.json> [<evaluated.json>]`。

briefはKnowledge Gardenerのワークフローがループ観測の直後に生成し、`loops.json` と同じ規則（バイト一致なら再利用、mainの定期・手動実行のみコミット）で `gardener` writerが永続化する。中身は `editorial/seed-state.json` に既にある公開の種子文の抜粋であり、新しい情報は含まない。提案ファイルと評価結果はリポジトリに保存しない。保存先は下記のローカル台帳。

評価の実行はChatGPTの定期実行に委ねる。貼り付けるプロンプトは [loop-evaluation-prompt.md](./loop-evaluation-prompt.md)。出力された提案JSONは本人が `validate` で検証する。定期実行側の設定はリポジトリ外であり、この文書は設定済みであることを示さない。

## Loop feedback (local ledger)

`scripts/loop-feedback.mjs` は、受理した評価と本人の判断を、リポジトリの外の専用ディレクトリに保存する。評価と判断の履歴は個人の評価履歴であり、公開リポジトリ・Pages・CI・ログに置かない。Gitの作業ツリー内のディレクトリは、何も作成せずに拒否する。保存ファイルは `loop-feedback.json`（0600、平文）で、ディレクトリのアクセス制限は本人が管理する。CIは合成データだけを使う。

```sh
mkdir -m 700 "$HOME/.local/share/vivia-loops"
STORE="--store-dir $HOME/.local/share/vivia-loops"
node scripts/loop-feedback.mjs $STORE record editorial/seed-state.json <proposals.json>
node scripts/loop-feedback.mjs $STORE list editorial/seed-state.json
node scripts/loop-feedback.mjs $STORE decide editorial/seed-state.json publication/approved.json <評価ID> <accepted|held|known|rejected> [メモ]
node scripts/loop-feedback.mjs $STORE packet <Feedback ID> [packet.json]
node scripts/loop-feedback.mjs $STORE register <Feedback ID> <manuscript.json> publication/approved.json
```

| 段階 | 規則 |
|---|---|
| `record` | 提案を `validate` と同じ検証に通し、受理した評価だけを記録する。同じ評価の再記録は何も変えない |
| `list` | 各評価の最新の判断を示す。判断のない評価は `unevaluated` のままで、棄却として扱わない。`current=false` は評価後に閉路か構成記事が変わったことを示す |
| `decide` | 採用=`accepted`、保留=`held`、既知=`known`、棄却=`rejected`。判断は追記のみで、最新が有効。`accepted` は現行の評価にしか付けられず、その日（JST）の `YYYY-MM-DD-GNN` のうち、台帳と `approved.json` のどちらでも未使用の最小番号を採番する。採用を取り下げてもIDは再利用しない |
| `packet` | 採用中の評価について、記事を書くための入力（構成記事、各ステップの判定と引用、可能になる操作、Figの置き場所）を出力する。判断履歴は含めない |
| `register` | 本人が用意した原稿 `{mode,title,body,figure}` を `approved.json` の末尾に追加する。採用中のFeedback IDであること、未登録であること、Publication Managerの `compile` を通ること、FigのパスがそのIDのものであることを確かめる。既存エントリは変更しない |

`register` は作業ツリーの `publication/approved.json` を書き換えるだけで、Cosenseへは書き込まない。公開は、その変更をmainへ入れた後の既存のPublication Pipeline（照合・READY判定・ログイン済みブラウザでの投稿・保存確認）に従う。記事本文とFigは自動生成しない。

実行: `node --test tests/loop-feedback.test.mjs`。
