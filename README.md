# Parcel OS

[![CI 與部署](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml)
[![MIT 授權](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

繁體中文 · [English](README.en.md)

Parcel OS 是為台灣跨平台購物設計的訂單與包裹管理工具。把分散在商城、品牌官網和獨立店家的通知集中起來，從手機或電腦查看出貨、超商取件和付款進度。

[正式站](https://parcel.chuen666666.com/) · [包裹總覽](https://parcel.chuen666666.com/parcels/) · [使用說明](https://parcel.chuen666666.com/?view=about) · [回報 Issue](https://github.com/Chuen666666/Parcel-OS/issues/new)

使用 Google 登入後會進入個人的包裹總覽，另行授權 Gmail 唯讀存取即可定期擷取購物通知。簡訊、App 或 LINE 通知也能整段貼上文字，或貼上、選取截圖以辨識文字。核對擷取結果後再儲存，比對到既有包裹時會更新進度。未登入或雲端尚未啟用時，紀錄可留在瀏覽器。

## 專案文件

- [台灣網購平台通知管道](docs/merchant-notifications.md) · [English](docs/merchant-notifications.en.md)
- [貢獻指南](docs/contributing.zh-TW.md) · [English](CONTRIBUTING.md)
- [工程決策與驗證指引](AGENTS.md)（英文）

## 第一版範圍

- 使用者登入後，可在響應式網頁與 PWA 查看同一份雲端訂單。包裹清單顯示待取件、配送中、已送達或已取件，詳情可查付款方式與通知來源。
- 以 Firebase Authentication 的 Google 登入識別使用者。讀取 Gmail 另走使用者明確同意的唯讀授權流程。
- 經使用者授權後，以唯讀方式定期同步 Gmail。先選有足夠郵件樣本的商家與格式驗證，例如蝦皮台灣、momo、PChome、博客來或獨立商店。
- 可貼上通知文字，或貼上、選取 PNG、JPEG、WebP 截圖。截圖在瀏覽器端辨識成可編輯文字。核對文字後再看包裹摘要，有需要可展開欄位編輯。
- 先用規則區分交易與行銷通知，再依訂單或物流編號配對。證據不足的事件保留待確認，重複匯入不會重複建單，舊通知也不能覆蓋較新的已驗證狀態。
- 訂單、包裹和付款各自記錄。一筆訂單可分批出貨，包裹到店與貨到付款是否完成是兩個獨立狀態。

第一階段驗收包含從通知建單、以後續通知更新原包裹、跨裝置查看及追溯來源。用近期實際訂單評估 Gmail 覆蓋率，再看欄位正確率、誤配、重複建單與同步延遲。優先降低誤更新，再提高自動化覆蓋率。

## 產品方向

| 階段       | 內容                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| 核心流程   | Gmail 唯讀同步、文字匯入、登入、雲端清單與待確認通知。                                                                   |
| 截圖匯入   | 瀏覽器端辨識繁中與英文截圖，沿用文字核對、包裹比對及分批出貨流程。下一步用手機上的去識別化樣本驗證。                     |
| 商家辨識   | 支援未知商家的通用解析、繁中／簡中／英文通知、具版本與樣本的商家規則，以及人工更正。                                     |
| 物流與付款 | 擴充超商及宅配承運商、取件提醒、分批出貨、貨到付款、取消、退貨和退款。查件優先使用官方或授權介面，也可提供官方查件連結。 |
| 通知來源   | 按實際效益評估 Outlook、Android 授權通知與使用者設定的 iOS 捷徑。iOS 簡訊和其他 App 通知以使用者貼上文字為入口。         |
| 雙語文件   | 功能開發期間先更新繁中公開文件，英文版在里程碑版本統一整理。                                                             |
| 網站語言   | 核心流程穩定後，再做首頁、包裹總覽及操作提示的繁中／英文切換。                                                           |
| 其他介面   | 視需求評估原生 App、推播、LINE、Discord 和家庭共享。                                                                     |

瀏覽器擴充功能與 iOS 分享擴充功能不在開發範圍。AI 預設關閉，日後若啟用，只提供結構化欄位建議，狀態更新仍須通過規則驗證。

下一階段先用 iOS、Android 的去識別化截圖檢查商家、單號及配送狀態的辨識表現，再用實際通知樣本補足高頻商家的比對規則。等匯入和核對流程穩定後，再評估能減少操作的手機分享方式。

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

開發與建置指令會從鎖定的套件準備截圖辨識資源。若直接啟動靜態預覽，先執行 `pnpm prepare:ocr` 即可測試截圖匯入。辨識引擎與模型由同站提供，只在選取或貼上圖片時載入，圖片留在瀏覽器。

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

截圖辨識使用 [Tesseract.js](https://github.com/naptha/tesseract.js)、[Tesseract.js-core](https://github.com/naptha/tesseract.js-core) 及 [Tesseract 語言資料](https://github.com/tesseract-ocr/tessdata_best)。相關授權隨辨識資源提供。 [OCR 授權](https://parcel.chuen666666.com/ocr-assets/LICENSE-Tesseract.txt)
