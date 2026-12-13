# vivia Observatory Documentation

vivia Observatoryの設計・実装・運用ドキュメント。

## Primary document

- [全体設計（architecture.md）](./architecture.md)
- [Personal Intellectual Ecosystem 実装仕様（implementation-spec.md）](./implementation-spec.md)

- [分人形成エンジン M8 実装計画](./pie-formation-plan.md)

## Implementation figures

| Fig | 内容 |
|---|---|
| [06](./figures/06-pie-architecture.svg) | PIEのコンポーネント構成 |
| [07](./figures/07-evidence-graph.svg) | Evidence・Signal・Profile Assertionの分離 |
| [08](./figures/08-temporal-lifecycle.svg) | 関心・分人の時間的ライフサイクル |
| [09](./figures/09-ingestion-pipeline.svg) | マルチソース取得・推論パイプライン |

## Figures

| Fig | 内容 |
|---|---|
| [01](./figures/01-system-architecture.svg) | 全体アーキテクチャ |
| [02](./figures/02-knowledge-gardener.svg) | Knowledge Gardenerの候補抽出・意味評価 |
| [03](./figures/03-knowledge-resonance.svg) | Knowledge Resonance |
| [04](./figures/04-publication-pipeline.svg) | 採用からScrapbox保存確認まで |
| [05](./figures/05-publication-state.svg) | Publicationの状態遷移・異常停止 |

## Maintenance

設計書は実装済みの事実と今後の計画を区別して更新する。コード・データ形式・定期実行・実ページの状態を変更した場合は、本書の該当箇所と図を同じ変更で更新する。
