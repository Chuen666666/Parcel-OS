# Parcel OS

Parcel OS 是為台灣跨平台購物設計的訂單與包裹管理工具。把分散在商城、品牌官網和獨立店家的訂單通知集中起來，讓使用者在手機和電腦上查看出貨、超商取件、付款與退款進度。

[開啟 Parcel OS](https://parcel.chuen666666.com/) 可使用 Google 登入、手動新增、編輯或移除包裹，也可貼上通知，確認擷取欄位後再儲存。清單提供搜尋、狀態篩選、示範資料和物流時間軸。新增資料目前只儲存在當前瀏覽器，Gmail 自動同步和雲端資料庫仍在規劃中。開發指引見 [AGENTS.md](AGENTS.md)。

## 第一版範圍

- 使用者登入後，可在響應式網頁與 PWA 查看同一份雲端訂單。包裹清單顯示待取件、配送中、已送達或已取件，詳情可查付款方式與通知來源。
- 以 Firebase Authentication 的 Google 登入識別使用者。讀取 Gmail 另走使用者明確同意的唯讀授權流程。
- 經使用者授權後，以唯讀方式定期同步 Gmail。先選有足夠郵件樣本的商家與格式驗證，例如蝦皮台灣、momo、PChome、博客來或獨立商店。
- 可在網頁上貼上訂單郵件、簡訊或其他來源的文字，補充 Gmail 未涵蓋的通知。
- 先用規則區分交易與行銷通知，再依訂單或物流編號配對。證據不足的事件保留待確認，重複匯入不會重複建單，舊通知也不能覆蓋較新的已驗證狀態。
- 訂單、包裹和付款各自記錄。一筆訂單可分批出貨，包裹到店與貨到付款是否完成是兩個獨立狀態。

第一階段驗收以同一筆訂單能自動建單、跨裝置查看並追溯來源為主。用近期實際訂單評估 Gmail 覆蓋率，再看欄位正確率、誤配、重複建單與同步延遲。優先降低誤更新，再提高自動化覆蓋率。

## 產品方向

| 階段       | 內容                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| 核心流程   | Gmail 唯讀同步、文字匯入、登入、雲端清單與待確認通知。                                                                   |
| 商家辨識   | 支援未知商家的通用解析、繁中／簡中／英文通知、具版本與樣本的商家規則，以及人工更正。                                     |
| 物流與付款 | 擴充超商及宅配承運商、取件提醒、分批出貨、貨到付款、取消、退貨和退款。查件優先使用官方或授權介面，也可提供官方查件連結。 |
| 通知來源   | 按實際效益評估 Outlook、Android 授權通知與使用者設定的 iOS 捷徑。iOS 簡訊和其他 App 通知以使用者貼上文字為入口。         |
| 其他介面   | 視需求評估原生 App、推播、LINE、Discord 和家庭共享。                                                                     |

瀏覽器擴充功能與 iOS 分享擴充功能不在開發範圍。AI 預設關閉，日後若啟用，只提供結構化欄位建議，狀態更新仍須通過規則驗證。

正式應用預計採用 Next.js、TypeScript、Tailwind CSS 與 Supabase，以 PostgreSQL 保存使用者資料。所有裝置使用相同後端。Gmail 收信程式和訂單辨識流程各自處理，方便後續新增來源。

## 本機開發

本機與 CI 預設用 Node.js 24 LTS，也支援 Node.js 26 LTS。套件管理使用 pnpm 11.25.0。開發相依套件目前用於格式檢查。

```sh
pnpm install --frozen-lockfile
pnpm format:check
python -m http.server 4173 --bind 127.0.0.1 --directory site
```

開啟 [本機雛形](http://localhost:4173/) 即可預覽 `site/` 內的靜態頁面。可用 `pnpm format` 套用格式。Git、EditorConfig 與 Prettier 均採用 LF 換行。

啟用 Supabase 與 Gmail 整合時，將 [`.env.example`](.env.example) 複製為 `.env.local` 再填入本機設定。真實信件、OAuth 憑證和取件碼只放在本機或核准的服務端環境。未去識別化的樣本可放在已忽略的 `local-data/`。

Google 登入由專用 Firebase 專案 `parcel-os-chuen666666` 提供，授權網域包含 `parcel.chuen666666.com` 與 `localhost`。[`site/firebase-config.js`](site/firebase-config.js) 僅存放 Firebase Web App 的公開設定。更換專案時，請啟用 Google 提供者並更新已授權網域。[Firebase Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)

## 部署

Cloudflare 的 `parcel-os` Worker 將 `site/` 發布至 [parcel.chuen666666.com](https://parcel.chuen666666.com/)。版控推送觸發 GitHub 格式檢查，Worker 目前以手動方式發布。Pages 專案已連到 `main`，正式與預覽自動部署均停用。

可從本 repo 根目錄用已登入的 [Cloudflare CLI](https://developers.cloudflare.com/cf/get-started/) 部署靜態檔案。部署目標取自 `package.json` 的 `parcel-os`。

```sh
cf deploy ./site
```

正式應用的 Supabase Auth 與 Google OAuth 回呼網址會在整合時個別設定。
