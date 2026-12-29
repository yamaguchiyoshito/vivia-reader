# vivia. 閲覧版

開発・保守： [再構築計画](docs/architecture/renewal-plan.md) · [AI作業入口](AGENTS.md) · [現状ベースライン](docs/architecture/baseline.md) · [設計文書索引](docs/architecture/renewal-index.json)

[試読](https://yamaguchiyoshito.github.io/vivia-reader/#shidoku) · [路線](https://yamaguchiyoshito.github.io/vivia-reader/#rail) · [地図](https://yamaguchiyoshito.github.io/vivia-reader/#map) · [雨景](https://yamaguchiyoshito.github.io/vivia-reader/#rain) · [書架](https://yamaguchiyoshito.github.io/vivia-reader/#shoka) · [道筋](https://yamaguchiyoshito.github.io/vivia-reader/#trail) · [浮島](https://yamaguchiyoshito.github.io/vivia-reader/#islands) · [発見](https://yamaguchiyoshito.github.io/vivia-reader/#discovery) · [vivia. 本体](https://scrapbox.io/vivia/)

vivia. の記事を読むための独立した静的サイトです。公開時に取得した記事と内部リンクを収録しています。

- **試読**は『Dance for Two』の一節から始まります。一節を押すと前後の文章が開きます。スワイプ、横ドラッグ、矢印キー、前後ボタンで記事を送れます。
- **路線**は記事の内部リンクを無向の接続として組み立て、全景から開きます。全景には最大の路線網、独立した路線網、単独駅が並び、路線網を選ぶと拡大します（「← 全景へ」またはEscで戻ります）。駅のホバーで一時表示、クリックで選択。出発駅と行き先を選ぶと区間を強調表示します。記事の題名から元ページを開けます。
- **地図**は、記事の題名と抜粋から共通の話題を選び、276記事を8つの島に配置します。「時間」の島を選ぶと「体験」と「UI」が分離します。分かれた島を選ぶとその中にズームし、話題を押すと記事名と抜粋を読めます。「時間の島へ戻る」で同じ位置に戻ります。「島の記事に近づく」からは選択中の島に直接入れます。
- **雨景**は545件の記事名から選んだ題名を縦書きで降らせます。ホバーやキーボードフォーカスで記事をプレビューでき、クリック・タップ・Enterで元記事を開きます。再生・一時停止、記事の入れ替え、前景／中景／背景のピント切り替え、雨量・速さ・風景の設定、全画面表示に対応します。
- **書架**は546件の記事を日本時間の登録日別に収めた11日分の本棚です。最新の棚から始まり、背表紙を選ぶと題名と冒頭の抜粋が手元のカードに現れます。左右の矢印キーでも本を選べます。同じブラウザで試読の本文を開いた本には、その一節と「ここから読む」が表示されます。
- **道筋**は公開記事の内部リンクをたどり、出発記事と到着記事を結ぶ最短経路を表示します。前後送りとシャッフルに対応し、各区間にはリンクを含む本文行への引用を表示します。記事名に触れると抜粋が開きます。
- **浮島**は他の記事との接続がない記事を作成日の古い順に表示します。候補または記事名検索から接続先を選び、このブラウザーに保存できます。保存した接続は一覧から呼び出して取り消せます。保存先はこの閲覧版の浮島で、道筋・発見には公開時点のリンクを使用します。
- **発見**は、書いた人がつないでいない二つの記事を偶然に引き、近づけて止めます。直接リンクがなく題名の類似度も低い組だけを引き、組は選べません。二つのあいだの空白（「ぶつける」）を押すと、二つの抜粋を入れた ChatGPT 用の文をコピーします。前の組へ戻る、次の組へ進む操作があります。

- **[散策](https://yamaguchiyoshito.github.io/vivia-reader/#wandering)**：ホイール・上下ドラッグ・矢印キー・前後ボタンで道を歩く。記事を選ぶとその位置で読む。戻ると同じ道、同じ記事がある。リセットで別の道へ。
- **[波際](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)**：波が寄せては返し、ときどき言葉が現れる。注目・選択で定着し、消えた言葉は余韻から再発見できる。一時停止中も言葉を表示できる。
- **[投瓶](https://yamaguchiyoshito.github.io/vivia-reader/#bottle)**：一つの瓶が漂流してくる。開封するまで内容は見えない。待たずに受け取ることも見送ることもできる。海へ戻す操作は表示を閉じるだけで、送信や保存をしない。
- **[継目（つぎめ）](https://yamaguchiyoshito.github.io/vivia-reader/#seams)** は各パックの昼の「試読」の右隣にあります。同じ5記事をA、B、Cの三通りに並べ、矢印が交わるボタンで偶然の順にも並べ替えられます。紙片を選ぶと一節を読めます。破れ目を選ぶと両側の二枚が文の面に返り、左の一節の最後の行と右の一節の最初の行が、破れ目をはさんで一行に並びます。題名の横の矢印で、左をそのままに隣の一節だけを替えられます。「自分の順」には、試読で開いた一節と、このタブで題名や抜粋を検索して選んだ記事が直近12件まで並びます。この並びはこの端末のブラウザに残り、「自分の並びを消す」で消せます。題名の横の紙が重なったアイコンで、読んでいる二つの一節を ChatGPT に渡す文としてコピーできます。
- **[全字（ぜんじ）](https://yamaguchiyoshito.github.io/vivia-reader/#zenji)** は痕跡のパックの試作です。書いた字を一字一画素で、ページを作った順に並べます。再生すると、ページを作るたびに書いている縁がうねり、音が一つ鳴ります。
- **[歩成](https://yamaguchiyoshito.github.io/vivia-reader/#maze)** は異界のパックの試作です。歩く前には迷宮がありません。部屋は一ページ、扉は一語で、直前の三部屋で通ってきた言葉が扉になります。選ばなかった扉の先は作られません。歩いた記録はこの端末にだけ残ります。
- **[海線](https://yamaguchiyoshito.github.io/vivia-reader/#seatrain)** は異界のパックの試作です。駅はページ、線路はリンクで、六つ目の駅に届くページから乗り、最初のリンクを戻らずに六つたどります。電車を押すと車内からの眺めに替わり、つながずに書いたページが海の家として流れます。
- **[泡沫](https://yamaguchiyoshito.github.io/vivia-reader/#foam)** は物質のパックの試作です。ページ一枚が泡一つで、大きさは文字の数。リンクした二枚は一枚の膜を分けあい、膜の多いページほど白く濁ります。塊の数も山の高さも決めていません。再生は自分からは始まらず、押すと書いた順に湧きます。意味と弱いところは [DESIGN.md](DESIGN.md) の「泡沫」、作りは [docs/architecture/foam.md](docs/architecture/foam.md)。
- **[相転](https://yamaguchiyoshito.github.io/vivia-reader/#phase)** は物質のパックの試作です。リンクのあるページを薄片として置き、光がリンクを伝って島の岸まで届いて消えます。日付の帯を動かすと、一枚のページで光が向こう岸へ渡る日と、輪ができて光が消えずにめぐる日が見えます。ページを押すとそこから光が入り、押さえているあいだ光はその一枚を通れません。

## データと実装

三つの新規タブは書架・地図・接続・本文索引を記事IDで統合し、既存の固定スナップショットを共有する。状態はページ内メモリのみ。原文へのリンクを保ち、抜粋がない場合は明記する。新たな外部データ取得や追跡は追加しない。

書架・接続・地図と試読の本文は、公開プロジェクトから毎日再生成します（`scripts/sync-library.mjs`、仕様は [pipeline-architecture.md](docs/architecture/pipeline-architecture.md) の R03-C）。以下の件数は2026年12月9日の初回スナップショット時点のものです。

路線は公開プロジェクトの全記事とそのリンク（`data/railway.json`、毎日同期）から描きます。2026年12月19日時点で1,050駅・311区間、最大の路線網は138駅です。全景の下の「路線の変遷」は、同期のたびに路線が変わった場合の記録（`editorial/railway-history.json`）を新しい順に示し、記録の始まりからの駅と区間の増加を1つの軸のグラフで比べます。試読用には `data/catalog.json` の75件のうち、一節を選べる69件を表示します。試読の記事集合（`data/catalog.json`）は固定で、本文だけが更新されます。路線で本文全体を読めるのはこの75件で、ほかの駅は書架の抜粋を表示します。

試読する記事のID、題名とリンクを `data/catalog.json` に、本文行と代表画像の参照先を記事ごとのJSONに収録しています。記事本文は同じサイトから読み、記事の画像は元の配信先を参照します。

地図と雨景は公開記事一覧から、設定ページなどを除いた全件（初回545件）を使います。`data/landscape.json` は両タブで共有する題名・抜粋・画像参照と、地図の話題別記事・島の分類を保持します。地図に載る記事は少なくとも一つの採用話題に該当したもの（初回276件）で、話題と島の分類は再生成のたびに変わり得ます。島構成の変遷は `editorial/landscape-history.json` に記録し、地図の下の「島の変遷」で、記録ごとの島・話題と前回からの移動を見られます。一つの記事が複数の島に属することがあります。公開記事一覧のJSONから `node scripts/build-landscape.mjs page-list.json data/landscape.json` で再生成できます。

書架は記事の `created` を使い、入荷日の中では登録時刻の早い順に並べます。記事IDごとに一冊を収録し、登録日不明の本は専用の棚にまとめます。公開記事一覧から `node scripts/build-shelf.mjs pages.json data/shelf.json [openings.json]` で再生成できます。任意の補完ファイルは記事IDをキー、題名を除く本文行の配列を値とします。試読で開いた一節はそのブラウザに記録されます。

道筋・浮島・発見は書架と同じ記事（初回546件）を対象に、公開タイトル索引の内部リンクと公開記事一覧の被リンク情報を使います。`data/connections.json` には記事IDによる接続と、リンク元本文の該当行ID・前後の抜粋を格納しています。`node scripts/build-connections.mjs titles.json pages.json article-directory data/connections.json` で再生成できます。入力は `/api/pages/vivia/search/titles` の結果、作成日・被リンク数を含む記事一覧、記事IDをファイル名にした元記事JSONのディレクトリです。

各タブの操作・描画は元のvivia.モジュールを移植し、データ取得と起動処理をこのサイトに合わせています。アイコンは [vivia Design System](https://github.com/yamaguchiyoshito/vivia-design-system) のブランド資産を使用しています。

## ローカル表示

Node.js 22で公開資材を生成し、そのディレクトリを配信してください。Readerソースは [apps/reader/](apps/reader/README.md)、共有の知識モデルは `packages/knowledge/` に配置され、公開パスはビルドで維持するため、ルートの直接配信はサポートしません。

```sh
node tools/build/stage-site.mjs _site
python3 -m http.server 8000 --directory _site
```

ブラウザで `http://localhost:8000/` を開いてください。再生成時は既存の `_site` を別名に退避するか、新しい出力先を指定してください。GitHub Pages は [Observe and publish vivia](.github/workflows/observe.yml) が main の資材から生成した `_site` を公開します。

## 波紋の一文データ

公開ビルドでは `node scripts/build-fragments.mjs data _site/data/fragments.json` で保存済み本文・抜粋から一文索引を生成します。ローカル配信時も `node tools/build/stage-site.mjs _site` が一文索引を生成します。外部サービスへのアクセスは不要です。

散策・波際・投瓶も、右上の全画面表示アイコンで雨景・波紋と同様に表示を切り替えられます。Escまたは同じアイコンで解除し、散策位置・波の時間・余韻・瓶の状態は保持します。

### 散策：世界を歩く

道の分岐・空白・木や石・水辺などが先に存在します。上下で歩き、左右キー・横ドラッグで見回すことができます。分岐では道を選択し、後退や別経路から同じ場所へ戻れます。遠い記事は気配だけ、近づくと題名が現れます。新しい散策で世界を生成し直します。すべての記事が毎回配置されるわけではなく、既存の公開記事スナップショットを利用します。

散策は選択なしで進める主経路と、時々現れる小径に変更しました。小径の入口は近くに来たときだけ表示し、選ぶと次の前進で寄り道します。先で元の道へ合流します。上下で歩き、左右で見回す。視線ボタンや散策し直しは右上の補助操作から使えます。

## 波紋の種子 — Epistemic Resonance

波紋は記事タイトルや記事IDの選択ではなく、独立した原文の種子を表示します。公開vivia.から `Sync Scrapbox seeds` が毎日06:23 JST（UTC 21:23）に差分同期します。手動実行も可能です。初回は公開ページの全文を取得し、以降は変更された本文だけを取得します。AI・APIキー・書き戻しなし。

`波紋の種子` ページを作り、12〜80文字の一文を1行ずつ記述すると意図的播種として扱われます。ページがなくても通常記事から採集します。除外は #波紋対象外 または #no-ripple。規則・データの保持範囲は [editorial/README.md](editorial/README.md) を参照してください。

初回同期まで固定スナップショットを使い、以後は検証済みの同期状態から公開時に種子索引を作ります。収集失敗で前回状態を破棄しません。

ローカル生成: `node scripts/build-seeds.mjs`。公開ビルドでは `node scripts/build-seeds.mjs data editorial/seed-state.json _site/data/seeds.json`。同一版の予備ファイルも生成します。同期後の公開は workflow_run と既存の定期公開で連携します。

### 散策：Landscape Continuity (v0.15.0)

長い小径・緩い丘・奥行き・空気遠近法により道の全貌を見せない構成に変更しました。世界、道、記事、目印は同じ座標と遮蔽を共有します。操作体系はそのままです。移動中は描画負荷を抑え、立ち止まると高精細に復帰します。[散策を開く](https://yamaguchiyoshito.github.io/vivia-reader/#wandering)。

第5版の自動検証（[CI](https://github.com/yamaguchiyoshito/vivia-reader/actions/runs/48993425648)）は合格。1440pxの移動時フレーム間隔p95は33.4msで60fps目標に未達です。知覚品質・実機性能は公開後も評価対象とします。

### 波際：Liminal Presence (v0.16.0)

寄せ引きする水膜、砂の湿潤の記憶、柔らかな白波と疎らな個別泡を固定視点で描きます。言葉は引き波で露出した場所に現れ、元記事と余韻へのアクセスを保持します。[波際を開く](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)。第1版の自動検証は合格。実機性能、白波の造形と知覚的な心地よさは公開後も評価対象です。

### 波際と投瓶：Shoreline Drift (v0.17.0)

投瓶は波際に統合され、独立タブを廃止しました。旧 `#bottle` は `#shoreline` へ正規化します。瓶は不定期に漂流・漂着し、開封まで記事内容を明かしません。停止・軽減モーション時は「瓶を受け取る」から待たずにアクセスできます。第3版では共通の水深・泡密度を参照して瓶の前景に水膜を描画します。[波際を開く](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)。

### 波際の空間整合性 (v0.18.0)

沖と波際を共通の透視空間として描画します。瓶は画面外上部から漂流し、観察者との奥行きに応じた一定寸法の投影で見える大きさが変化します。沖の波間隔、泡・石・草、湿潤と水膜も同じ投影を使用します。固定視点、記事・余韻、旧 `#bottle` の互換性は維持します。[波際を開く](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)。

### 動的な波際 (v0.19.0)

背景水位・長周期波・波群・4.8〜8.2秒の個別波を重ね、沖から遡上まで同一の波イベントで結びます。言葉と瓶の到来頻度は独立して保持します。[波際を開く](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)。

### 波際の記憶 (v0.20.0)

広い寄せ引き、平均水際を越える後退、残留水膜と排水・湿潤の時間差。既存の固定視点と瓶・言葉の仕組みを保持します。[波際を開く](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)。
