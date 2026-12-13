# 性能測定の実行手順（R00-B）

目的は現行実装の測定結果を残し、変更前後で同条件比較できるようにすること。まだ性能目標を合否条件にはしない。

## 実行

Node 22、Playwright 1.51.1、Chromium、Gitが必要。本番・Previewと同じステージング実装（tools/build/stage-site.mjs）で公開資材を一時領域へ生成する。外部サイトの取得・Cosenseへの投稿・Pages公開はしない。

    npm install --no-save --package-lock=false playwright@1.51.1
    npx playwright install chromium
    node tools/benchmark/stage.mjs /tmp/vivia-benchmark-site
    node tools/benchmark/browser.mjs /tmp/vivia-benchmark-site /tmp/vivia-results/browser.json
    node tools/benchmark/knowledge.mjs /tmp/vivia-results/knowledge.json

PRではquick測定を実行する。手動Actionsのfull=trueでは5反復、30秒のアニメーション測定、20周のタブ切替、大規模な合成コーパスを使用する。quickは基準の初期観測でありfullの代替ではない。

## 測定値の解釈
- cold ready: 独立ページで対象パネルがマウントされてから2回のrAFが通るまで。first meaningful paintの代理値。HTTPキャッシュ無効、外部画像は除外。ローカルgzip転送を計測する。
- warm: 同一ドキュメントで全タブを開いた後の切替時間。通信キャッシュ効果ではなく既存パネルの再利用を観測する。
- frame: ブラウザrAF間隔のp50/p95/p99。散策の移動入力は100ms間隔の合成キーイベント。実画面の提示フレーム数と同一ではない。波際・散策は既存の描画時間カウンタも取得する。
- heap: Chromium CDPのGC後heap使用量、DOMノード・listener数。同じタブに戻って比較する。GC後の増加はリークの証明ではない。
- sync: 模擬APIでリクエスト回数・変更数・処理時間・要求された待機時間を分けて記録する。実ネットワーク時間やCosenseの負荷は測定しない。
- gardener: 同一合成語彙分布で処理時間と結果ハッシュを記録する。
- PIE: 合成Evidenceの正規化・Interest Graphのみを測定する。個人データ・認証情報・非公開成果物を使用しない。分人・Temporal・Private Storeの大規模計測は別途追加する。
- workflow timing: 最大5件の完了済みschedule実行のジョブ・ステップ時間を取得する。存在しない場合は明示する。請求時間ではない。

## 成果物と比較
performance-baseline Artifactにraw JSONとコミット、環境、公開資材ハッシュ、測定方式を保存する。ローカルのraw成果物はGitに入れない。公開可能な集計サマリーは[ベースライン記録](../architecture/baselines/2026-12-13-quick.md)として保存する。異なるモード・環境・入力ハッシュの数値を無条件に比較しない。fullの実測、first meaningful paintの明示マーク、全Experienceのhiddenリソース追跡、CPU制限時・実機試験は後続で整備する。

[性能設計ルール](performance-rules.md) · [再構築計画](../architecture/renewal-plan.md)

## R04-E2a: scheduler profiling

The browser benchmark opens a bounded opt-in scheduler session for each selected owner (8192 retained records; totals cover the full session). Scheduler callbackMs is the wall-time sum of that owner's JavaScript callbacks in one native frame, including synchronous layout and error handling, not total CPU usage or display FPS. Owner-frame intervals can include intentional idle gaps. Keep native probe intervals and world render duration separate. The 16.7 ms reference is diagnostic, not a blocking budget. Multiple callbacks are candidates for investigation, not proof of redundant work. Compare identical scenarios and report dropped sample counts.
