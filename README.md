# Parcel OS

[![CI 與部署](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml)
[![MIT 授權](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

繁體中文 · [English](README.en.md)

Parcel OS 是為台灣跨平台購物設計的訂單與包裹管理工具。把分散在商城、品牌官網和獨立店家的通知集中起來，從手機或電腦查看出貨、超商取件和付款進度。

[正式站](https://parcel.chuen666666.com/) · [包裹總覽](https://parcel.chuen666666.com/parcels/) · [使用說明](https://parcel.chuen666666.com/?view=about) · [回報 Issue](https://github.com/Chuen666666/Parcel-OS/issues/new)

使用 Google 登入後會進入個人的包裹總覽，另行授權 Gmail 唯讀存取即可定期擷取購物通知。簡訊、App 或 LINE 通知也能整段貼上，預覽並核對擷取結果後儲存；比對到既有包裹時會更新進度。未登入或雲端尚未啟用時，紀錄可留在瀏覽器。

## 專案文件

- [台灣網購平台通知管道](docs/merchant-notifications.md) · [English](docs/merchant-notifications.en.md)
- [貢獻指南](docs/contributing.zh-TW.md) · [English](CONTRIBUTING.md)
- [工程決策與驗證指引](AGENTS.md)（英文）

## 第一版範圍

- 使用者登入後，可在響應式網頁與 PWA 查看同一份雲端訂單。包裹清單顯示待取件、配送中、已送達或已取件，詳情可查付款方式與通知來源。
- 以 Firebase Authentication 的 Google 登入識別使用者。讀取 Gmail 另走使用者明確同意的唯讀授權流程。
- 經使用者授權後，以唯讀方式定期同步 Gmail。先選有足夠郵件樣本的商家與格式驗證，例如蝦皮台灣、momo、PChome、博客來或獨立商店。
- 可在網頁上貼上訂單郵件、簡訊或其他來源的文字，先看擷取摘要，有需要再展開欄位編輯。
- 先用規則區分交易與行銷通知，再依訂單或物流編號配對。證據不足的事件保留待確認，重複匯入不會重複建單，舊通知也不能覆蓋較新的已驗證狀態。
- 訂單、包裹和付款各自記錄。一筆訂單可分批出貨，包裹到店與貨到付款是否完成是兩個獨立狀態。

第一階段驗收包含從通知建單、以後續通知更新原包裹、跨裝置查看及追溯來源。用近期實際訂單評估 Gmail 覆蓋率，再看欄位正確率、誤配、重複建單與同步延遲。優先降低誤更新，再提高自動化覆蓋率。

## 產品方向

| 階段       | 內容                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 核心流程   | Gmail 唯讀同步、文字匯入、登入、雲端清單與待確認通知。                                                                       |
| 下一版輸入 | 支援貼上剪貼簿圖片或上傳通知截圖，辨識簡訊、App 或 LINE 畫面中的文字，沿用現有核對與比對流程。手機分享入口依平台支援再評估。 |
| 商家辨識   | 支援未知商家的通用解析、繁中／簡中／英文通知、具版本與樣本的商家規則，以及人工更正。                                         |
| 物流與付款 | 擴充超商及宅配承運商、取件提醒、分批出貨、貨到付款、取消、退貨和退款。查件優先使用官方或授權介面，也可提供官方查件連結。     |
| 通知來源   | 按實際效益評估 Outlook、Android 授權通知與使用者設定的 iOS 捷徑。iOS 簡訊和其他 App 通知以使用者貼上文字為入口。             |
| 雙語文件   | 維護繁中與英文 README、貢獻指南及平台通知對照表，新增重要的使用或部署文件時同步兩個版本。                                    |
| 網站語言   | 規劃首頁、包裹總覽及操作提示的繁中／英文切換。預設繁中，並保留使用者的語言選擇。                                             |
| 其他介面   | 視需求評估原生 App、推播、LINE、Discord 和家庭共享。                                                                         |

瀏覽器擴充功能與 iOS 分享擴充功能不在開發範圍。AI 預設關閉，日後若啟用，只提供結構化欄位建議，狀態更新仍須通過規則驗證。

應用以 Next.js、TypeScript 和 Supabase PostgreSQL 提供整合流程。Next.js 開發伺服器和 Cloudflare Worker 共用 API、包裹介面及資料模型。Worker 驗證 Firebase ID token 後，以服務端憑證存取 PostgreSQL。RLS 保護資料表，瀏覽器只使用 Parcel OS API。

## 本機開發

本機與 CI 預設用 Node.js 24 LTS，也支援 Node.js 26 LTS。套件管理使用 pnpm 11.25.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm format:check
pnpm typecheck
pnpm test
```

開啟[本機首頁](http://localhost:3000/)或[包裹總覽](http://localhost:3000/parcels)即可查看頁面與 API。單獨預覽靜態介面時，可用 `python -m http.server 4173 --bind 127.0.0.1 --directory site`。可用 `pnpm format` 套用格式。Git、EditorConfig 與 Prettier 均採用 LF 換行。

啟用 Supabase 與 Gmail 整合時，將 [`.env.example`](.env.example) 複製為 `.env.local` 再填入本機設定。真實郵件只會在同步期間處理。測試使用合成或去識別化的樣本。

Google 登入由專用 Firebase 專案 `parcel-os-chuen666666` 提供，授權網域包含 `parcel.chuen666666.com` 與 `localhost`。[`site/firebase-config.js`](site/firebase-config.js) 僅存放 Firebase Web App 的公開設定。更換專案時，請啟用 Google 提供者並更新已授權網域。[Firebase Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)

## 部署

Cloudflare 的 `parcel-os` Worker 使用 [parcel.chuen666666.com](https://parcel.chuen666666.com/)。GitHub Actions 在 PR 與推送時驗證格式、型別、PostgreSQL 遷移與 Worker 套件。通過後，`main` 的推送使用同一個已驗證套件部署。需在 repo 的 Actions secrets 設定僅限此 Worker 的 `CLOUDFLARE_API_TOKEN`，部署流程也可從 GitHub 手動重跑。

### 正式站整合

1. 在 Parcel OS 的 Supabase 專案依序套用[資料庫遷移](supabase/migrations)。將 `SUPABASE_URL` 與伺服器專用 `SUPABASE_SECRET_KEY` 設為 Cloudflare Worker 的執行環境設定。
2. 在 Google Cloud 啟用 Gmail API 並建立 Gmail 專用的 Web OAuth client。正式回呼網址為 `https://parcel.chuen666666.com/api/gmail/callback`，本機可另加 `http://localhost:3000/api/gmail/callback`。授權範圍為 `gmail.readonly`。
3. 將 `GMAIL_CLIENT_ID`、`GMAIL_CLIENT_SECRET` 與 Base64 編碼的 32 位元組隨機 `GMAIL_TOKEN_KEY` 設為 Worker 執行環境密鑰。此金鑰保護 Gmail refresh token，正式環境重新部署時須保留同一把金鑰。
4. 查看 [整合狀態](https://parcel.chuen666666.com/api/status)。服務設定完成後，再從網站登入並授權 Gmail。Cloudflare 每 15 分鐘輪詢一個連線，使用者也可手動同步。

Gmail 初次同步擷取最近 14 天內最多十封符合查詢的通知，後續使用 Gmail history 游標。只有支援商家、符合交易條件且可擷取識別碼的純文字內容會進待確認清單；目前需使用者核對後建單。同步會保存必要的結構化欄位與來源識別碼，撤銷 Gmail 授權時清除該連線的通知紀錄。Google 外部測試模式的 Gmail 授權通常每七天需重新授權；開放公開使用前須處理適用的 OAuth 驗證與資料政策。

## 授權

Parcel OS 採用 [MIT License](LICENSE)。
