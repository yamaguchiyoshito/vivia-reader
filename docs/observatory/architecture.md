# vivia Observatory — 全体設計

> 外部世界の変化と、自分の知識構造の変化を観測し、その共鳴から新しい認識を発見するための個人用知識観測システム。

- Status: **運用中・段階的自動化**
- Design version: 1.0
- Document date: 2026-12-13
- Repository: [yamaguchiyoshito/vivia-reader](https://github.com/yamaguchiyoshito/vivia-reader)
- Scope: Interest Radar / Knowledge Gardener / Knowledge Resonance / Knowledge Feedback / Publication Pipeline

## 1. 目的と設計思想

vivia Observatoryは、情報を大量に集めたり、Scrapboxを機械的に整理したりするためのシステムではない。外部世界の変化と、本人が蓄積してきた知識・関心の変化を継続的に観測し、両者の接続によって新しい問い・仮説・表現を生み出す。

設計上の中心命題は次のとおり。

**知識の接続価値は、接続によって獲得される新しい知的操作によって決まる。**

リンク数、記事数、収集件数は目的指標にしない。接続によって説明できること、生成できること、別領域へ移植できること、問い直せることが増えたかを評価する。

### 1.1 設計原則

1. **外部世界と内部知識を別々に観測する。** 外部情報の収集とScrapboxの構造分析は独立した責務とする。
2. **観測と解釈を分離する。** 決定論的な取得・差分・グラフ分析と、LLMによる意味解釈を混同しない。
3. **未完成・孤立・矛盾を欠陥扱いしない。** viviaの知識構造は、未確定の概念や複数の解釈を保持できる。
4. **採用だけを公開操作の承認とする。** 保留・既知・棄却・未評価は投稿キューに入れない。
5. **重複・不確実な状態では停止する。** 投稿結果を確認できない場合に再投稿しない。
6. **本人の認知負荷を増やさない。** 報告件数を制限し、異常時以外の通知を抑制する。
7. **個人情報と公開知識を分離する。** 公開リポジトリには公開を意図した記事原稿・図・公開由来の構造データだけを置く。

## 2. 全体アーキテクチャ

![Fig.01 全体アーキテクチャ](./figures/01-system-architecture.svg)

### 2.1 サブシステム

| サブシステム | 入力 | 主な処理 | 出力 |
|---|---|---|---|
| Interest Radar | 外部Web・RSS・公開API・最近の関心 | 新着・変化・矛盾・機会の検出 | 外部変化レポート |
| Knowledge Gardener | Cosense公開ページ・Reader収集データ | ページ差分・リンク構造・候補抽出 | 構造指標・保守候補 |
| Knowledge Resonance | 外部変化＋vivia記事 | 既存知識の補強・反証・拡張・転用・再文脈化 | 共鳴候補 |
| Knowledge Feedback | 本人の評価 | 採用・保留・既知・棄却の記録 | 承認済み投稿候補・評価シグナル |
| Article Compiler | 採用済み候補 | 本文・内部リンク・Fig・出典の編集 | 投稿マニフェスト |
| Publication Manager | 承認済みマニフェスト・Cosenseの状態 | 重複判定・状態照合・台帳管理 | Publication Ledger |
| Chrome Publisher | 公開マニフェスト・ログイン済みCosenseタブ | キュー取得・投稿URLを開く・保存再確認 | vivia記事 |

### 2.2 実行基盤の役割分担

- **ChatGPT定期実行**：Web調査、文脈解釈、意味的評価、レポート作成。
- **GitHub Actions**：再現可能な取得・分析・テスト・公開データの永続化。
- **Chrome拡張機能（Manifest V3）**：ローカルブラウザでの投稿キュー確認、Cosenseページの読取照合、投稿用タブの起動。
- **Cosense / Scrapbox（vivia）**：知識の正本。記事と内部リンク、画像を保持する。
- **vivia Reader**：知識構造や記事を探索・可視化する閲覧層。Observatoryの投稿処理とは責務を分ける。

## 3. Interest Radar — 外部世界の変化監視

### 3.1 目的

個人的な関心対象を取り巻く外部世界の変化を継続的に観測する。検索依頼への回答ではなく、本人が検索していないときにも重要な変化を見つける。

初期の監視領域：

- 音楽：ふくろうず、益子樹、音楽制作・録音技法
- 文学・映画：作家、作品、監督、批評、再上映・再刊
- 科学：自己組織化、自律体、情報理論、創発、複雑系
- 思想：意味、複雑性、認識、時間
- 表現：クリエイティブコーディング、生成芸術
- 言語：家族語、言葉遊び、ユーモア
- 知識UI：知識グラフ、空間的UI、情報可視化
- 地域文化：名古屋周辺の美術展・文化イベント

### 3.2 変化分類

| Type | 意味 |
|---|---|
| NEW | 新しい作品・研究・出来事 |
| UPDATE | 既知対象に関する重要な更新 |
| CONTRADICTION | 既存理解を覆す情報 |
| CONNECTION | 異なる関心領域の接続 |
| TREND | 注目・研究・表現の潮流変化 |
| OPPORTUNITY | 展示・上映・イベント等の機会 |
| REDISCOVERY | 休眠していた関心対象の再発見 |

一次情報を優先し、公開日と実際の事象発生日を区別する。既報の重複を避け、重要な変化がない日は無理に通知しない。報告は原則最大5件とし、周辺領域からの意外な発見を含める場合も件数上限内に収める。

### 3.3 関心プロファイルのライフサイクル

関心を固定キーワードとして扱わず、萌芽・探索・集中・減衰・休眠・再燃の状態を持つ対象として扱う。最近言及がないことだけを理由に削除しない。関心の状態更新は観測シグナルに基づく仮説であり、本人の明示的な訂正を優先する。

## 4. Knowledge Gardener — Scrapboxの知識保守

### 4.1 目的

Scrapboxを百科事典のように整然と完成させることではなく、知識構造が変化・接続・分化できる状態を維持する。

### 4.2 取得・分析

既存のvivia Reader収集データ `editorial/seed-state.json` を再利用する。新しい取得基盤を二重に作らず、収集処理と分析処理を分離する。

主な分析対象：

- 記事ID、タイトル、更新日時、本文ハッシュ
- 特徴語・タグ
- 記事間リンク
- 連結成分、孤立記事、未解決参照
- 前回スナップショットとの差分

主な保守操作：

| 操作 | 意味 |
|---|---|
| 接続 | 意味・構造上の関係がある未接続記事を発見 |
| 媒介 | 複数記事をつなぐ中間概念を提案 |
| 分化 | 一つの概念に混在する意味を分ける |
| 収束 | 異なる概念に共通する構造を見つける |
| 再活性化 | 休眠記事を現在の関心と接続 |
| 探索 | 知識構造の未探索領域を見つける |
| 修復 | 表記揺れ・参照切れの可能性を検出 |

孤立記事は必ずしもリンク切れや欠陥ではない。未解決参照も、収録対象範囲内でページを特定できなかったことを示すだけであり、Scrapbox全体でページが存在しないことを断定しない。

### 4.3 候補抽出と意味評価

![Fig.02 知識保守候補の抽出と評価](./figures/02-knowledge-gardener.svg)

GitHub Actionsは、特徴語・タグに対するIDF重み付きコサイン類似度、グラフ距離区分、更新日時を用いて候補を抽出する。これは意味的同一性を証明するものではない。

ChatGPTは候補の本文・文脈を確認し、次を評価する。

- 接続により新しい操作が得られるか
- 説明力が増すか
- 構成原理を別領域へ移植できるか
- 本人にとって新しい認識か
- 具体的な応用可能性があるか

機械的スコアは候補の優先順位付けに限定し、意味的な正しさの代替にしない。

### 4.4 ループ観測と意味評価（実装済み・評価の実行と保存は手動）

知識構造の中で、前提をたどると出発点へ戻る箇所を観測する。リンク（参照）と、タイトルの包含（特化）という2種類の「依存」を重ねたグラフで有向閉路を列挙し、リンクだけで閉じる循環参照（reference）と、別の層を経由しないと閉じない閉路（tangled）を区別する。

| 項目 | 現状 |
|---|---|
| 実装 | `scripts/knowledge-loops.mjs`、`tests/knowledge-loops.test.mjs` |
| 入力 | `editorial/seed-state.json`（公開由来データのみ） |
| 出力 | `gardener/loops.json`（もつれ単位 `knots`、閉路 `loops`、構造指標） |
| 定期実行・永続化 | Knowledge Gardenerのワークフローで本体の直後に実行し、`gardener/loops.json` を同じwriterで永続化する。Gardenerの既存出力とreceiptには影響しない |
| 意味評価 | `scripts/loop-evaluation.mjs`、`tests/loop-evaluation.test.mjs`。モデルは実行しない。評価者向けの根拠パケットを生成し、提案を種子文のアンカーと本文ハッシュで検証する。階層シフトの周回和と反転の偶奇はコードが計算する |
| 根拠パケット | `gardener/loop-brief.json`。ループ観測の直後に生成し、同じwriterで永続化する。公開済みの種子文の抜粋のみ |
| 評価の実行 | ChatGPT定期実行用のプロンプトを `gardener/loop-evaluation-prompt.md` に置く。定期実行側の設定と、提案JSONの検証は本人の手動操作 |
| 評価の保存とFeedback | `scripts/loop-feedback.mjs`、`tests/loop-feedback.test.mjs`。受理した評価と本人の判断（採用・保留・既知・棄却）を、リポジトリ外のローカル台帳に追記する。採用時にFeedback IDを採番し、本人の原稿だけを既存の検証を通して `publication/approved.json` へ登録する。記事本文とFigは自動生成しない |

閉路は欠陥ではなく、4.1の方針どおり修復対象にしない。機械的な検出は構造上の代理であり、階層を越える自己言及であるかどうかは本文と文脈の解釈で判断する。受理した意味評価も仮説であり、本人の評価や公開の承認に変換しない。出力形式と層の定義は [gardener/README.md](../../gardener/README.md) を正とする。

## 5. Knowledge Resonance — 外部世界と内部知識の共鳴

![Fig.03 Knowledge Resonance](./figures/03-knowledge-resonance.svg)

外部情報と既存記事を照合し、外部の変化が過去の知識の意味をどう変えるかを調べる。

| 共鳴タイプ | 説明 |
|---|---|
| Reinforcement | 既存の仮説を補強 |
| Contradiction | 前提・仮説を反証 |
| Extension | 適用範囲を拡張 |
| Transfer | 別領域へ構成原理を移植 |
| Recontextualization | 事実は同じでも解釈を変える |

Interest Radarは「外部から内部へ」、Knowledge Gardenerは「内部から外部へ」探索する。Knowledge Resonanceは両者を接続する。

候補が見つからない場合は、無理に共鳴を生成しない。外部情報の一次資料URL、公開日、関連するvivia記事、元の主張、変化の種類、変化後の解釈、反証可能な問いを提示する。

## 6. Knowledge Feedback — 本人による評価

### 6.1 評価語彙

| 評価 | 意味 | 投稿キュー |
|---|---|---|
| 採用 | 記事化・接続する価値がある | 対象 |
| 保留 | 興味深いが、まだ確定しない | 対象外 |
| 既知 | 正しいが新しい認識をもたらさない | 対象外 |
| 棄却 | 関係が表面的・論理的に成立しない | 対象外 |
| 未評価 | 本人の判断がまだない | 対象外 |

「未評価」を棄却に変換しない。採用は記事化と公開を許可するイベントとして扱うが、投稿処理は重複・衝突・認証・保存確認の安全条件を満たす必要がある。

### 6.2 学習対象

本人の関心テーマを単純に推薦するのではなく、採用された推論パターンを学習する。

- 生成関係：AからBを生成できる
- 機構：AがBの発生メカニズムを説明する
- 反転：因果・対立の方向を反転する
- 階層：異なる観測スケールを接続する
- 移植：構成原理を別領域へ適用する
- 条件：成立条件・境界条件を発見する
- 媒介：AとBをつなぐ第三の概念を発見する

採用実績が少ない段階では過学習を避け、未検証の推論パターンや探索空間外の候補も残す。

## 7. Publication Pipeline — 記事・Figの生成と転記

![Fig.04 Publication Pipeline](./figures/04-publication-pipeline.svg)

### 7.1 処理段階

1. 採用済みフィードバックを公開対象としてマニフェスト化
2. Article Compilerがタイトル・本文・内部リンク・出典を整える
3. FigをSVGとして生成し、GitHubに保存
4. 固定コミットの画像URLを本文へ埋め込む
5. Publication Managerが既存ページ・本文・マーカーを照合
6. Chrome拡張機能が採用済みキューを確認
7. Cosenseの本文付きURLをログイン済みブラウザで開く
8. Cosenseから本文を再取得し、保存結果を照合
9. VERIFIEDのみ完了扱いにする

### 7.2 記事の扱い

- 新規作成と既存記事への追記を明示的に分ける。
- 既存記事の本文を上書き・削除しない。
- タイトルが一致しない場合も、既存記事の別名・表記差を確認する。
- 同じFeedback IDを二度投稿しない。
- FigはSVG原本をGitHubで管理し、記事には固定コミットURLを参照させる。
- 画像URLの存在と、ブラウザ上の実描画は別々に検証する。

### 7.3 現行Chrome拡張機能

実装は `publication/extension/` に配置されている。Manifest V3、Service Worker、Chrome Storage、Chrome Alarmsを使用する。5分間隔のキュー確認を行い、1サイクルで1件だけ投稿URLを開く。次のサイクルで保存結果を再確認してから次の候補へ進む。

初期状態は停止。エラー時は自動停止する。viviaのタブが開いていることを実行条件とする。UserScriptの投稿操作と拡張機能の投稿操作を同時に有効化しない。

## 8. データモデルと保存先

| データ | 保存先 | 公開範囲・用途 |
|---|---|---|
| 記事収集スナップショット | `editorial/seed-state.json` | 公開Scrapbox由来 |
| Knowledge Gardener分析 | `gardener/latest.json` | 構造指標・候補 |
| 前回比較スナップショット | `gardener/snapshot.json` | 差分分析用 |
| 採用済み記事マニフェスト | `publication/approved.json` | 公開を意図した原稿 |
| Fig | `assets/observatory/YYYY-MM-DD/` | SVG原本 |
| Publication Ledger | `publication/ledger.json` | 投稿状態・本文ハッシュ |
| Chrome内の処理状態 | `chrome.storage.local` | pending・completed・停止状態 |
| UserScriptの保留状態 | `localStorage` | 旧方式の処理中状態 |

### 8.1 記事ID

Feedback IDは日付と種別・連番で構成する。

例：`2026-12-13-G01`

記事本文には `Observatory-ID: <Feedback ID>` を付加する。タイトルが変更されても、IDを基準に照合する。ただし、現行のChrome拡張機能には既知の別名保留リストによるS01の例外処理があり、一般化されたタイトル別名・同一記事判定は今後の改善対象である。

### 8.2 Publication状態

| 状態 | 意味 |
|---|---|
| READY | 投稿候補として安全条件を満たす |
| PENDING | 投稿開始前に意図を永続化 |
| VERIFIED | 本文・Fig URL・IDを再取得して照合 |
| POSSIBLE_PRIOR | 手動転記済みの可能性 |
| TITLE_EXISTS | 同名ページが存在 |
| MISSING_TARGET | 追記先が存在しない |
| CONFLICT | 部分転記・重複マーカー等 |
| UNKNOWN | 通信障害などで状態不明 |

UNKNOWNやCONFLICTでは自動再投稿しない。投稿を開始した後に通信が切れた場合は、まず読み取りで状態を確認する。

## 9. セキュリティと安全設計

- GitHubにはCosenseの認証情報・Cookie・SIDを保存しない。
- 公開マニフェストには公開してよい記事原稿・Fig URLだけを格納する。
- Chrome拡張機能はCosenseへの読み取りと投稿ページの起動を担当し、ログインセッションを利用する。
- 投稿対象は採用済みデータに限定する。
- Fig URLは許可したGitHubリポジトリ・固定コミットに限定する。
- 既存ページの削除・本文全体の置換を行わない。
- 投稿前に既存ページを読み、投稿直前にも再照合する。
- 投稿後に再取得できなければ次の投稿へ進まない。
- 異常時は拡張機能を停止し、本人が確認できる状態を残す。
- 公開リポジトリの書き込み権限を厳格に管理する。

**信頼境界：** GitHubは公開コンテンツの配布・状態管理、Chromeは本人のローカル実行環境、Cosenseは知識の正本である。これらを単一の信頼領域として扱わない。

## 10. 運用スケジュール

| JST | 実行主体 | タスク |
|---|---|---|
| 08:30 | ChatGPT | Interest Radar |
| 09:00 | ChatGPT | 知識のセレンディピティ（設定曜日） |
| 20:15 | GitHub Actions | Knowledge Gardenerの構造分析 |
| 20:41 | GitHub Actions | Publication Verification |
| 21:00 | ChatGPT | vivia知識構造の変化・Knowledge Gardener |

Chrome拡張機能はChromeの稼働中に5分間隔でキューを確認する。ブラウザが閉じている間の投稿は行わない。ChatGPTの定期実行とGitHub Actions間のデータ連携は、永続化された共有ファイルを介する設計であり、タスク同士が自動的に結果を共有すると仮定しない。

## 11. 現在の実装状態と既知の制約

### 11.1 実装済み

- Interest RadarとKnowledge Gardenerの定期実行設定
- Knowledge Resonanceの分析指示
- 知識グラフの決定論的分析スクリプト
- Publication Managerと検証用ワークフロー
- 承認済み記事マニフェスト
- FigのGitHub保存
- Cosense UserScript投稿アダプター
- Chrome Manifest V3拡張機能
- 投稿状態の永続化・重複検出・異常停止
- G01新規記事とG03既存記事への追記の実ページ確認

### 11.2 実ページで確認したこと

- G01「道跡を素材として地図を生成する」：本文、内部リンク2件、Fig画像要素、Observatory-IDを確認。
- G03「管理すべきはタスクの順序ではなく、タスクによって認知拘束されている時間」：既存本文の保持、追記本文、展望記憶へのリンク、Fig画像要素、Observatory-IDを確認。
- S01「知識には光源が必要」：既存ページを確認し、別タイトルでの再作成を回避。

### 11.3 未確認・未完成

- SVGのブラウザ上の実画素描画・全端末での表示確認
- Chrome拡張機能の長時間連続稼働・Service Worker再起動を含むE2E試験
- ChatGPTのKnowledge Feedbackから `approved.json` への自動登録（ループ評価に限り、本人の判断と原稿を前提にした手動コマンドでの登録を実装済み。4.4参照）
- Chrome内の完了状態とGitHub Publication Ledgerの双方向同期
- S01のようなタイトル変更・既存記事別名の一般化された重複検出
- 複数端末間の排他制御
- Knowledge Gardenerの分析結果ファイルとChatGPT定期実行の確実な連携

**注意：** ワークフローが有効であることと、定期実行による成果物がmainに永続化されたことは別である。文書作成時点では `gardener/latest.json`、`gardener/snapshot.json`、`publication/ledger.json` のmain上での存在を確認できていない。初回本番実行後に再確認する。

## 12. ロードマップ

### Phase A — 運用安定化
- Chrome拡張機能の連続実行・停止・再開をE2E検証
- Figの実描画確認
- Publication Ledgerの実データ生成・永続化
- S01の別名・既存記事照合の一般化

### Phase B — フィードバック統合
- ChatGPTで採用された候補を公開マニフェストへ安全に登録
- Feedback IDの採番と重複防止
- 保留・既知・棄却を投稿対象から除外
- 採用された推論パターンを評価モデルへ反映

### Phase C — Resonance統合
- Interest RadarとKnowledge Gardenerの観測結果を共有
- 外部情報から関連vivia記事を検索
- 内部知識の変化から外部情報を探索
- 根拠URL・記事ID・観測日時を保持

### Phase D — vivia Reader統合
- 保守候補・共鳴候補の閲覧UI
- 知識構造の時間変化の可視化
- 採用・保留・既知・棄却のフィードバックUI
- 投稿状態・エラー・再開地点の可視化

## 13. 成功指標

| 指標 | 初期目標 |
|---|---:|
| Interest Radarの有益率 | 70%以上 |
| 既報の重複率 | 5%以下 |
| Knowledge Gardener提案の採用率 | 30%以上 |
| 有益な休眠記事の再発見 | 週2件以上 |
| 1日あたりの確認時間 | 5分以内 |
| 未確認投稿の自動再送 | 0件 |
| 既存記事の意図しない上書き | 0件 |

最上位の評価軸は、リンク数や記事数ではない。**新しい知的操作の獲得と、本人が観測・確認作業に拘束されない時間の増加**である。

## Appendix — Repository Map

```text
vivia-reader/
├── editorial/
│   └── seed-state.json
├── scripts/
│   ├── knowledge-gardener.mjs
│   └── publication-manager.mjs
├── tests/
│   ├── knowledge-gardener.test.mjs
│   ├── publication-manager.test.mjs
│   └── observatory-extension.test.mjs
├── gardener/
│   └── README.md
├── assets/
│   └── observatory/
│       └── YYYY-MM-DD/
│           └── Gxx.svg
├── publication/
│   ├── approved.json
│   ├── ledger.json
│   ├── cosense-publisher.user.js
│   └── extension/
│       ├── manifest.json
│       ├── worker.js
│       ├── policy.mjs
│       ├── popup.html
│       └── popup.js
├── docs/
│   └── observatory/
│       ├── architecture.md
│       └── figures/
└── .github/
    └── workflows/
        ├── knowledge-gardener.yml
        ├── publication-verification.yml
        └── observatory-extension.yml
```

---
この文書は実装済みのコード・設定・実ページ確認と、今後の設計案を区別して記載する。コード変更時には本書の状態表・Repository Map・運用仕様も更新する。
