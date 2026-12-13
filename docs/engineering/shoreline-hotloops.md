# 波際：数値結果を変えないホットループ改善（R05-A1）

## 設計判断
PR #38の計測（run 49070323526）ではdesktop波際のRAFコールバックp95が35.3ms。上位JSサンプルは raster / surfacePigment / advance だった。レイアウト問い合わせは毎回存在したが、当該短時間窓のLayoutDurationは0ms。まず物理場とラスタの計算量を削る。

- 残留水膜・泡輸送：列だけに依存するCFL、横方向補間位置と係数、縦方向の変位、固定の指数減衰係数を列ごとに計算する。元のFloat32列状態を読み、同じ演算順序のNumber結果をFloat64に保持する。乾燥境界の上限処理も維持する。
- 色：RGB各チャネルに共通する薄膜、残留膜、泡の混合係数をセルごとに一度計算。配列spreadによる色のpackを除去。
- 不変条件：解像度、30Hz固定ステップ、流量、泡・膜・湿潤・水深、色パレット、閾値、波イベント、記事の出現と時間を変更しない。近似、丸め変更、フレームスキップはしない。

## 検証
旧実装をtest-only referenceとして 01b7182cfdd928612cd5be4c8e99a2459f466189 から固定した。独立したWaveClock、実際のdesktop/mobileグリッド、複数seed、露出と退潮、リサイズに対して全数値配列・マーク・統計・RGBAバッファを完全一致で比較する。Canvas test doubleはラスタ出力を取得し、ベクトル描画は実行しない。既存published browser smokeも必須にする。

    node --test tests/shoreline-hotloops.test.mjs
    node tools/shoreline/compare-hotloops.mjs /tmp/shoreline-hotloops.json

CPUカーネル比較は同じプロセスで交互実行、実寸グリッド、60固定ステップ×3反復。数値と出力ダイジェストの一致が必須。実ブラウザ全体のフレーム時間や画面提示FPSへの効果は別途同一環境で比較する。現在はCI計測前。変更を戻す場合はこのPRをrevertする。

## R05-A2: packed raster fast paths

The previous A1 CI measured 18.38→17.13ms desktop and 13.15→12.23ms mobile median kernel time with exact field and RGBA equality. A2 keeps the field implementation unchanged and specializes only the packed raster:

- Zero foam alpha and conservative saturated depth (d >= .35): the final color rounds to the original integer deep-water palette. No unrounded pigment API changes. Zero depth, zero wetness, zero foam alpha and zero residual-film blend: exact dry-sand shade.
- Equal four corner pixels with no projected fade: exact constant bilinear result.
- Offshore fog target depends only on the row. Preserve the previous Float32-rounded air value using Math.fround, then keep the same interpolated Number values in Float64 row arrays instead of computing three color mixes per offshore pixel.

This is not approximate color quantization or a lower resolution. Other cells and fades follow the existing arithmetic. Differential tests cover boundary conditions, randomized bounded inputs and production grid sizes with fixed seeds, elapsed time and resize. The old original-reference gates remain. A separate frozen A1 renderer isolates the incremental improvement; benchmark both implementations with the same current field via `node tools/shoreline/compare-hotloops.mjs /tmp/shoreline-a2.json --a1`. CPU benchmark excludes browser presentation, vector canvas operations and compositor. Merge only with byte equality, all browser gates and a measured net benefit.
