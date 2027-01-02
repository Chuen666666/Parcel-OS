# 參與 Parcel OS 開發

繁體中文 · [English](../CONTRIBUTING.md)

歡迎回報問題、提交修正、協助翻譯，或提供購物通知的公開資料與去識別化範例。專案範圍與路線圖請見 [README](../README.md)。

## 回報問題

先查看[現有 Issue](https://github.com/Chuen666666/Parcel-OS/issues)，再[開啟新 Issue](https://github.com/Chuen666666/Parcel-OS/issues/new)。請附上重現步驟、預期與實際結果，以及使用的瀏覽器和裝置。回報通知解析問題時，請附上平台、通知管道及合成或去識別化的範例。

公開 Issue、PR 和截圖前，請移除姓名、聯絡方式、地址、取件碼、憑證，以及真實的訂單和物流編號。若範例要呈現兩則通知如何對到同一筆訂單，可用一致的假編號代替。

## 本機開發

Fork 這個 repository 並建立分支。請使用 Node.js 24 LTS 和 pnpm 11.25.0，專案也支援 Node.js 26 LTS。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

開啟[本機包裹總覽](http://localhost:3000/parcels)，用合成通知測試貼上匯入，資料可暫存在瀏覽器。若要開發雲端整合，將 [`.env.example`](../.env.example) 複製為 `.env.local`，填入測試專案的憑證。

| 路徑                   | 用途                                        |
| ---------------------- | ------------------------------------------- |
| `site/`                | 首頁、包裹總覽、瀏覽器端通知解析和 PWA 資源 |
| `app/` 與 `server/`    | Next.js 路由及共用的 API 和 Worker 實作     |
| `supabase/migrations/` | PostgreSQL 結構與遷移紀錄                   |
| `tests/`               | API、資料庫遷移和通知比對測試               |
| `docs/`                | 繁中和英文公開文件                          |

## 送出 Pull Request

1. 依改動目的拆分 commit。功能開發期間先更新繁中公開文件，英文版在里程碑版本統一整理。改動介面文案時，一併更新 `site/i18n.js` 的英文對應文字，並檢查兩種語言。儲存資料和 API 欄位值維持原有格式。
2. 執行格式、型別檢查和測試。程式碼使用 Oxlint，網站的 HTML 和 CSS 使用 Nu HTML Checker 驗證。Nu 檢查器需要 Java。`site/app.js` 和 `site/cloud.js` 共用瀏覽器作用域，檢查跨檔變數時請合併執行 lint。

   ```sh
   pnpm format:check
   pnpm typecheck
   pnpm test
   npm exec --yes --package=oxlint@1.100.0 -- oxlint app server site tests vite.config.ts cloudflare.config.ts
   npm exec --yes --package=vnu-jar@27.1.1 -- vnu --also-check-css --errors-only site/index.html site/parcels/index.html site/styles.css site/landing.css
   ```

3. 把分支推到自己的 fork，再[開啟 Pull Request](https://github.com/Chuen666666/Parcel-OS/compare) 指向 `main`。說明改動、已執行的檢查，並連結相關 Issue。

工程決策與驗證方式請見 [AGENTS.md](../AGENTS.md)。
