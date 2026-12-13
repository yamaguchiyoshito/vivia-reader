# PIE — Evidence Foundation / Private Store / Source Adapters / Interest Graph / Dividual Engine / Temporal Engine / Profile Review

[Implementation specification](../docs/observatory/implementation-spec.md)

[M8 formation implementation plan](../docs/observatory/pie-formation-plan.md)

## 実装範囲

M1: 共通契約、帰属・改訂ID・重複判定・取得状態の管理。
M2: ローカルの暗号化ストア（AES-256-GCM、単一writer、アトミック更新）。
M3: 全8ソースインスタンスに対応する取得・インポートAdapter。範囲は後述。
M4: 根拠付き関心・問い・探究方法の候補グラフと意味的仮説の検証・保存。
M5: 明示的文脈と反復する表現・探究方法の組合せから分人仮説を生成する基盤。
M6: 観測根拠の日付とソース網羅性に基づく時間プロファイル・履歴管理。
M7: 本人承認・訂正・保留・棄却の追記型履歴と、観測状態から独立したレビュー済みプロファイル。
M8.1: 形成イベントの厳格な契約、根拠検証、二重時間、追記型の暗号化台帳（APIのみ）。M8.2: 7次元の形成シグナル抽出、意味仮説のローカル入力契約、改訂単位の暗号化キャッシュ。M8.3: 形成シグナルの時点別再構成、目的分布変化、順・逆方向比較、暗号化履歴。M8.4: 時間方向の分人系譜候補、分岐・融合・転用・形成途上候補、暗号化履歴。M8.5: 形成史の個別主張・改訂単位の本人レビュー、訂正・棄却・再確認の暗号化履歴。M8.6: 時点単位の差分・バッチ再開、ソース選択、レビュー優先順位、合成ベンチマーク。M8.7: ローカル専用Formation Atlas、二重時間の探索、原文根拠、本人レビュー。
実データの運用開始はローカル環境での設定と初回実行が必要。

## CI / synthetic tests

```sh
node pie/core/privacy-guard.mjs
node --test tests/pie-evidence.test.mjs tests/pie-private-store.test.mjs tests/pie-source-adapters.test.mjs tests/pie-interest-graph.test.mjs tests/pie-dividual-engine.test.mjs tests/pie-temporal-engine.test.mjs tests/pie-profile-review.test.mjs tests/pie-formation.test.mjs tests/pie-formation-signals.test.mjs tests/pie-formation-reconstruction.test.mjs tests/pie-formation-genealogy.test.mjs tests/pie-formation-review.test.mjs tests/pie-formation-backfill.test.mjs tests/pie-formation-experience.test.mjs tests/pie-formation-links.test.mjs tests/pie-formation-link-review.test.mjs tests/pie-chatgpt-export-audit.test.mjs
```

CIでは合成データだけを使う。実データ、本人のアカウント対応表、推定プロファイル、
鍵、会話エクスポートを公開Gitリポジトリに保存しない。

## ローカル実行（macOS / Linux, Node.js 22, RSS解析用Python 3）

1. Git checkoutの外に、本人だけがアクセスできる専用ディレクトリを作る。
   例：`mkdir -m 700 "$HOME/.local/share/pie"`（親ディレクトリは事前に用意）。
2. 下記の合成例を参考に、そのディレクトリ内だけに `sources.json` を作る。
   実際の所有者・プロジェクト・ファイルパスはローカルで設定し、権限を0600にする。
3. 32バイトの暗号鍵を安全な乱数で一度だけ生成し、OSのキーチェーン等で管理する。
   64桁の16進数で実行プロセスに `PIE_STORE_KEY_HEX` として渡す。
   平文の鍵ファイルを暗号化データと同じ場所に置かず、履歴・ログ・Gitに含めない。
4. リポジトリルートで実行：

```sh
node pie/core/sync.mjs --store-dir "$HOME/.local/share/pie"
```

設定例（合成データ、実アカウントではない）：

```json
{
  "schema_version": 1,
  "sources": [
    {
      "source": {
        "source_id": "fixture-github",
        "provider": "github",
        "account_id": "fixture-account-a",
        "person_id": "fixture-person",
        "adapter_id": "github-public",
        "scope": "public",
        "enabled": true,
        "capabilities": {"delta": false, "deletion": false}
      },
      "options": {
        "owner": "example-owner",
        "readmeRepos": ["example-repo"],
        "maxPages": 10
      }
    },
    {
      "source": {
        "source_id": "fixture-cosense",
        "provider": "cosense",
        "account_id": "fixture-account-b",
        "person_id": "fixture-person",
        "adapter_id": "cosense-snapshot",
        "scope": "public",
        "enabled": true,
        "capabilities": {"delta": false, "deletion": false}
      },
      "options": {
        "project": "example-project",
        "snapshotPath": "/absolute/path/to/checkout/editorial/seed-state.json"
      }
    }
  ]
}
```

設定ファイルは秘密鍵を含まないが、アカウント対応表を含むため非公開とする。
この実装はそのファイルを暗号化しない。OSのアクセス制御を適用する。

## 永続化と失敗時の挙動

- 保存ファイルは `evidence.enc.json`。Evidenceと同期状態をまとめて暗号化し、
  同一ディレクトリ内の一時ファイルに書き、fsyncとrenameで置き換える。
- 平文Evidenceのファイルは作らない。プロセスのメモリ上では復号される。
- 同じEvidence IDは再登録しない。本文・帰属の変更は新しい改訂として保存。
- 失敗・部分取得では同期位置を進めない。既存Evidenceを消さない。
- 誤った鍵や認証タグの破損では復号せず停止する。鍵のバックアップは本人が管理する。
- `writer.lock` が残っている場合は停止する。実行中のプロセスがいないことを
  確認してから本人が復旧する。自動でロックを破棄しない。
