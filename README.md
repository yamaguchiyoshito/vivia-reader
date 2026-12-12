# vivia. 閲覧版

[試読](https://yamaguchiyoshito.github.io/vivia-reader/#shidoku) · [最大路線図](https://yamaguchiyoshito.github.io/vivia-reader/#rail) · [地図](https://yamaguchiyoshito.github.io/vivia-reader/#map) · [雨景](https://yamaguchiyoshito.github.io/vivia-reader/#rain) · [書架](https://yamaguchiyoshito.github.io/vivia-reader/#shoka) · [道筋](https://yamaguchiyoshito.github.io/vivia-reader/#trail) · [浮島](https://yamaguchiyoshito.github.io/vivia-reader/#islands) · [発見](https://yamaguchiyoshito.github.io/vivia-reader/#discovery) · [vivia. 本体](https://scrapbox.io/vivia/)

vivia. の記事を読むための独立した静的サイトです。公開時に取得した記事と内部リンクを収録しています。

- **試読**は『Dance for Two』の一節から始まります。一節を押すと前後の文章が開きます。スワイプ、横ドラッグ、矢印キー、前後ボタンで記事を送れます。
- **路線**は記事の内部リンクを無向の接続として組み立てた最大連結成分を、全駅表示で開きます。駅のホバーで一時表示、クリックで選択。出発駅と行き先を選ぶと区間を強調表示します。記事の題名から元ページを開けます。
- **地図**は、記事の題名と抜粋から共通の話題を選び、276記事を8つの島に配置します。「時間」の島を選ぶと「体験」と「UI」が分離します。分かれた島を選ぶとその中にズームし、話題を押すと記事名と抜粋を読めます。「時間の島へ戻る」で同じ位置に戻ります。「島の記事に近づく」からは選択中の島に直接入れます。
- **雨景**は545件の記事名から選んだ題名を縦書きで降らせます。ホバーやキーボードフォーカスで記事をプレビューでき、クリック・タップ・Enterで元記事を開きます。再生・一時停止、記事の入れ替え、前景／中景／背景のピント切り替え、雨量・速さ・風景の設定、全画面表示に対応します。
- **書架**は546件の記事を日本時間の登録日別に収めた11日分の本棚です。最新の棚から始まり、背表紙を選ぶと題名と冒頭の抜粋が手元のカードに現れます。左右の矢印キーでも本を選べます。同じブラウザで試読の本文を開いた本には、その一節と「ここから読む」が表示されます。
- **道筋**は公開記事の内部リンクをたどり、出発記事と到着記事を結ぶ最短経路を表示します。前後送りとシャッフルに対応し、各区間にはリンクを含む本文行への引用を表示します。記事名に触れると抜粋が開きます。
- **浮島**は他の記事との接続がない記事を作成日の古い順に表示します。候補または記事名検索から接続先を選び、このブラウザーに保存できます。保存した接続は一覧から呼び出して取り消せます。保存先はこの閲覧版の浮島で、道筋・発見には公開時点のリンクを使用します。
- **発見**は直接リンクがなく題名の類似度も低い2記事を並べます。起点の記事を検索またはシャッフルし、最大3件の比較候補を切り替えられます。比較中の記事を次の起点にする、前の組に戻る、2記事の抜粋入りプロンプトをコピーする操作に対応します。

- **[散策](https://yamaguchiyoshito.github.io/vivia-reader/#wandering)**：ホイール・上下ドラッグ・矢印キー・前後ボタンで道を歩く。記事を選ぶとその位置で読む。戻ると同じ道、同じ記事がある。リセットで別の道へ。
- **[波際](https://yamaguchiyoshito.github.io/vivia-reader/#shoreline)**：波が寄せては返し、ときどき言葉が現れる。注目・選択で定着し、消えた言葉は余韻から再発見できる。一時停止中も言葉を表示できる。
- **[投瓶](https://yamaguchiyoshito.github.io/vivia-reader/#bottle)**：一つの瓶が漂流してくる。開封するまで内容は見えない。待たずに受け取ることも見送ることもできる。海へ戻す操作は表示を閉じるだけで、送信や保存をしない。

## データと実装

三つの新規タブは書架・地図・接続・本文索引を記事IDで統合し、既存の固定スナップショットを共有する。状態はページ内メモリのみ。原文へのリンクを保ち、抜粋がない場合は明記する。新たな外部データ取得や追跡は追加しない。

2026年12月9日取得の公開記事を使いました。路線は最大連結成分の74駅・88区間、試読用にはこの74件に『Dance for Two』を加えた75件のうち、一節を選べる69件を表示します。データは固定されています。

記事のID、題名と路線内のリンクを `data/catalog.json` に、本文行と代表画像の参照先を記事ごとのJSONに収録しています。記事本文は同じサイトから読み、記事の画像は元の配信先を参照します。

地図と雨景は同じ日の公開記事一覧から、設定ページなどを除いた545件を使います。`data/landscape.json` は両タブで共有する題名・抜粋・画像参照と、地図の話題別記事・島の分類を保持します。地図に載る記事は少なくとも一つの採用話題に該当した276件です。一つの記事が複数の島に属することがあります。公開記事一覧のJSONから `node scripts/build-landscape.mjs page-list.json data/landscape.json` で再生成できます。

書架は同日午後に取得した `created` を使い、入荷日の中では登録時刻の早い順に並べます。記事IDごとに一冊を収録し、登録日不明の本は専用の棚にまとめます。公開記事一覧から `node scripts/build-shelf.mjs pages.json data/shelf.json [openings.json]` で再生成できます。任意の補完ファイルは記事IDをキー、題名を除く本文行の配列を値とします。試読で開いた一節はそのブラウザに記録されます。

道筋・浮島・発見は書架と同じ546件を対象に、公開タイトル索引の内部リンクと公開記事一覧の被リンク情報を使います。`data/connections.json` には記事IDによる接続と、リンク元本文の該当行ID・前後の抜粋を格納しています。`node scripts/build-connections.mjs titles.json pages.json article-directory data/connections.json` で再生成できます。入力は `/api/pages/vivia/search/titles` の結果、作成日・被リンク数を含む記事一覧、記事IDをファイル名にした元記事JSONのディレクトリです。

各タブの操作・描画は元のvivia.モジュールを移植し、データ取得と起動処理をこのサイトに合わせています。アイコンは [vivia Design System](https://github.com/yamaguchiyoshito/vivia-design-system) のブランド資産を使用しています。

## ローカル表示

リポジトリのルートで `python3 -m http.server 8000` を実行し、ブラウザで `http://localhost:8000/` を開いてください。ビルドは不要です。GitHub Pages の公開元は main ブランチのルートです。

## 波紋の一文データ

公開ビルドでは `node scripts/build-fragments.mjs data _site/data/fragments.json` で保存済み本文・抜粋から一文索引を生成します。ローカルでreaderを配信する前には `node scripts/build-fragments.mjs` を実行してください（data/fragments.jsonを生成）。外部サービスへのアクセスは不要です。

散策・波際・投瓶も、右上の全画面表示アイコンで雨景・波紋と同様に表示を切り替えられます。Escまたは同じアイコンで解除し、散策位置・波の時間・余韻・瓶の状態は保持します。
