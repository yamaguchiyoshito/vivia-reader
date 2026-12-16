# Publication Manager

採用済み記事だけを approved.json に登録する。公開を意図した本文・Fig・記事タイトルのみを格納し、棄却・保留・個人の評価履歴・認証情報は保存しない。

`node --test tests/publication-manager.test.mjs` / `node scripts/publication-manager.mjs` で照合する。毎日20:41 JSTのActionsは公開Cosense APIと固定コミットのFigを読み取り、ledger.jsonに状態を保存する。書き込みはGitHub上の台帳のみ。Cosenseへの投稿は行わない。

READY は投稿可能候補（編集権限は未確認）、MISSING_TARGET は追記先がない、TITLE_EXISTS は既存ページとの衝突、POSSIBLE_PRIOR は過去の手動転記の可能性、CONFLICT はマーカーの重複・部分転記、UNKNOWN は取得不能、VERIFIED は本文とFig URLとマーカーの照合済みを表す。VERIFIEDでも画像の実描画は別途確認が必要。以前にVERIFIEDだった場合は再投稿しない。

次の段階では本人のログイン済みブラウザを使う書き込みアダプターを接続する。投稿直前の再照合、単一実行、タイムアウト後の再取得、既存本文の保持を必須とする。cookieやSIDをリポジトリ・Actionsログ・チャットへ保存しない。現在は認証済み投稿アダプター未実装。手動転記済み候補は自動再投稿せず確認する。

台帳の永続化では照合に使用したコミットを固定し、承認済み入力・既存台帳・実装の競合があれば古い照合結果をmainへ保存しない。公開Cosenseへの書き込みは追加しない。

ループ評価から採用された記事は、`node scripts/loop-feedback.mjs --store-dir <リポジトリ外> register <Feedback ID> <manuscript.json> publication/approved.json` で追加できる。採用中のIDと本人の原稿だけを受け付け、`compile` と同じ検証を通す。判断履歴はここに保存しない。詳細は [gardener/README.md](../gardener/README.md)。