- コマンドの出力はprovider、status、count、insertedだけ。本文やURLは出力しない。
  終了コードは0=全対象成功、2=部分取得または取得エラー、1=設定・保存等の失敗。
- 同じsource IDを別アカウント・別プロジェクトへ転用しない。
- この版はローカル単一writer用。複数端末の同期、バックアップ世代管理、
  鍵ローテーション、選択削除、過去のプロフィールへの反映は未実装。

## 取得範囲

GitHub: 認証情報を使用しない公開API。公開所有リポジトリ一覧をページングし、
明示指定のREADMEだけを取得する。README取得不能はcoverageに区別して記録する。
Commit / Issue / PR / Release / ソースコード履歴は今回含めない。
一覧はAPIの時点整合スナップショットではない。ページ数上限で打ち切った場合はpartial。
API制限・通信エラーでは失敗として記録し、削除とは解釈しない。

Cosense: 既存のseed-state.jsonから対象記事のタイトル・特徴語・タグ・リンク・
抜粋・行IDを取得。全本文やライブプロジェクト全件取得ではない。
Observatory-IDが抜粋に残っていればlineageとして記録するが、ページ全体をAI著作と
判定しない。どちらのAdapterも所有者を根拠に著者を本人と断定しない。

実行結果のcompleteは、設定した取得範囲内の処理完了であり、全履歴の取得完了ではない。

## 追加ソースの設定と取得範囲

sources.json の sources に下表の設定を追加する。既存の source オブジェクトの共通項目を維持し、
source_id と account_id は各接続を区別する。全Adapterとも現時点では
capabilities.delta=false、capabilities.deletion=false。差分はEvidence IDで判定する。

| provider | adapter_id | scope | options |
|---|---|---|---|
| qiita | qiita-public | public | {"handle":"example","maxPages":100} |
| sizu | sizu-rss | public | {"handle":"example-a"} |
| sizu | sizu-rss | public | {"handle":"example-b"} |
| speakerdeck | speakerdeck-rss | public | {"handle":"example"} |
| notion | notion-pages | restricted | {"pageIds":["11111111-1111-4111-8111-111111111111"],"maxBlocks":10000} |
| chatgpt | chatgpt-export | restricted | {"files":["conversations.json"]} |

Sizuの二つのアカウントは別source_id・account_id、同じperson_idを設定できる。
アカウントと分人は同一視しない。実際の対応関係はローカル設定だけに記載する。

