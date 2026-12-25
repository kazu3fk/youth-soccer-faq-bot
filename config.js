export const CONFIG = {
  // Google スプレッドシートの「ウェブに公開（CSV）」URL を設定してください
  FAQ_CSV_URL: "https://docs.google.com/spreadsheets/d/e/YOUR_PUBLISHED_SHEET_ID/pub?gid=100000001&single=true&output=csv",
  SYNONYMS_CSV_URL: "https://docs.google.com/spreadsheets/d/e/YOUR_PUBLISHED_SHEET_ID/pub?gid=100000002&single=true&output=csv",
  // スケジュール表示用 GAS のウェブアプリ URL
  SCHEDULE_GAS_URL: "https://script.google.com/macros/s/YOUR_SCHEDULE_GAS_DEPLOYMENT_ID/exec",
  // チーム公式ホームページ各種 URL（運用環境に合わせて設定してください）
  CONTACT_URL: "https://example.com/contact/",
  SCHEDULE_URL: "https://example.com/schedule/",
  MATCH_RESULTS_URL: "https://example.com/match-results/",
  STAFF_URL: "https://example.com/about/staff/",
  CITY_FA_URL: "https://example.com/city-fa/u12/",
  PREF_FA_URL: "https://example.com/pref-fa/u12/",
  WE_LEAGUE_STANDINGS_URL: "https://weleague.jp/standings/",
  PRIVACY_POLICY_URL: "https://example.com/privacy/",
  SECURITY_GUIDE_URL: "https://drive.google.com/file/d/YOUR_SECURITY_GUIDE_FILE_ID/view?usp=drivesdk",
  HOME_URL: "https://example.com/",
  AI_MODEL: "@cf/google/gemma-4-26b-a4b-it",
  CACHE_TTL_MS: 60 * 60 * 1000, // 1時間キャッシュ
};
