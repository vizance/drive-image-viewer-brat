# 設定 Google Drive Image Viewer

[English](setup.md) · [回到首頁](../README.zh-TW.md)

<a name="install"></a>

## 在 Mac 和 iPhone 或 iPad 上安裝

請使用 Obsidian 1.11.4 以上版本。先在 Mac 安裝，想在 iPhone 或 iPad 看照片的話，再到該裝置重複第 1 步。

1. 開啟 [Obsidian 社群外掛頁面](https://community.obsidian.md/plugins/drive-image-viewer)，選擇 **Add to Obsidian → Install → Enable**。

   你也可以在 Obsidian 的 **Settings → Community plugins → Browse** 搜尋 **Google Drive Image Viewer**，再選擇 **Install → Enable**。

2. 先在 [Mac 上連接 Google Drive](#mac)，接著就可以[配對 iPhone 或 iPad](#iphone)。

已透過 BRAT 安裝的人，直接在 BRAT 更新即可。原本的連線會保留。

<details>
<summary>如果在商店裡還搜不到，可以用 BRAT 安裝</summary>

1. 在 Obsidian 開啟 **Settings → Community plugins → Browse**，搜尋 [BRAT](https://obsidian.md/plugins?id=obsidian42-brat)，依序選擇 **Install → Enable**。
2. 開啟 **Settings → BRAT → Add beta plugin**，輸入 `vizance/google-drive-image-viewer`。
3. GitHub Token 留白，選擇 **Latest version → Add plugin**，再確認 **Google Drive Image Viewer** 已啟用。

iPhone 或 iPad 已啟用 BRAT 的話，也可以用該裝置掃描 Mac 上的[安裝 QR Code](images/brat-install.png)。

</details>

<a name="mac"></a>

## 在 Mac 連接 Google Drive

第一次登入前，先向 Google 取得一份專屬於你的設定檔。這份[唯讀授權](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)涵蓋帳號可查看及下載的**所有 Drive 檔案**，不限於照片。

1. 用能開啟照片的 Google 帳號進入[個人模式設定頁](https://console.cloud.google.com/auth/overview/personal)，選擇或建立專案。
2. 選擇 **Desktop app（電腦版應用程式）** 建立用戶端，按 **Download JSON**。把檔案存到筆記庫以外的位置，請勿分享。
3. 在同一個 Google Cloud 專案中啟用 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)。
4. 回到 Mac 上的 Obsidian，開啟 [**Settings → Google Drive Image Viewer**](images/setup-mac.png)，按 **Choose JSON and sign in** 並選擇剛下載的 JSON。保持設定頁開啟。
5. 在瀏覽器以同一個 Google 帳號完成授權。回到 Obsidian，確認 **Google Drive** 那一列顯示 **Connected on this device.**

現在就能[在筆記裡貼上照片連結](../README.zh-TW.md#在筆記裡顯示照片)。只用 Mac 的話，設定到這裡就完成了。

<details>
<summary>找不到個人模式？</summary>

請依照 [Google 的電腦版設定說明](https://developers.google.com/workspace/guides/create-credentials#desktop)建立用戶端。如果選擇 **External** 且發布狀態為 **Testing**，請把自己加入 **Test users**。這種設定下，Drive 授權會在 [7 天後到期](https://support.google.com/cloud/answer/15549945)。

</details>

<a name="iphone"></a>

## 配對 iPhone 或 iPad

先在 Mac [連接 Google Drive](#mac)，再於兩台裝置開啟 **Settings → Google Drive Image Viewer**。配對完成後，iPhone 或 iPad 可以獨立連線，Mac 不必開機。

1. 在 Mac 選擇 **Start pairing → Copy encrypted data**。
2. 透過通用剪貼簿，將資料貼到 [iPhone 或 iPad 的外掛配對畫面](images/setup-phone.png)的 **Encrypted data** 欄位。
3. 手動輸入 Mac 顯示的 **Pairing code**，並在 10 分鐘內按 **Finish pairing**。
4. iPhone 或 iPad 出現 **Connected on this device.** 後，在 Mac 按 **Hide pairing details**。

請勿截圖，也不要把配對碼和加密資料一起儲存或傳送。如果兩項資料一起外洩，請立即撤銷授權。

## 解除連線

要解除單一裝置的連線，請在該裝置的外掛設定中找到 **Disconnect this device**，按 **Disconnect**。所有配對裝置共用的授權可以到 [Google 帳戶連線管理](https://myaccount.google.com/connections)撤銷。