- Qiita: [API v2](https://qiita.com/api/v2/docs) のユーザー記事一覧。公開記事の
  本文・タグ・作成更新日時を取得。ページングとTotal-Countを検証する。
- Sizu: [公式RSS](https://sizu.me/official/posts/700cnhandkwz) の /ユーザー名/rss。
  公開フィードに含まれる記事のタイトル、URL、日時、取得可能なテキストを保存。
- Speaker Deck: [公式RSS](https://help.speakerdeck.com/help/is-there-an-rss-feed-for-speaker-deck)
  の /ユーザー名.rss。同様にフィード掲載範囲だけを保存する。
  RSSからは全過去記事やスライド全文の取得を保証しない。
- Notion: [ページ取得](https://developers.notion.com/reference/retrieve-a-page)、
  [ブロック取得](https://developers.notion.com/reference/get-block-children)。
  許可されたページIDだけをGETで取得。APIバージョン2026-03-11。
  読み取り可能なIntegrationのトークンをローカル実行環境のPIE_NOTION_TOKENに渡す。
  トークンは設定ファイル、Git、会話、ログに保存しない。
  文章ブロックを再帰取得するが、子ページ・DB・リンク先・同期ブロック・添付本体は追わない。
  ページを追加するには明示的にpageIdsへ登録する。
- ChatGPT: [公式データエクスポート](https://help.openai.com/ja-jp/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts)
  の会話JSON（複数ファイル可）を専用非公開ディレクトリに置く。各ファイルの権限は0600。
  設定で対象ファイル名を明示する。現在は各会話のactive path上のテキスト型ユーザー発言を
  インポートし、assistant、system、tool、非表示、添付・非テキスト、非アクティブ分岐を除外する。
  エクスポートの内部形式は固定API契約ではないため、未対応形式は停止またはpartialとして扱う。
  ユーザー発言に含まれる引用文等の著者はunknownのまま保持する。
  エクスポートの全履歴取得を保証しない。原本の平文ファイルは暗号化ストアとは別に残る。
  FileVault等のディスク暗号化、アクセス制御、原本の保存・削除管理を本人が行う。

各Adapterは本番取得範囲をcoverageで明示する。実際のAPI応答・アカウント別RSS・
本人の会話エクスポート形式との互換性は初回ローカル同期時に確認する。
Notionの権限付与とエクスポートはこのリポジトリから実行しない。

## M4: Interest Graph

### Local build

まずsyncでEvidenceを取得する。専用非公開ディレクトリに graph-rules.json を作り、
ファイル権限を0600にする。以下は合成例であり、本人の関心プロファイルではない。

```json
{
  "schema_version": 1,
  "terms": [
    {
      "key": "systems",
      "node_type": "interest",
      "label": "自己組織化",
      "aliases": ["自己組織化", "self-organization"]
    },
    {
      "key": "comparison",
      "node_type": "practice",
      "label": "構造比較",
      "aliases": ["構造比較", "structural comparison"]
    }
  ]
}
```

同一ノード種別内で別の規則と同じaliasを使用しない。英字の短いaliasは単語境界を
考慮し、日本語はリテラル一致とする。規則に含まれない未知の概念の自動発見は未実装。

```sh
node pie/core/build-graph.mjs --store-dir "$HOME/.local/share/pie"
```

実行結果は件数とcoverageだけを標準出力する。ノード、原文の引用位置、関係、
仮説は同じ専用ディレクトリの interest-graph.enc.json にAES-256-GCMで保存する。
Evidenceの暗号化ファイルとは認証対象を分離する。既存の単一writer排他と
アトミック更新を再利用する。失敗時は前回のグラフを維持する。
Evidence同期後にはグラフを再構築する。現時点では自動再構築や履歴管理をしない。

### 観測と推定の区別

各ノードのobservationsに、evidence_id、segment_id、start/end、quoteを保持。
位置は元の抽出テキスト内のUTF-16コード単位。引用は原文と完全一致する。
タイトル・タグ・用語などのメタデータと、本文・抜粋を区別する。
問いは登録済みの関心語を含み、疑問形式がある箇所から候補化する。
自著か引用かが不明な文章は、本人の信念・確定した問いと断定しない。

同一外部項目の改訂、同一ChatGPT会話、同一GitHubリポジトリ、URLや
同一本文のクロスポストを保守的なsupport unitとしてまとめる。
履歴上の全改訂を観測として残すが、改訂数で独立性を増やさない。
同一性判定は完全な意味的重複検出ではない。翻訳・要約・改変転載には未対応。
既知のAI生成、assistant、Observatory由来、明示的なfeedback lineage、
他者著作・引用のEvidenceは独立した本人関心候補の生成から除外する。
来歴情報が欠落したAI生成物の完全な排除は保証しない。

生成されたassertionはすべてhypothesis。confidenceは候補の確認優先度を決める
決定論的ヒューリスティックであり、関心の強さ・確率・人格の測定値ではない。
作成日・公開日が不明な場合はnullを保持し、取得日時で補わない。
現在の関心や休眠状態を推定せず、観測された過去の候補の集合を構成する。

### 意味的仮説の受け入れ契約

任意の graph-proposals.json（0600）を同じ非公開ディレクトリに置ける。
これはローカル分析者や本人が、原文を確認したうえで作成した提案を受け入れる
インターフェースである。自動LLM呼出し、私的な文章の外部サービス送信は行わない。

トップレベルは schema_version=1、producer、nodes、relations。
nodesの各要素は key、node_type（interest / question / practice）、label、
anchors（evidence_id、segment_id、start、end、quote）。
relationsの各要素は subject_ref、predicate、object_ref、anchors、explanation。
transfers_to / reframesにはさらにcontext_before、context_after、mechanismが必要。
双方のノードに対応する原文根拠と、異なるsupport unitを要求する。
説明文、意味的同一性、文脈ラベル、転用の因果・方向は仮説のままである。
存在しない根拠、引用の改変、片側だけの根拠、同一文脈を拒否する。
同じkeyに別の意味のlabelを割り当てない。

確認用の開発インターフェースは PrivateStore.readGraph() と
graph-evidence.mjs の segments(evidence)。表示UI、訂正イベント、分人推定、
Temporal Profileは今後の実装対象。平文をGitやCIログへ出さない。

## M5: Context & Dividual Engine

分人を固定の人格分類、アカウント、トピッククラスタとして扱わない。
ここでの出力は関係・環境・活動等の明示的な文脈と、その文脈で繰り返される
表現・探究方法の組合せに対する**観測仮説**である。本人の内面や本質の診断ではない。
関心・問いは成立後の候補を説明する補助情報であり、それだけで分人を生成しない。

### 実行

M3 syncとM4 build-graphを先に実施する。非公開ディレクトリに
dividual-rules.json（0600）を配置する。以下は合成例。

```json
{
  "schema_version": 1,
  "contexts": [
    {"key":"making","label":"制作","dimension":"activity","aliases":["作品制作の場で"]},
    {"key":"discussion","label":"対話","dimension":"relationship","aliases":["読書会で"]}
  ],
  "expressions": [
    {"key":"analogy","label":"比喩の提示","aliases":["比喩として"]}
  ]
}
```

dimensionはactivity / relationship / environment / audience。
aliasは明示的な文脈・表現の手掛かりを記述し、アカウント名やセンシティブな属性を
分類規則に用いない。既存のpracticeノードも表現側の候補として使える。

```sh
node pie/core/build-dividuals.mjs --store-dir "$HOME/.local/share/pie"
```

### 推定条件

- ContextとExpressionまたはPracticeの原文位置が、同一Evidence内の同じ
  非メタデータ区画にあり、別々の範囲として出現し、距離が240 UTF-16コード単位以内。
- 引用行・コードフェンス内の記述を除外する（完全な引用判定ではない）。
- 既知のAI生成、他者著作、引用、Observatory来歴は対象外。
- 分人候補には本人の発言として取得されたテキスト、本人帰属の確認された著作等の
  direct supportを要求する。作者不明・収集資料は文脈候補の観測には使えても、
  分人の成立条件には使わない。ChatGPTのユーザー発言は投稿行為の証拠であり、
  貼り付けた文章の原著者や内容への同意を保証しない。
- 改訂、同一会話、同一リポジトリ、検出できた同文転載を同じsupport unitに集約。
- 3独立support unit以上、異なるunitから少なくとも2つの観測元日付が必要。
  日付不明の資料を取得日時で補わない。日付はUTCの日単位。
- 生成した全dividualはhypothesis。confidenceは固定的な確認優先度であり、
  心理学的測定値ではない。条件を満たさない組合せはreview_queueへ。

分人IDはPerson、Contextキー、Expression/Practiceキーから決定する。
証拠を追加してもキーが同じならIDを維持する。キーの変更・統合・分割の
履歴管理および本人の確定・棄却はM6/M7で実装する。
1件のEvidenceが複数の候補に属してよい。所属しないものも消さない。

### 関係候補

| kind | 意味 |
|---|---|
| overlap_candidate | 複数候補がsupport unitを共有する |
| cross_context_reuse_candidate | 異なる文脈で同じ表現・探究方法が現れる |
| merge_review | 同じ文脈で2単位以上、Jaccard重複率0.5以上の共有 |
| separation_review | 同じ文脈に独立した支持集合を持つ候補が共存する |

統合・分離の提案は自動適用しない。転用の方向・因果関係も断定しない。
重複は矛盾や分類失敗ではなく、そのまま保持できる。

### 意味的文脈の入力契約

任意のdividual-proposals.json（0600）で、明示的なルール以外の文脈・表現を
追加できる。トップレベルはschema_version=1、producer、contexts、expressions。
各要素はkey、label、anchors、explanationを持ち、contextsにはdimensionも必要。
anchorsはM4と同じ原文位置形式（evidence_id、segment_id、start、end、quote）。
引用一致、非メタデータ、非引用・コード領域を検証する。
追加の説明は仮説として保存し、自動LLMや外部サービスに個人データを送信しない。

### 保存・再現性

出力はdividual-graph.enc.json。AES-256-GCMで暗号化し、Interest Graphのハッシュと
Evidence corpus hashを記録する。古いInterest Graphからの生成を拒否する。
PrivateStore.readDividualGraph()は親グラフ変更後に古い結果の読み出しを拒否する。
再構築前に過去の候補を明示的に参照する開発用途ではallowStale=trueを指定できる。
原文位置、参照の実在性、多対多の所属、未所属集合を保存時に検証する。
CLIは件数のみを標準出力する。個人の内容や推定を公開Git/CIに格納しない。

## M6: Temporal Engine

```sh
node pie/core/build-temporal.mjs --store-dir "$HOME/.local/share/pie"
```

事前にsync、build-graph、build-dividualsを実行する。日付は資料の公開日または作成日。
取得日を活動日として扱わず、日付不明の根拠は別に集計する。
同一support unitに複数の日付がある場合は最初の原資料日を用いる。
直接の本人発言・本人帰属と判断できる根拠に限定して時間的反復を集計する。

- seed: 直近90日内に1独立単位のみ。
- exploring_candidate: 直近に根拠が存在するが、active_candidateの条件未満。
- active_candidate: 直近90日内に3独立単位以上、2日以上。
- unknown_coverage: 直近の根拠がなく、十分な取得範囲が確認できない。
- dormant_candidate: 直近90日間の関連情報の完全性が明示的に検証された場合のみ。

現行Adapterは完全な履歴窓を保証しないため、通常dormant_candidateには遷移しない。
90日以上の観測間隔の後に新しい根拠が現れた場合はrenewed_evidence_after_gapと記録し、
その間に休眠していたとは断定しない。引退、本人による確定、明示的な熟成状態は
M7の本人による訂正イベントと接続するまで自動生成しない。

現在の関心・問い・探究方法・分人仮説をスナップショット化し、前回との差分として
候補の追加、出力されなくなった候補、支持根拠・ラベル・状態の変化、
関係候補の追加・非出力を保存する。非出力は引退・消滅ではない。
観測日時が増加する履歴をハッシュチェーンで管理し、同一観測時点の再実行は
同一内容の場合だけ冪等とする。

保存先はtemporal-history.enc.json。既存のAES-256-GCM暗号化、排他、アトミック更新を
再利用する。親グラフ・分人グラフとEvidence corpusのハッシュを照合する。
過去の時間プロファイルは保存済みスナップショットから参照可能。
以前のグラフ生成規則・親グラフ全体を版ごとに復元する機能は未実装。
公開CIには合成テストとコードだけを使用する。

## M7: Profile Review

観測と本人の判断を分離する。既存のInterest Graph、Dividual Graph、
Temporal Profileを承認結果で上書きしない。本人の承認は仮説モデルの
採用であり、人格の固定や心理状態の認定ではない。

### レビューの準備と適用

sync、build-graph、build-dividuals、build-temporalを実行した後：

```sh
node pie/core/review-local.mjs --store-dir "$HOME/.local/share/pie" --prepare
```

最新の時間スナップショットからreview batchを作成し、元スナップショットの
ID、候補の一意ID、ラベル、根拠、観測状態を固定する。
結果の件数と、非公開ディレクトリ内のreview-viewファイル名を表示する。
そのファイルを本人がローカルで読んで判断する。

同じ専用ディレクトリのreview-decisions.json（0600）に以下の形式で
本人の判断を明示する。IDは合成例ではなく、prepareの出力から正確に転記する。

```json
{
  "schema_version": 1,
  "batch_id": "<review batch ID>",
  "submission_id": "<unique local submission ID>",
  "reviewed_on": "2026-01-01",
  "actor": "self",
  "decisions": [
    {
      "review_id": "<review target ID>",
      "dividual_id": "<exact dividual ID>",
      "decision": "accept",
      "display_label": "本人が採用した表示名"
    }
  ]
}
```

decisionはaccept / revise / hold / reject。reviseにはnoteまたはdisplay_labelを
必要とする。未評価は送信しなくてよい。actorはローカル操作者による明示的な
宣言であり、独立した本人認証や電子署名ではない。

```sh
node pie/core/review-local.mjs --store-dir "$HOME/.local/share/pie" --apply
```

同じsubmission ID・同じ内容の再実行は冪等。同じIDで内容を変更する操作は拒否する。
新たな訂正は別のsubmission IDで登録する。全イベントはハッシュチェーンとして
review-ledger.enc.jsonにAES-256-GCMで保存する。既存の履歴の削除・改変を拒否する。
カレンダー日単位のreviewed_onと、元の観測日時は別フィールドに保持する。

### 承認状態の引継ぎ

- 同じPerson、分人ID、観測ラベル：承認を引き継ぐ。根拠の変化は別フラグ。
- 同じIDで観測ラベルが変わる：needs_revalidation。直前の判断を保持する。
- 次回のグラフで非出力：観測なしとして扱い、最後の本人判断を保持する。
- 別ID、別Person：自動承認しない。
- hold / reject / revise：本人の判断を変更するが、観測履歴を削除しない。

新しい時間プロファイルをbuild-temporalで生成した後にprepareすると
最新のレビュー済み表示を得られる。projectReviewのthrough引数で
baselineまたは過去のレビューイベントを指定して状態を再現できる。
実際の分人の統合・分割・引退イベントは別仕様とし、現行のreviewでは
候補の削除・自動的な同一視・自動引退を行わない。

### 実データ実証のレビュー移行

会話内の実証結果のような要約JSONは、完全な認証済み時間スナップショットとは
別の入力型pilot_summaryとして扱う。元の未評価source_reportと、本人が明示した
submissionを持つpilot-reviewed-package.jsonを専用ディレクトリに置き、
権限を0600にして次を実行する。

```sh
node pie/core/review-local.mjs --store-dir "$HOME/.local/share/pie" --import-pilot
```

事前計算済みの承認ステータスを信用せず、元の候補ID・根拠対応・明示的な
判断を検証して再計算する。pilotには正規のPerson IDと完全な元グラフがないため、
別の実運用コーパスへの承認移植は自動化しない。対応関係を照合したうえで
新しい実運用のレビューを行う。元の実証内での承認履歴は保持する。

review-viewおよびインポートファイルはローカルの平文JSON。暗号化ストア本体とは
異なるため、非公開ディレクトリのアクセス制御とOSディスク暗号化を利用し、
Gitや共有フォルダに置かない。公開CIは合成データでのみ動作する。

## 次の開発

本人の全ソースの初回同期、意味解析の独立した自動実行、実運用コーパスとの
対応づけ、分人の統合・分割・引退に関する本人承認、Observatoryとの統合。
現行M7は明示的な判断の履歴管理とレビュー済み表示であり、自動人格判定はしない。
プライバシーguardは限定的なパス・認証情報パターン検査であり、包括的なDLPではない。


## M8.2 Formation Signals

After sync, create formation-rules.json (0600) in the private store directory. Synthetic example:

```json
{"schema_version":1,"rules":[{"axis":"objective","key":"garden","label":"Synthetic garden","aliases":["create a garden"]}]}
```

Axes: object / question / objective / method / value / context / commitment. Rules match literal phrases, not confirmed intentions. An optional formation-proposals.json (0600) contains schema_version=1, producer={name,model_version,prompt_version}, signals=[{axis,key,label,anchor,explanation}]. Anchor is {evidence_id,segment_id,start,end,quote} with UTF-16 offsets; it must match eligible direct Evidence. A semantic proposal is never a confirmed event. No automatic external model calls.

```sh
node pie/core/build-formation-signals.mjs --store-dir "$HOME/.local/share/pie"
```

The command uses committed Evidence, validates the source registry/fingerprints and writes formation-signals.enc.json under the existing lock and separate AES-GCM AAD. It outputs counts only. Lexical cache keys include evidence identity, revision, body hash, rules and extractor version; semantic analysis keys additionally include proposals and producer versions. Semantic proposals are validated each run, not called by the engine. Independent support units are recomputed globally, not cached. Unknown/curated/other-authored/AI-generated data and explicit quote/code spans cannot supply direct formation signals; pasted text cannot be reliably distinguished in all cases. Source creation/publication/modification dates and ingestion time are kept separately; newest source metadata is a conservative version bound, not a formation date. Evidence ingested after as_of is excluded from the knowledge-time snapshot. Unavailable or undated records do not establish mental absence. This is a candidate signal index, not formation history, objective trajectories or a confirmed profile. No actual personal dataset has been benchmarked by this implementation.


## M8.3 Formation Reconstruction

After building formation signals, run:

```sh
node pie/core/build-formation.mjs --store-dir "$HOME/.local/share/pie"
# Optional: compare with the current local M5 dividual graph.
node pie/core/build-formation.mjs --store-dir "$HOME/.local/share/pie" --with-dividuals
```

Optional private formation-reconstruction.json (0600): {"cutoffs":["2020-12-31T23:59:59.999Z"],"policy":{"minUnits":5,"minSpanDays":90,"minObjectiveUnits":2,"minCommitmentUnits":2,"windowDays":[30,90,365],"minWindowUnits":2,"minDivergence":0.25}}. Cutoffs are UTC ISO times no later than the input signal snapshot; default is an adaptive monthly grid up to 120 points including current source time.

Every prefix has a retrospective view (evidence available at signal snapshot knowledge time) and known_at_cutoff view (also excludes Evidence observed after the cutoff). Both use today's frozen lexical rules, exclude undated or future-version evidence and all semantic proposals, and recompute support-unit deduplication within the prefix. Neither is a claim about actual historical mental state or the extractor that existed at that time. Each object trajectory is a hypothesis, not a dividual. A formation candidate additionally needs recurring near context+method, repeated objective, independent commitment signals and span gates. Objective distributions use distinct units in adjacent windows, excluding units crossing both windows; JSD is a change candidate, not a replacement or causal claim. Sparse windows do not emit a shift. Coverage is recorded, never used to infer absence.

Optional backward search uses current M5 candidate evidence to find matching lexical/semantic keys, preserving object-only matches as weak candidates and comparing with forward results. It never modifies forward prefixes. Pilot feedback IDs are not automatically reconciled with M5 IDs. Event proposals carry exact evidence anchors and conservative inferred date bounds; they are not automatically appended to M8.1 or confirmed. The encrypted formation-reconstruction.enc.json keeps hash-chained snapshots including the signal catalog, two-clock prefixes, backward candidates and competing hypotheses. Identical profiles are a no-op; changed snapshots require increasing recorded_at. Read of the current history rejects stale parent hashes. Prior snapshots remain inspectable with allowStale. No external calls or real-data processing by CI. The current implementation is a deterministic baseline with full prefix recomputation; measured large-corpus incremental processing and semantics beyond explicit keys are deferred.


## M8.4 Formation Genealogy

After a successful formation reconstruction, run:

```sh
node pie/core/build-formation-genealogy.mjs --store-dir "$HOME/.local/share/pie"
```

The local-only engine produces both retrospective and known_at_cutoff views from the corresponding M8.3 prefixes, including the latest source cutoff. Interest seeds are not dividuals. Contextual practice below the formation gate is a proto_dividual_candidate. Each person-scoped interest/practice trajectory has a stable identity ref; stage or objective-key changes create dated nodes without changing that ref. If an identity is not emitted in a later prefix, that does not establish extinction. Different canonical keys always retain distinct identities; cross-key continuity is a reviewable link, not an automatic ID merge.

A lineage edge requires an earlier and a later node, exact independently sourced signal anchors at each endpoint, shared context/method or objective/method/context as defined by the edge type, and later version evidence after the earlier node cutoff. Support units are recomputed in the target prefix. Same-time or same-unit evidence cannot establish directed lineage. Interest antecedent links require the same object but do not assert ancestry or causality. Branch/merge groups combine at least two distinct peer identities and two independent endpoint units. All qualifying distinct prior identities and relation types remain candidates; one latest provable version and one proof pair per type are retained. Unknown ancestry stays unknown. Evidence membership is many-to-many. Explicit keys and proximity are weak hypotheses, not psychological or causal conclusions.

The engine writes formation-genealogy.enc.json with separate AES-GCM AAD and hash-chained snapshots. Current reads reject stale reconstruction parents; previous snapshots remain available explicitly. CLI outputs counts only. M8.5 will add human review of identity and lineage claims; this release neither confirms nor merges them. Capacity limits fail closed rather than silently discarding edges. Real corpus performance and accuracy are not yet measured.


## M8.5 Formation Review

After building the current M8.3 reconstruction and M8.4 genealogy:

```sh
node pie/core/formation-review-local.mjs --store-dir "$HOME/.local/share/pie" --prepare
```

The command registers a batch bound to both local parent snapshots. It emits only counts and a local filename. The explicitly requested view file (formation-review-view-<hash>.json, mode 0600) contains private claims, review projections, and referenced signal anchors/snippets. Keep it outside Git; it is readable plaintext and must be protected/deleted according to local data policy. No full original documents are exported by this command. Review the exact claim_id and revision_id in that view.

Create formation-review-decisions.json (0600) with explicit self feedback. Synthetic shape (replace IDs and timestamps with those from the actual batch and review):

```json
{
  "schema_version": 1,
  "batch_id": "frb_<actual digest>",
  "submission_id": "unique-local-submission-id",
  "reviewed_at": "2026-01-02T00:00:00.000Z",
  "actor": "self",
  "decisions": [
    {
      "claim_id": "frc_<actual digest>",
      "revision_id": "frr_<actual digest>",
      "decision": "revise",
      "note": null,
      "correction": {
        "statement": "My recollection differs from the observed source date.",
        "valid_time": {"from": "2018-01-01", "to": "2018-12-31", "precision": "range"}
      }
    }
  ]
}
```

```sh
node pie/core/formation-review-local.mjs --store-dir "$HOME/.local/share/pie" --apply
```

Decision is accept / revise / hold / reject. For non-revise decisions set correction to null; revise requires a self-reported alternative statement, with optional interval (valid_time=null if no interval). All fields are explicit; no inference may submit feedback. The local operator is responsible for authenticating that input is actually the person's decision; actor is a local declaration, not independent identity authentication. An acceptance applies only to the exact claim revision, not to future evidence or other claims. Rejections and holds of an unchanged revision stay out of the default queue. A changed assertion or support set creates a new revision and requires revalidation unless that exact revision has already been reviewed. A late review of an old revision cannot replace an exact current-revision decision. Missing claims retain past decisions but are not treated as extinct. Prior interpretations can be projected by event ID; corrected recollections remain self-reports, not rewritten Evidence or automatically proven facts.

The encrypted formation-review.enc.json ledger is separate from M7 profile review and the M8.1 formation event ledger. The identity-continuity decision is separate from lineage-relation decisions; no ID is merged and no genealogy edge is rewritten automatically. Reviewable claims are derived from the retrospective reconstruction and genealogy, with references to exact signals; known-at-cutoff views are not separately reviewed in this milestone. Review records and local view files are never exported to public CI or Pages. Historical batch application remains possible after new Evidence makes the current parents stale. No real personal reviews have been executed by this implementation.


## M8.6 Historical Backfill

Acquisition can run independently by configured provider:

```sh
node pie/core/sync.mjs --store-dir "$HOME/.local/share/pie" --exclude-provider notion
node pie/core/sync.mjs --store-dir "$HOME/.local/share/pie" --provider notion
```

Only selected enabled sources are synced; unselected coverage/cursors remain unchanged. This is provider-level isolation, not a new adapter delta or Notion page cursor. Existing adapters still have their documented scope and limits. For large Notion selections configure manageable explicit page batches; do not claim full history from a partial result.

Build formation signals once for the committed input revision. Then repeatedly execute the following local command until its output stage is complete. Do not regenerate signals between batches unless committed Evidence/configuration changes.

```sh
node pie/core/build-formation-signals.mjs --store-dir "$HOME/.local/share/pie"
node pie/core/build-formation-backfill.mjs --store-dir "$HOME/.local/share/pie"
```

Optional formation-backfill.json (0600): {"batchSize":8,"withDividuals":false,"reviewLimit":20}. Existing formation-reconstruction.json provides cutoff/policy settings. Each invocation computes at most batchSize missing prefix tasks (1–241); completed tasks are stored in formation-checkpoint.enc.json under AES-GCM and the existing writer lock. A task is one source cutoff and clock mode. The dependency digest includes the whole ordered visible Evidence revision set (including records without signals), content and grouping-relevant metadata, lexical signal IDs, person, rules, source registry, policy and algorithm version. Cache keys are independent of a later retrospective knowledge timestamp only when visible input is unchanged. Late additions, revisions, duplicate bridges, scope or policy changes replan affected tasks; equal keys are reused. Changing the automatic cutoff grid can remove/add tasks. Pending work never publishes a partial reconstruction. A finished checkpoint produces the same profile as full reconstruction, then idempotently builds genealogy and prepares the review batch. A crash between stages can be retried. Historical snapshots remain intact. CLI logs only counts; no new plaintext view.

Review preparation retains all claims; the bounded priority queue selects changed previously reviewed claims before unreviewed ones, then kind-based impact and capped support count. It never auto-submits or hides claims from the full review projection. Use the explicit M8.5 view to inspect priorities (default 20; API reviewLimit configurable). The batch CLI's reviewLimit controls its summary, not persisted decisions.

Synthetic benchmark: node tools/pie/benchmark-formation.mjs --records 1000 (larger opt-in up to 30000). It measures full/initial checkpoint/incremental/finalization paths and asserts deep equality to full reconstruction. There is no fixed speed assertion. Prefix batches bound the number of expensive prefix evaluations, not elapsed time, memory, signal extraction or genealogy cost. Each invocation still validates the corpus, computes task fingerprints and rewrites an encrypted checkpoint; finalization and genealogy/review are currently whole-stage operations. Real-data source coverage, runtime and memory have not been measured by this change.


## M8.7 Formation Atlas — local experience

Complete M8.6 in your own encrypted local store, then launch with the same key and store directory:

```sh
node pie/core/formation-experience-server.mjs --store-dir "$HOME/.local/share/pie"
```

Open the one-time process-local URL printed in the terminal. It contains a random bearer token in the fragment; do not share, log, or capture it. The fragment is removed from the address bar after startup; reopening/reloading requires the original URL. Stop the server with Ctrl-C. This is a local application, not a publicly hosted website. It binds exclusively to 127.0.0.1 with a random available port and exact Host/Origin checks; authenticated JSON operations require the per-process bearer. It serves only explicit static assets, no CORS or external assets, no arbitrary file endpoint, no browser persistence and no generated plaintext view. Private records are in memory during use; the local device/browser and filesystem remain the trust boundary. A user on the device with access to the bearer may access the view; it is not multi-user identity authentication. Do not expose it through tunnels or proxies.

Choose an interpretation snapshot (recording time), a source cutoff and a clock mode. The interface displays a searchable/paginated interest list, formation milestones, objectives and distribution changes, contextual practice/formation candidates, directional lineage cards, and exact evidence anchors on demand. All are hypotheses. Unknown and incomplete coverage remains visible. Historical lineage only shows edges whose endpoints occur by the cutoff; branch/merge aggregates are shown at the final source cutoff only. Lists with preview caps disclose counts. The latest complete matching parent pair is shown; stale or historic snapshots are read-only for new reviews. The priority review view allows explicit accept/revise/hold/reject on exact current claim revisions with an acknowledgement checkbox; correction and dates are optional except a revise statement is required. The engine records the existing encrypted self-report overlay; no source data, IDs or AI claims are rewritten. The UI can prepare the current review batch explicitly. Historical review views show latest recorded decisions associated with the selected batch, not a replay of historical review event time. Existing CLI remains available for historical projection.

Design: local exploratory/observational adoption of the Reader's VDS 0.2.0 interface tokens (fbf37d8eac2874da4be4bc2165b1e512725a2dbc), paper/sage palette, system fonts, 8px controls, 16px panels, 44px interaction targets; no shared runtime network dependencies. Browser smoke uses synthetic fixtures at 390/768/1440. Public staging allowlist remains unchanged. Real personal dataset UI, scale, and perceptual quality require local validation.


## M9.5-A Semantic Temporal Linking

After the current formation signal build, configure explicit semantic bridges in private formation-link-rules.json (0600). Synthetic example:

```json
{"schema_version":1,"scopes":[{"key":"garden","label":"Synthetic garden","bridges":[{"key":"purpose","kind":"purpose","from_key":"object:garden","to_key":"objective:create","max_gap_days":365,"rationale":"Locally proposed relation between topic and goal"}]}]}
```

Endpoints refer to existing axis:key signal keys. A bridge is an explicit semantic hypothesis, not a learned or verified equivalence. Supported relation kinds: purpose (object/question/value/context and objective), approach (object/question/context/objective and method), execution (method/objective/context and commitment), objective_evolution, method_continuity, context_transfer (last three require different keys on the same respective axis). The from/to direction refers to observed source-version order, not causal direction. Different source records and strictly different UTC source-version days are required; same-day cues remain unordered. Gap limits are per bridge. A bounded date-index search keeps all qualifying pairs within its limits and fails explicitly if too broad. Support units are recalculated using the whole visible prefix, including records without signals. A same or unresolved support unit may be retained as association but is not independent corroboration. Scope components are connected evidence hypotheses, not proof of execution, objective replacement, or formation.

Optional private formation-link-proposals.json (0600): schema_version=1, producer={name,model_version,prompt_version}, proposed_at=UTC ISO, links=[{scope_key,kind,from_signal_ref,to_signal_ref,explanation}]. This accepts exact existing lexical or semantic signal IDs only, with compatible roles, dated independent-record endpoints available by proposal time. It never executes a model. Proposals appear only in the current retrospective view, not historical or known-at-cutoff replay. Both clock views use frozen current curated lexical rules, and historical visibility excludes future document versions. Unknown dates remain excluded from direction inference.

```sh
node pie/core/build-formation-links.mjs --store-dir "$HOME/.local/share/pie"
# Explicitly request a private readable review draft with exact anchors:
node pie/core/build-formation-links.mjs --store-dir "$HOME/.local/share/pie" --inspect
```

The first command stores formation-links.enc.json, a separate AES-GCM authenticated hash-chained history bound to the signal snapshot. It logs counts only. The optional inspect operation creates a content-addressed 0600 plaintext file in the private directory, not Git or Pages; protect/delete it according to local policy. API supports historical cutoffs. New input/config creates a new snapshot and identical replay is a no-op. Link and revision IDs separate endpoint identity from changed interpretation or grouping. Existing M8 formation gates, genealogy, review decisions and M7 profile remain unchanged; this release does not automatically apply links to formation candidates. Integration into the formation review overlay and Atlas, calibration on verified original conversation IDs, and learned semantic retrieval remain follow-ups. No private data or rules in public code/CI.


## M9.5-B Semantic Formation Review

After building temporal links, launch Formation Atlas with the existing local server command. Select 意味的接続 (Semantic links). Choose a saved link interpretation, clock, scope and review state. The link view is independent of the M8 time controls and uses its own saved source cutoff. Both exact original signal anchors, relation rationale, date gap and support independence are shown. The default queue includes unreviewed and changed revisions, 20 per page; accepted/rejected/held/revised decisions remain separately inspectable.

Only the latest fresh full-cutoff retrospective view accepts explicit self judgments. Select accept/revise/hold/reject and acknowledge the self declaration. Revise requires a textual alternative; it does not edit the original relation. The server binds the exact snapshot, link and revision IDs; past or stale snapshots are read-only. Decisions are encrypted in formation-link-review.enc.json, separately hash-chained and validated against retained link history. Exact replay is a no-op, conflicting IDs and altered revisions fail. Unchanged decisions survive new link builds; changed revisions require review; disappeared links retain prior feedback. Historical saved link views freeze review knowledge at the snapshot recording time; known_at_cutoff additionally excludes feedback after the selected knowledge cutoff. Self is a local declaration, not external authentication.

Accepted links alone form scope-local connected components. Shared/unresolved units remain shared; no count of independent recurrence or new formation gate is inferred. For the current retrospective M8 track only, the Atlas adds a supplemental accepted-link view if both analyses have exactly the same fresh signal parent and cutoff and the component has an exact shared signal anchor. Other snapshots or unmatched components are not silently linked. M7/M8 histories, formation gate, profile IDs, and genealogy remain unchanged. The semantic link view is still available independently. No automatic acceptance or private export, external model calls, or public site changes. The B06 real-data review is a separate explicit user activity; synthetic tests do not imply any personal link has been accepted.


## M10 B07 — ChatGPT export audit

The audit is separate from sync and never imports or changes Evidence. Place the explicitly selected reviewed pilot package and official export conversation JSON files (not an entire ZIP) in an existing mode-0700 directory outside Git, with mode-0600 file permissions.

```sh
node pie/core/audit-chatgpt-export.mjs --store-dir "$HOME/.local/share/pie" \
  --pilot reviewed-pilot.json --export conversations.json
```

Multiple explicitly named export JSON files can follow --export. The supported format is the existing adapter's conversation array with native IDs, mapping and current_node. Each file is bounded to 128 MiB by default; split larger exports locally. Other formats are not assumed compatible. All selected conversation metadata (including missing active paths) and active-path user text counts are inventoried. Legacy pilot excerpts are matched by exact original substring and recorded timestamp second or JST calendar day, never by title alone; retain missing and ambiguous status. Unique matches identify a native conversation/message and UTF-16 anchor, not original authorship or proven independent recurrence. Exact and cross-source duplicate/lineage checks are a separate step before using recovered support units. No synthetic provider IDs.

Deterministic monthly-stratified conversation split: up to 300 calibration/discovery conversations combined and 50 separate holdout conversations; all candidate pilot-match conversations excluded from holdout and discovery. If ambiguity exceeds the retained match cap, holdout is blocked; cross-conversation duplicates must still be checked before scoring. Selected files cannot establish full account coverage. No LLM calls, automatic profile confirmation, or writes to the original sources/store. The report is explicitly generated as a sensitive content-addressed mode-0600 plaintext JSON with native IDs and metadata, no message bodies; the terminal prints aggregate counts only. Keep it private and delete according to local policy. Full real-data execution requires the user's actual export, not synthetic fixtures.
