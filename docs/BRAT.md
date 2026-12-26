# Google Drive Image Viewer

[English setup guide](../README.md) · [繁體中文安裝教學](../README.zh-TW.md) · [BRAT installation QR code](images/brat-install.png)

A test build for Obsidian 1.11.4+ on Mac and iPhone or iPad. Preview private Google Drive image links in notes and native Bases card covers without saving image attachments to the vault. This repository distributes the plugin and installation instructions through [GitHub Releases](https://github.com/vizance/google-drive-image-viewer/releases).

## Install with BRAT

Install and enable [BRAT](https://obsidian.md/plugins?id=obsidian42-brat). Choose **Add beta plugin**, enter `vizance/google-drive-image-viewer`, leave the GitHub token empty and select the release tag you want to test, then **Add plugin**. Enable **Google Drive Image Viewer**. You can leave both community plugin sync lists disabled on iPhone or iPad.

Paste `https://drive-preview.invalid/demo` on its own line in Live Preview for an offline demo. Click the photo to edit its URL. Use the magnifier to see a larger, sharper copy. For native Bases cards, paste a single sharing URL in your image property.

## 在 iPhone 或 iPad 安裝

1. 在「設定 → 社群外掛程式 → 瀏覽」搜尋 **BRAT**，安裝並啟用
2. 到「設定 → BRAT → Add beta plugin」，貼上 `vizance/google-drive-image-viewer`。GitHub Token 留白。選要測試的版本，再按 **Add plugin**
3. 啟用 **Google Drive Image Viewer**。在即時預覽單獨一行貼上 `https://drive-preview.invalid/demo` 即可測試。照片載入後，點照片可編輯網址，點放大鏡可看大圖。原生 Bases 卡片的圖片欄位可直接貼上單一共用網址

## Google Drive access / 連接 Google Drive

To view restricted images, use a Google account with permission to open them. Create your own [Desktop OAuth client](https://developers.google.com/workspace/guides/create-credentials#desktop) and enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). On Mac, select the downloaded JSON in plugin settings and sign in through the system browser. Keep the file outside the vault. To pair an iPhone or iPad, select **Show QR code** on the Mac and scan it with the Camera app. Select **Connect** in Obsidian. Anyone who captures the code can view your Google Drive. See the [setup guide](setup.md#iphone).

在 Mac 的外掛設定按「Choose JSON and sign in」，選取自己建立的 Google 電腦版 OAuth 用戶端檔案。在瀏覽器完成授權。要配對 iPhone 或 iPad，請在 Mac 按「Show QR code」，再用該裝置的相機掃描，回到 Obsidian 按 **Connect**。拍到 QR Code 的人就能看你的 Google Drive，請不要在分享螢幕或錄影時顯示。不方便掃描的話，可以改用[手動配對](setup.zh-TW.md#iphone)。

## Privacy / 隱私

- Google’s `drive.readonly` scope allows reading and downloading **all accessible Drive files**, including non-images. Only authorize trusted devices and vaults. The plugin reads the chosen OAuth JSON, contacts Google for authentication, Drive metadata and image retrieval, and uses local Obsidian SecretStorage for credentials. All paired devices share a grant. Local disconnect affects only that device. [Revoke access at Google](https://myaccount.google.com/connections) to withdraw the shared authorization
- Google 授權涵蓋帳號能存取的全部 Drive 檔案。外掛會讀取你選擇的 JSON，向 Google 取得授權、檔案資訊及圖片，透過 Obsidian 的 SecretStorage 在本機保存授權。原網址會跟著筆記同步。原生卡片也可能直接請求封面網址。請只在信任的裝置與筆記庫使用。外掛設定可中斷單一裝置的連線，撤銷共用授權請到 [Google 帳戶](https://myaccount.google.com/connections)
