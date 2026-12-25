# Sample FC FAQ管理画面（`/admin`）セットアップ・運用手順書

本手順書では、独立裏方 GAS のデプロイ、TOTP シークレット生成および Authenticator 登録、Cloudflare Workers Secrets 登録から動作確認までの手順を記載します。

---

## 1. 必要なシークレット・値の事前生成

ローカル端末（Node.js）で以下のランダム値を生成し、パスワードマネージャー等へ安全に控えてください（Git リポジトリへは絶対に保存しないこと）。

### (1) 各種シークレット文字列の生成
```bash
# 1) ADMIN_SESSION_SECRET（セッション＆OTP署名鍵：64文字hex）
node -e 'console.log("ADMIN_SESSION_SECRET=" + require("crypto").randomBytes(32).toString("hex"))'

# 2) ADMIN_GAS_SECRET（Worker〜独立GAS間の共有トークン：64文字hex）
node -e 'console.log("ADMIN_GAS_SECRET=" + require("crypto").randomBytes(32).toString("hex"))'
```
あわせて、管理者が覚えられる強固な `ADMIN_PASSPHRASE`（例：16文字以上の英数字記号混在）を決めておきます。

### (2) TOTP シークレット（Base32）の生成と Authenticator 登録
RFC 6238 準拠（HMAC-SHA1 / 6桁 / 30秒）の 20 バイト（Base32 32文字）シークレットを生成します。

```bash
node -e '
const crypto = require("crypto");
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const bytes = crypto.randomBytes(20);
let bits = 0, val = 0, b32 = "";
for (const b of bytes) {
  val = (val << 8) | b;
  bits += 8;
  while (bits >= 5) {
    b32 += alphabet[(val >>> (bits - 5)) & 31];
    bits -= 5;
  }
}
if (bits > 0) b32 += alphabet[(val << (5 - bits)) & 31];
const uri = `otpauth://totp/SampleFC-FAQ:admin?secret=${b32}&issuer=SampleFC-FAQ&algorithm=SHA1&digits=6&period=30`;
console.log("ADMIN_TOTP_SECRET=" + b32);
console.log("OTPAUTH_URI=" + uri);
'
```

#### Microsoft Authenticator / Google Authenticator への登録手順
1. スマホの **Google Authenticator** または **Microsoft Authenticator** を開く。
2. 右下の「＋」→「セットアップキーを入力（または手動で入力）」を選択する。
3. 以下を入力して保存する：
   - **アカウント名**：`Sample FC FAQ管理`
   - **キー（シークレット）**：上記で生成した `ADMIN_TOTP_SECRET`（32文字の英数字）
   - **キーの種類**：**時間ベース（Time-based / TOTP）**
4. 6桁の数字が 30 秒ごとに更新されることを確認する。
   - ※複数の管理者端末で共有する場合は、同じ `ADMIN_TOTP_SECRET` を各端末の Authenticator に登録します。
   - ※`ADMIN_TOTP_SECRET` を Cloudflare Workers に登録しない間は、パスフレーズ単体でログイン可能な状態になります（運用開始時は登録を強く推奨）。

---

## 2. 独立裏方 GAS のデプロイ手順

1. Google Apps Script（https://script.google.com/）を管理者 Google アカウントで開き、「新しいプロジェクト」を作成する（例：`SampleFC_FAQ管理裏方GAS`）。
2. リポジトリの `gas-admin/Code.gs` の内容を貼り付けて保存する。
3. プロジェクトの設定（歯車アイコン）→「スクリプト プロパティ」に以下の **5項目** を登録する：

| プロパティ名 | 設定する値 |
| :--- | :--- |
| `ADMIN_GAS_SECRET` | 手順 1-(1) で生成した共有トークン |
| `SOURCE_SPREADSHEET_ID` | `Bot用データ` のスプレッドシート ID（URL の `/d/` と `/edit` の間） |
| `PUBLIC_SPREADSHEET_ID` | `SampleFC_FAQ公開用` のスプレッドシート ID |
| `LOG_SPREADSHEET_ID` | `SampleFC_チャットログ・体験申込管理（管理者限定）` のスプレッドシート ID |
| `ALLOWED_OTP_EMAILS` | 代替メール認証を許可するメールアドレス（複数の場合はカンマ区切り） |

4. 右上「デプロイ」→「新しいデプロイ」を選択：
   - 種類：**ウェブアプリ**
   - 次のユーザーとして実行：**自分**（3つのスプレッドシートへのアクセス権およびメール送信権限を持つアカウント）
   - アクセスできるユーザー：**全員**（リクエスト内の `ADMIN_GAS_SECRET` で認証するため）
5. 初回デプロイ時に求められる権限（スプレッドシート読み書き・メール送信）を承認し、発行された **ウェブアプリ URL（`https://script.google.com/macros/s/.../exec`）** を控える。

---

## 3. Cloudflare Workers の Secrets 登録とデプロイ

プロジェクトルート（`<project-root>`）で以下のコマンドを実行し、シークレットを登録します（値はプロンプトから入力するためシェル履歴に残りません）。

```bash
npx wrangler secret put ADMIN_PASSPHRASE
npx wrangler secret put ADMIN_SESSION_SECRET
npx wrangler secret put ADMIN_TOTP_SECRET
npx wrangler secret put ADMIN_ALLOWED_EMAILS
npx wrangler secret put ADMIN_GAS_URL
npx wrangler secret put ADMIN_GAS_SECRET
```

- `ADMIN_ALLOWED_EMAILS` には GAS 側の `ALLOWED_OTP_EMAILS` と同じ許可メールアドレス一覧（カンマ区切り）を登録してください。
- Secrets 登録後、構成確認（ドライラン）と本番デプロイを実行します：

```bash
npx wrangler deploy --dry-run
npx wrangler deploy
```

---

## 4. 動作確認チェックリスト

1. **ログイン確認（TOTP）**
   - `https://youth-soccer-faq-bot.example.workers.dev/admin` をスマホで開く。
   - パスフレーズ＋Authenticator の 6 桁コードでログインできること。
   - 誤ったコードでエラーになること。
2. **代替メール認証確認**
   - 「認証アプリが無い方はこちら（メール認証）」からパスフレーズ＋登録済みメールアドレスで 6 桁コードが届き、ログインできること。
   - 未登録メールアドレスを入力しても登録有無が分からない同一メッセージが返ること。
3. **FAQ 編集・2シート同期・E列非露出確認**
   - FAQ を 1 件編集または追加して「保存して2シート同期」を実行。
   - `Bot用データ` の `FAQ` シート（A〜E列）および `faq_edit_history` シートに履歴が追記されていること。
   - `SampleFC_FAQ公開用` の `FAQ` シートに A〜D 列のみ同期され、E 列（`確認メモ`）が空であること。
4. **直近の質問タブ確認**
   - `chat_logs` の直近 50 件が新しい順に表示され、「要チェックのみ表示」「この質問からFAQを作成」「AI分析用にコピー」が動作すること。
5. **既存チャット機能の回帰確認**
   - `/`・`/widget.js`・`/api/ask`・`/api/faqs` が従来通り正常に動作すること。
