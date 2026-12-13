# PIE — Evidence Foundation / Private Store / Source Adapters

[Implementation specification](../docs/observatory/implementation-spec.md)

## 実装範囲

M1: 共通契約、帰属・改訂ID・重複判定・取得状態の管理。
M2: ローカルの暗号化ストア（AES-256-GCM、単一writer、アトミック更新）。
M3: 全8ソースインスタンスに対応する取得・インポートAdapter。範囲は後述。
実データの運用開始はローカル環境での設定と初回実行が必要。

## CI / synthetic tests

```sh
node pie/core/privacy-guard.mjs
node --test tests/pie-evidence.test.mjs tests/pie-private-store.test.mjs tests/pie-source-adapters.test.mjs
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

## 次の開発

非公開実環境での初回同期・再実行・復元確認。次いで他の情報源、Evidenceに基づく
Interest Graph、Context / Dividual仮説、Temporal Profile、Feedbackへ進む。
公開CIには非公開データも秘密鍵も渡さない。公開リポジトリのguardは限定的な
パス・認証情報パターン検査であり、包括的なDLPではない。
