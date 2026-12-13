# 描画ホットスポット計測（R04-E2）

## 目的

共通フレームキュー導入後、散策・波際の遅い描画について、JavaScriptの処理、レイアウト計測、ブラウザ内部の処理を分けて観測する。波紋・雨景も同一条件で対照とする。既存のQuickベースラインを補完し、改善対象を実測から選ぶ。

## 再現手順

Node 22、Playwright 1.51.1、Chromiumを使う。

    npm install --no-save --package-lock=false playwright@1.51.1
    npx playwright install chromium
    node tools/build/stage-site.mjs /tmp/vivia-profile-site
    node tools/render-profile/world.mjs /tmp/vivia-profile-site /tmp/vivia-profile.json

Quick: 2秒×2回のタイミング窓、別の2秒のCPUサンプリング。Full: 10秒×5回、別の10秒のCPUサンプリング。2種類のviewport（1440×900 DPR1、390×844 DPR2）、散策静止/移動、波際、雨景、波紋の計10条件。外部ネットワークを遮断し、同一乱数seedで動作させる。移動は100ms間隔のArrowUp。各条件は新しいページを使用する。

## 指標

| 指標 | 観測方法 |
|---|---|
| フレームコールバック時間・間隔 | ブラウザのネイティブRAFを計測窓だけラップ。実行時間・間隔の分布を保存 |
| レイアウト問い合わせ回数 | getBoundingClientRectをworld-stage・word・pond・otherに分類 |
| Layout/RecalcStyle/Script/Task | CDP Performance.getMetricsの区間差。Durationは秒、Countは回数 |
| JavaScriptホットスポット | 別窓でCDP CPU Profile。関数ごとの自己サンプル数、モジュール、行 |
| 実際のWorld描画回数 | 散策・波際の既存data属性の差分 |

プロファイラのサンプリングは処理時間計測窓から分離する。RAFラップや矩形計測ラップ自体のオーバーヘッドは含まれる。CPUサンプリング比率は主にJS自己時間の代理値であり、GPU、描画提示FPS、全体のCPU占有率ではない。レイアウト取得回数と実際に発生したブラウザのLayoutCountは区別する。少数の短時間試行からp95目標の合否を確定しない。

## 判断

- 矩形計測が毎フレーム発生している場合、ResizeObserverなどを利用した幾何キャッシュの候補にする。DPR・全画面・画面復帰・リサイズ・非表示時の不変条件を先にテストする。
- CPUプロファイルで地形、逆投影、ラスタ、光学表現などの実装にコストが集中するなら、そのアルゴリズムを個別に改善する。
- 共通キューを導入しただけではFPS改善とみなさない。描画回数を減らすためにシミュレーション時間や遭遇の意味を変更しない。

CIは公開資材だけで計測する。raw JSONをArtifactとして保持し、コミットと資材ハッシュを記録する。新たな性能目標の強制、コードの自動修正、Pages公開、非公開データへのアクセスは行わない。
