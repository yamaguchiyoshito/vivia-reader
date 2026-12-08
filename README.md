# vivia. 閲覧版

[試読](https://yamaguchiyoshito.github.io/vivia-reader/#shidoku) · [最大路線図](https://yamaguchiyoshito.github.io/vivia-reader/#rail) · [vivia. 本体](https://scrapbox.io/vivia/)

vivia. の記事を読むための独立した静的サイトです。公開時に取得した記事と内部リンクを収録しています。

- **試読**は『Dance for Two』の一節から始まります。一節を押すと前後の文章が開きます。スワイプ、横ドラッグ、矢印キー、前後ボタンで記事を送れます。
- **路線**は記事の内部リンクを無向の接続として組み立てた最大連結成分を、全駅表示で開きます。駅のホバーで一時表示、クリックで選択。出発駅と行き先を選ぶと区間を強調表示します。記事の題名から元ページを開けます。

## データと実装

2026年12月9日取得の公開記事を使いました。路線は最大連結成分の74駅・88区間、試読用にはこの74件に『Dance for Two』を加えた75件のうち、一節を選べる69件を表示します。データは固定されています。

記事のID、題名と路線内のリンクを `data/catalog.json` に、本文行と代表画像の参照先を記事ごとのJSONに収録しています。記事本文は同じサイトから読み、記事の画像は元の配信先を参照します。

「試読」と「路線」の操作・描画は元のvivia.モジュールを移植し、データ取得と起動処理をこのサイトに合わせています。アイコンは [vivia Design System](https://github.com/yamaguchiyoshito/vivia-design-system) のブランド資産を使用しています。

## ローカル表示

リポジトリのルートで `python3 -m http.server 8000` を実行し、ブラウザで `http://localhost:8000/` を開いてください。ビルドは不要です。GitHub Pages の公開元は main ブランチのルートです。
