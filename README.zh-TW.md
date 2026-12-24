# Drive Image Viewer

[English](README.md)

把私人 Google Drive 圖片連結單獨貼在 Obsidian 筆記的一行。即時預覽會顯示照片，點一下就能看到原網址。同一個連結也能當作 Bases 卡片封面。同步筆記時只需要同步連結，Vault 裡不會多出圖片附件。

**0.1.4 版** · 適用於 Mac 和 iPhone 上的 Obsidian 1.11.4 以上版本 · [下載最新版](https://github.com/vizance/google-drive-image-viewer/releases/latest)

| 即時預覽 | 點一下照片後 |
| --- | --- |
| ![示範圖載入後會收起網址](docs/images/live-phone.png) | ![點圖片就能編輯原網址](docs/images/revealed-phone.png) |

以下畫面使用模擬的 Obsidian 介面和示範資料。第一次使用時，可以先試看示範圖，確認安裝成功再登入 Google。

## 在兩台裝置安裝

Mac 和 iPhone 都要各自安裝 [BRAT](https://obsidian.md/plugins?id=obsidian42-brat)。

1. 開啟 **Settings → Community plugins → Browse**，搜尋 **BRAT**，依序選擇 **Install → Enable**。
2. 開啟 **Settings → BRAT → Add beta plugin**，貼上這一行。

   ```text
   vizance/google-drive-image-viewer
   ```

3. GitHub Token 留白，選擇 **Latest version → Add plugin**，再確認 **Drive Image Viewer** 已啟用。

在 iPhone 啟用 BRAT 後，也可以在 Mac 上打開[安裝 QR Code](docs/images/brat-install.png)，用 iPhone 掃描開啟安裝畫面。若使用 [Obsidian Sync](https://obsidian.md/help/sync/settings)，手機上的「已安裝的社群外掛程式」與「已啟用的社群外掛程式」同步都可以保持關閉。

**如果已透過 BRAT 安裝**，可直接檢查更新，原有的連線和筆記會保留。如果畫面仍是舊版，請關閉再開啟 Drive Image Viewer 一次。

Mac 也可手動安裝。從[最新 Release](https://github.com/vizance/google-drive-image-viewer/releases/latest) 下載 `main.js`、`manifest.json` 和 `styles.css`，放入 `<vault>/.obsidian/plugins/drive-image-viewer/`，重新啟動 Obsidian 後啟用外掛。請勿選擇自動產生的 Source code 壓縮檔。

## 先看示範圖片

到 **Settings → Drive Image Viewer → Copy demo link** 複製示範連結，貼在筆記的獨立一行。也可以直接貼上以下網址。

```text
https://drive-preview.invalid/demo
```

示範圖片由外掛在本機繪製，不需要登入，也不需要開啟這個網址。

## 在 Mac 連接 Google Drive

接下來要授權外掛讀取照片。`drive.readonly` 權限允許查看及下載 **帳號能存取的所有 Drive 檔案**，範圍不限圖片。請使用自己的帳號，以及信任的裝置和外掛。可參考 [Google Drive 授權範圍說明](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)。

1. 用存放照片的帳號開啟 [Google Auth Platform](https://console.cloud.google.com/auth/overview/personal)。選用[個人模式](https://support.google.com/cloud/answer/15544987?hl=zh-TW)時，只有專案建立者本人可以登入。選 **Desktop app（電腦版應用程式）** 建立用戶端，隨即按 **Download JSON**。
2. 將 JSON 放在 Vault 外，不要分享。在同一個 Google Cloud 專案中啟用 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)。
3. 在 Mac 開啟 **Settings → Drive Image Viewer**，按 **Choose JSON and sign in** 並選擇剛下載的 JSON。保持設定頁開啟。
4. 在瀏覽器以同一個 Google 帳號完成授權。回到 Obsidian，確認顯示 **Connected to Google Drive**。

如果沒有 Personal 模式，請依 [Google 的桌面 OAuth 說明](https://developers.google.com/workspace/guides/create-credentials#desktop) 建立用戶端。若對象是 **External**，發布狀態是 **Testing**，請把自己的帳號加入 **Test users**。這種 Drive 授權會在 7 天後到期，個人模式不受此限制。詳見 [Google 發布狀態說明](https://support.google.com/cloud/answer/15549945?hl=en)。

![Mac 設定示意圖](docs/images/setup-mac.png)

## 在筆記中顯示私人照片

在 Drive 複製單張 JPG 或 PNG 的共用網址，存取權限維持 **Restricted（受限制）**，再把網址單獨貼在筆記的一行。

- **即時預覽（Live Preview）** 點照片可以編輯原網址。把游標移到別行，網址就會收起來。
- **看大圖** 在 Mac 把滑鼠移到照片上，點右上角的放大鏡 **Zoom in**。iPhone 可直接點放大鏡。[放大畫面](docs/images/zoom-mac.png)使用已載入的預覽。點大圖或按 Esc 即可關閉。
- **[閱讀模式（Reading view）](docs/images/demo-phone.png)** 點私人照片會開啟 Drive 原圖頁面。原始碼模式（Source mode）會顯示原始文字。

## 在 Bases 設定卡片封面

1. 在筆記屬性中選一個文字欄位，例如 `cover`，直接貼上單張圖片的共用網址。已有封面欄位就沿用原本的欄位。
2. 在獨立分頁開啟 `.base` 檔案，切換到[卡片檢視（Cards）](https://obsidian.md/help/bases/views/cards)，將 **Image property** 設為剛才的欄位。
3. 確認卡片出現封面，點卡片仍可開啟筆記。也可以先用上面的示範網址測試。目前支援獨立的卡片檢視，表格和筆記內嵌的 Base 尚未支援。

<img src="docs/images/cards-phone.png" alt="iPhone 上的 Bases 卡片示意圖" width="280">

## 配對 iPhone

先在 Mac 完成 Google 連線，再於兩台裝置各自開啟外掛設定。

1. 在 Mac 選擇 **Pair iPhone → Copy encrypted data**。
2. 透過通用剪貼簿，將資料貼到 iPhone 的 **Encrypted data**。
3. 手動輸入 Mac 顯示的 **Pairing code**，並在 10 分鐘內按 **Finish pairing**。
4. 手機出現 **Connected to Google Drive** 後，在 Mac 按 **Hide pairing details**。用手機打開同一篇筆記，確認能看到照片。之後 Mac 可以離線，iPhone 載入私人照片時仍需網路。

**請勿截圖，也別把配對碼和加密資料一起儲存或傳送。** 10 分鐘只是外掛接受匯入的期限。兩項資料如果一起外洩，請立刻到 [Google 帳戶撤銷授權](https://myaccount.google.com/connections)。

<img src="docs/images/setup-phone.png" alt="iPhone 配對示意圖" width="280">

## 常見問題與隱私

- **只看到網址**　確認連結獨立成行，避開程式碼和清單。請貼上連結，直接貼剪貼簿裡的圖片仍可能產生附件。資料夾、捷徑和 Google 相簿連結不適用。
- **無法載入**　先用同一個帳號在 Drive 打開照片，確認 Drive API 已啟用。再按 **Retry**，或從命令面板執行 **Refresh image previews**。若授權過期，請重新登入並配對手機。
- **HEIC 和大圖**　外掛優先載入縮圖。HEIC、HEIF、TIFF 和 BMP 需要 Drive 提供縮圖。沒有縮圖時，只有小於 8 MiB 的 JPEG、PNG、GIF、WebP 和 AVIF 會嘗試載入原圖。已知尺寸時，上限為 1,600 萬像素。
- **效能**　外掛只載入畫面附近的圖片，同時最多處理 2 張。捲動離開後就會釋放預覽，不會掃描整個 Vault。

外掛會連到 Google 進行授權、查詢檔案資訊及載入圖片。原生卡片也可能直接請求封面網址。分享或同步筆記時，含有檔案 ID 的連結會一起傳出去。作業系統可能在 Vault 外快取圖片。外掛無法變更 Drive 的分享權限。

授權由 [Obsidian SecretStorage](https://docs.obsidian.md/plugins/guides/secret-storage) 儲存在本機。**Disconnect this device** 只會清除目前裝置的連線資料。兩台裝置共用一份授權，要一起撤銷請到 [Google 帳戶連線管理](https://myaccount.google.com/connections)。

## 帳號、網路與授權

Drive Image Viewer 可免費使用。預覽自己的圖片需要 Google 帳號、桌面 OAuth 用戶端和網路連線。在 Mac 上第一次授權時，請選擇存在 Vault 外的 JSON 檔案，讓外掛讀取授權設定。在瀏覽器登入後，外掛會透過 Mac 上臨時啟動的本機伺服器，接收 Google 的授權回應。外掛沒有分析追蹤，也沒有中繼伺服器。

外掛採用 [MIT 授權](LICENSE)。執行時使用 Obsidian 內建的 API 和 CodeMirror，不另行打包第三方程式庫。

## 建置與測試

使用 Node.js 24，依序執行 `npm ci --ignore-scripts`、`npm run build` 和 `npm test`。若要驗證瀏覽器操作，請準備含 Chromium 和 WebKit 的 Playwright，將 `PLAYWRIGHT_PATH` 指向 Playwright 套件目錄，執行 `node scripts/verify-browser.mjs`。如需保留截圖，可設定 `SCREENSHOTS_DIR`。這些測試會載入建置後的外掛，使用模擬的 Obsidian 介面、Google 授權和圖片回應。實際授權和裝置操作需要另外驗證。
