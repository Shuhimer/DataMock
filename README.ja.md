# DataMock

[English](README.md) · [한국어](README.ko.md) · 日本語

DataMock は、ブラウザーでスキーマを設計し、合成テストデータを生成するローカルアプリです。ひとつの FastAPI プロセスが画面、REST API、ファイル生成を提供します。インストール後はオフラインで利用できます。

Employee は高速な `vector-v2` を使用します。従来のスキーマは `classic-v1` を維持します。同じボリュームで再起動すると、保存期間内の完了ファイルを再取得できます。

## Docker で起動する

Docker Desktop または Docker Engine と Compose を用意し、プロジェクトのルートで実行します。

```sh
docker compose up -d --build --wait
```

ブラウザーで **http://localhost:8000** を開きます。初回のビルドにはインターネット接続が必要です。停止には `docker compose down`、次回の起動には `docker compose up -d` を使います。オフラインの端末には `docker save` と `docker load` でイメージを転送できます。Linux/AMD64 のアーカイブがある場合は次の手順で起動できます。

```sh
docker load -i datamock-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8000:8000 data-mock-datamock
```

## 最初のデータセット

1. **製造 → 工程測定** を選びます。
2. **設定を編集** で行数、乱数シード、データのロケールを指定します。
3. 列名をクリックし、生成規則、分布、数式、欠損率を設定して **変更を適用** を選びます。
4. **データプレビュー** でサンプルと分布を確認します。
5. **生成とエクスポート** で形式を選び、**ファイルを生成**、**ファイルをダウンロード** の順にクリックします。
6. **スキーマを保存** で設定を JSON ファイルに保存し、**スキーマを読み込む** で再利用できます。

画面は英語、韓国語、日本語に対応します。初回はブラウザーの優先言語を使用し、対応する言語がない場合は英語で表示します。右上で選んだ言語は次回も使われます。氏名や住所を生成する言語は **データのロケール** で別に設定します。

## 主な機能

25 種類のデータ型、11 種類の確率分布、16 種類のテンプレート、列間の計算式を利用できます。欠損値、外れ値、重複行の生成、一意性の検証、行のシャッフルに対応します。最大 1,000 行のプレビューと 5 種類のチャートで分布を確認できます。CSV、TSV、JSON、JSON Lines、Parquet、XLSX に出力できます。

## 開発と設定

Python 3.12 以降、Node.js 24、npm を使用します。

```sh
python scripts/harness.py bootstrap
python scripts/harness.py doctor
python scripts/harness.py check full
python scripts/harness.py smoke
python scripts/harness.py serve
```

`.env.example` を `.env` にコピーするとポート、最大行数、同時ジョブ数、保存時間を変更できます。既定値はローカルポート 8000、1,000 万行、2 ジョブ、3,600 秒です。API ドキュメントは `/docs`、スキーマ定義は `/api/v1/schema` にあります。

[ユーザーガイド](docs/ja/user-guide.md) · [開発ガイド（英語）](docs/development.md) · [ベンチマーク（英語）](docs/benchmark.md)

## AI アシスタントと MCP

OpenAI 互換モデルを設定すると、自然言語でスキーマの変更を依頼し、サンプルを確認して適用できます。外部クライアントはトークンを使って `/api/mcp` に接続し、プレビューやファイル生成を実行できます。[接続設定とツール一覧（英語）](docs/integrations.md)

## 社内向けのデプロイ

社内の Python エントリーポイントから SSO、組織ディレクトリ、ワークスペース DB を接続できます。公開イメージとフロントエンドをそのまま利用できます。 [社内向けのデプロイ](docs/private-deployment.md)
