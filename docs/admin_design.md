# Sample FC AI質問チャット FAQ管理者UI（`/admin`）＋ 独立裏方GAS 設計書

## 1. 概要・設計方針
本機能は、既存の Cloudflare Workers（`youth-soccer-faq-bot`・バンドルなし個別 ESModule 構成）に、スマートフォンから安全に FAQ・類義語を管理し、直近の質問ログを確認して FAQ 品質を改善できる管理者コンソール（`/admin`）を追加するものです。

### スコープ外の制約（厳守事項）
- **Workers AI（`env.AI`）は一切使用しない**：無料ニューロン枠を本番チャット専用に温存するため、ログ分析や改善提案の自動生成は行いません（ルールベースの要チェック絞り込み＋外部AI分析用ワンタップコピーで代替）。
- **体験申込シート（個人情報）へは一切アクセスしない**：ログブック内では `chat_logs` シートのみを読み取り専用で参照し、`trial_requests` 等のシートにはコード上一切触れません。
- **追加の有料リソース不使用**：Workers KV・Durable Objects・外部SMS送信API等は使用せず、Cloudflare Workers 無料枠＋Google Apps Script 無料枠のみで完結します。

---

## 2. システム構成・ファイル一覧

### Cloudflare Workers 側（`youth-soccer-faq-bot/`）
`wrangler.jsonc` の `"no_bundle": true` / `globs: ["*.js", "ui/*.js"]` により、以下が個別 ESModule としてデプロイされます。

| ファイル | 役割 |
| :--- | :--- |
| `adminAuth.js` | パスフレーズ定数時間比較、RFC 6238 TOTP（Web Crypto API のみ）、署名付きセッション Cookie、メール OTP チャレンジ署名・検証、連続失敗レート制限、CSRF・同一オリジン検証 |
| `adminApi.js` | `/api/admin/*` ルーティング、独立裏方 GAS との共有トークン付き HTTPS 通信、更新成功時の FAQ キャッシュ即時リフレッシュ、セキュリティヘッダ付与 |
| `ui/adminPage.js` | スマホ操作前提のカード型管理 UI（HTML/CSS/クライアントJS、3タブ構成） |
| `worker.js` | `GET /admin` および `/api/admin/*` のルート振り分けを追加（既存の本番チャット・体験申込ルートは無変更） |
| `faq.js` | `invalidateFaqCache()` および `loadFaqData({ forceRefresh })` オプションを追加 |

### 独立裏方 GAS 側（`gas-admin/`）
| ファイル | 役割 |
| :--- | :--- |
| `gas-admin/Code.gs` | 共有シークレット検証、スプレッドシート読み書き・排他制御・楽観ロック・履歴退避・2シート同時同期、`chat_logs` 読み取り専用参照、代替認証 OTP メール送信 |
| `gas-admin/appsscript.json` | GAS マニフェスト（V8 ランタイム・Asia/Tokyo） |

### テスト・ドキュメント
| ファイル | 役割 |
| :--- | :--- |
| `tests/adminAuth.test.mjs` | `adminAuth.js` 単体テスト（RFC 6238 Appendix B テストベクタ含む） |
| `docs/admin_design.md` | 本設計書 |
| `docs/admin_setup_guide.md` | セットアップ・TOTP登録・デプロイ手順書 |

---

## 3. 対象スプレッドシート仕様と同期設計

1. **`Bot用データ`（原本・読み書き）**
   - `FAQ` シート（5列）：`カテゴリ`, `想定質問`, `回答`, `検索キーワード`, `確認メモ`
   - `synonyms` シート（2列）：`グループ名（メモ）`, `類義語リスト（カンマ区切り）`
   - `faq_edit_history` シート（初回自動作成・追記専用）：
     `操作日時（JST）`, `操作種別`（`CREATE` / `UPDATE` / `DELETE`）, `対象種別`（`FAQ` / `SYNONYM`）, `対象行番号`, `変更前JSON`, `変更後JSON`, `操作者`
2. **`SampleFC_FAQ公開用`（同時同期先・書き込み）**
   - `FAQ` シート：**A〜D 列の 4 列のみ同期**。同期時に `clearContents()` でシート全体をクリアしてから A〜D 列のみ一括書き込みすることで、E 列（`確認メモ`）等の内部情報が公開 CSV へ露出することを防止します。
   - `synonyms` シート：2 列すべてを全行同期。
3. **`SampleFC_チャットログ・体験申込管理（管理者限定）`（読み取り専用）**
   - **`chat_logs` シートのみ**参照し、末尾から直近 50 件を新しい順（降順）で取得します。
   - 列構成：`記録日時`, `種別`, `質問`, `回答`, `一致FAQ`, `連絡先案内あり`, `備考/JSON`
   - G 列（`備考/JSON`）は `JSON.parse()` で安全にパースして `hitCount`・`topScore`・`topCategory` を抽出します（非 JSON 文字列や空欄でもエラーにならないフォールバック実装）。

