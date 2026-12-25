# Youth Soccer FAQ Bot（少年サッカーチーム向け AI 質問チャット＆管理者コンソール）

地域の少年サッカーチーム向けに開発・本番稼働している、**Cloudflare Workers AI + Google Apps Script（GAS）+ Google スプレッドシート**構成の AI FAQ チャットボットおよびスマホ向け FAQ 管理者コンソールの公開版リポジトリです。

> **公開版について**  
> 本リポジトリはポートフォリオ公開用に、実運用の団体名・地域名・外部 URL・固有 ID・メールアドレス等をすべて架空のチーム名（`Sample FC`）およびダミー値へサニタイズしたものです。

---

## 開発の背景

ITインフラ系エンジニアとして普段はインフラ領域を中心に担当していますが、専門外だった Web アプリケーション開発に複数の生成 AI（Gemini / ChatGPT / Claude 等）を活用し、要件定義・アーキテクチャ設計・実装・自動テスト・本番運用まで一貫して構築しました。  
ボランティアで関わっている地域スポーツチームにおいて、「保護者からの定型的な問い合わせ対応」「FAQ 更新の手間」「維持費ゼロ（無料枠のみ）の制約」という運営課題を解決することが目的です。  
サーバーレス無料枠構成でありながら、インフラ実務の目線から多層ガードレール・個人情報の自動マスキング・TOTP/メール OTP 二要素認証・履歴退避付き2シート同期といったセキュリティ・運用設計を重視して作り込んでいます。

---

## 主な特徴

- **完全無料枠運用を前提としたサーバーレス設計**
  - Cloudflare Workers（無料枠）＋ Workers AI（`@cf/google/gemma-4-26b-a4b-it`）＋ Google Apps Script ＋ Google スプレッドシートのみで完結。
  - Workers KV や外部 DB を使わず、ルールベース即レス・インメモリキャッシュ・2段階文脈検索によって AI ニューロン消費を抑制。
- **既存ホームページへ1行で組み込める Shadow DOM ウィジェット（`/widget.js`）**
  - ホスト側 CSS と干渉せず、クロスオリジン iframe 特有のモバイルブラウザ固まりを回避。
  - 外部のお問い合わせボタンからフォームを直接起動できる連携口（グローバル関数・カスタムイベント・`data-*` 属性）を提供。
- **多層ガードレールとプライバシー保護**
  - 危機的相談の検知・公的窓口案内、プロンプトインジェクション遮断、範囲外トピックの切り分け、選手・スタッフの個人情報保護をルールベース＋システムプロンプトの二段構えで実装。
  - チャットログ送信前にメールアドレス・電話番号・郵便番号等を自動マスキング（`logger.js`）。
  - 体験・見学申込フォーム（5ステップウィザード＋ハニーポット＋所要時間検証）は AI・ログマスキングを通さず専用 GAS へ直接転送。
- **スマホ片手操作前提の FAQ 管理者コンソール（`/admin`）**
  - Web Crypto API のみで実装した **RFC 6238 TOTP（6桁認証アプリ）**＋**代替メール OTP**＋**HMAC-SHA256 署名付き HttpOnly セッション Cookie**＋**CSRF / 同一オリジン検証**＋**連続失敗レート制限**。
  - 原本スプレッドシート（内部メモ列含む）と公開用スプレッドシート（A〜D 列のみ）の排他制御・楽観ロック・履歴先行退避付き同時同期。

---

## アーキテクチャ概要

```text
[チーム公式HP] ──(Shadow DOM Widget /widget.js)──▶ [Cloudflare Workers]
                                                       ├── GET  /             チャットUI
                                                       ├── GET  /widget.js    埋め込みウィジェット
                                                       ├── GET  /api/faqs     FAQ一覧（1時間キャッシュ）
                                                       ├── POST /api/ask      2段階文脈検索 + Workers AI
                                                       ├── POST /api/trial    5ステップ体験申込転送
                                                       └── GET  /admin        FAQ管理者コンソール
                                                           └── /api/admin/*   TOTP / メールOTP認証 + 管理API
                                                                 │
                     ┌───────────────────────────────────────────┴────────────────────────────┐
                     ▼                                                                        ▼
        [ログ・体験申込専用 GAS]                                                   [独立裏方 管理専用 GAS]
         - chat_logs（マスク済ログ記録）                                             - Bot用データ（原本）読み書き
         - trial_requests（申込記録・自動返信メール）                                 - FAQ公開用（A〜D列のみ）同時同期
         - 60日経過行の自動削除（日次トリガー）                                       - faq_edit_history 履歴先行退避
                                                                                    - 代替認証 OTP メール送信
```

---

## ディレクトリ構成

| パス | 役割 |
| :--- | :--- |
| `worker.js` | Cloudflare Workers エントリポイント・API ルーティング・体験申込バリデーション |
| `ai.js` | Workers AI 呼び出し、システムプロンプト、危機相談・インジェクション・範囲外判定、ルールベース即レス |
| `faq.js` | Google スプレッドシート公開 CSV 読み込み、1時間インメモリキャッシュ、2段階文脈 FAQ 検索 |
| `logger.js` | 個人情報マスキング（メール・電話・郵便番号等）、匿名セッション ID 管理、非同期ログ送信 |
| `adminAuth.js` | 定数時間比較、RFC 6238 TOTP、署名付きセッション Cookie、メール OTP、レート制限、CSRF 検証 |
| `adminApi.js` | `/api/admin/*` ルーティング、独立裏方 GAS 連携、更新時の FAQ キャッシュ即時リフレッシュ |
| `config.js` / `utils.js` | 外部エンドポイント設定、CORS 許可オリジン制御、JST 日付・テキスト正規化 |
| `ui/` | チャット UI・Shadow DOM ウィジェット・5ステップ体験申込ウィザード・スケジュール表示・管理者 UI |
| `gas-admin/` | 独立裏方管理 GAS（`Code.gs`, `appsscript.json`） |
| `gas-log-trial/` | チャットログ＆体験申込バックエンド GAS（`code.js`, `appsscript.json`） |
| `docs/` | 管理者コンソール設計書（`admin_design.md`）・セットアップ手順書（`admin_setup_guide.md`） |
| `tests/` | Node.js 標準テストランナー（`node:test`）による自動テスト（8ファイル） |

---

## テストの実行方法

外部テストフレームワークに依存せず、Node.js（v20 以降推奨）の標準テストランナーのみで全件実行できます。

```bash
npm test
# または
node --test tests/*.test.mjs
```

---

## セットアップ概要

1. **設定値の置き換え**
   - `config.js`・`utils.js`・`ui/widget.js`・`wrangler.jsonc` のプレースホルダー URL をご自身の環境に合わせて設定します。
   - `.dev.vars.example` を参考に、Cloudflare Workers Secrets（`npx wrangler secret put ...`）を登録します。
2. **GAS のデプロイ**
   - `gas-log-trial/code.js` および `gas-admin/Code.gs` をそれぞれ Google Apps Script にデプロイし、スクリプトプロパティを設定します。
   - 詳細は [`docs/admin_setup_guide.md`](./docs/admin_setup_guide.md) および [`docs/admin_design.md`](./docs/admin_design.md) を参照してください。
3. **Cloudflare Workers へのデプロイ**
   ```bash
   npm install
   npx wrangler deploy
   ```