### 書き込み安全性
- **排他制御**：書き込みアクション（`save_faq` / `delete_faq` / `save_synonym` / `delete_synonym`）はすべて `LockService.getScriptLock()`（最大 15 秒待機）で直列化します。
- **楽観ロック**：編集・削除時は `rowNumber` と `expectedBefore`（変更前内容）を送信し、現在シートの内容と一致しない場合は更新を中止して HTTP 409（`conflict: true`）を返却します。
- **履歴先行退避**：本体シートの更新・削除を行う前に `faq_edit_history` へ変更前・変更後 JSON を追記し `SpreadsheetApp.flush()` を実行します。履歴追記に失敗した場合は本体シートを更新しません。

---

## 4. 認証・セキュリティ設計

### 認証方式
1. **メイン認証**：`ADMIN_PASSPHRASE` ＋ `ADMIN_TOTP_SECRET`（RFC 6238 / HMAC-SHA1 / 6桁 / 30秒 / ±1ステップ許容）。
   - `ADMIN_TOTP_SECRET` が未設定の場合のみ、パスフレーズ単体でログイン可能なスイッチ式です。
2. **代替認証（メール OTP）**：
   - パスフレーズ ＋ メールアドレスを入力 → Worker 側 `ADMIN_ALLOWED_EMAILS` で判定し、一致時のみ 6 桁 OTP を生成して独立裏方 GAS（`send_otp_email`）へ送信依頼。
   - 独立裏方 GAS 側でもスクリプトプロパティ `ALLOWED_OTP_EMAILS` で送信先を二重チェック。
   - 未登録メールアドレスでも画面レスポンスは同一メッセージとし、登録有無を推測させません。
   - OTP は有効期限 5 分・使い捨て・HMAC-SHA256 署名付き `HttpOnly` 一時 Cookie（`samplefc_admin_otp`）で検証します。

### セッション・防御策
- **セッション Cookie（`samplefc_admin_session`）**：`HttpOnly; Secure; SameSite=Strict; Path=/`
  - 有効期限：通常 **12時間** ／ 「ログイン状態を保持する」ON 時は **7日間**。
  - 有効期限を変更する場合は `adminAuth.js` 冒頭の `SESSION_TTL_SECONDS` / `SESSION_REMEMBER_TTL_SECONDS` を変更してください。
- **定数時間比較**：パスフレーズ・TOTP・HMAC 署名・ホワイトリスト比較すべてに定数時間比較を使用。
- **CSRF・同一オリジン検証**：`/api/admin/*` への状態変更リクエストは `Origin`（または `Referer`）の同一オリジン一致とカスタムヘッダ `X-Admin-Requested-With: fetch` を必須検証し、CORS ヘッダは付与しません（`OPTIONS` は 405 拒否）。
- **セキュリティヘッダ**：`/admin` および `/api/admin/*` に `Cache-Control: no-store`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` を付与。

---

## 5. 無料構成に伴う設計前提（保守向け注意事項）

1. **レート制限およびメール OTP 使用済み nonce のインメモリ管理（ベストエフォート）**
   - Workers KV 等の外部ステートストアを使用しない無料構成のため、以下の2点は **同一 Worker Isolate 内のインメモリ（`Map`）で管理（ベストエフォート）** となります。
     - 連続認証失敗時のレート制限（IP 単位で 5 回失敗時に 15 分ロック）
     - メール OTP の使用済み `nonce` リプレイ防止リスト
   - Cloudflare Workers の特性上、Isolate の再起動や別エッジロケーション（PoP）へのルーティング時にはメモリ状態が引き継がれません。
   - 緩和策として、メール OTP は「有効期限 5 分」「検証成功時の `samplefc_admin_otp` Cookie 即時削除」「パスフレーズ事前検証＋GAS 側ホワイトリスト二重チェック」を組み合わせています。将来的に厳密なグローバル制限が必要になった場合は、Workers KV または Cloudflare WAF Rate Limiting ルールの併用を検討してください。

2. **FAQ 更新後の本番チャット反映タイミング**
   - 管理画面からの保存・削除成功時、`adminApi.js` は同一 Isolate の `memoryCache` を即時クリア（`invalidateFaqCache()`）し、キャッシュ回避パラメータ付きで `loadFaqData({ forceRefresh: true })` を実行します。
   - ただし、Google Sheets の「ウェブに公開」CSV 自体に Google 側の反映遅延（通常数十秒〜数分）が生じる場合があり、また他エッジノードの Worker Isolate に残るインメモリキャッシュは最大 1 時間（`CONFIG.CACHE_TTL_MS`）保持される場合があります。
