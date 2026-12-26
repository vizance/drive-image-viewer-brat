# 設定 Google Drive Image Viewer

[English](setup.md) · [回到首頁](../README.zh-TW.md)

<a name="install"></a>

## 在 Mac 和 iPhone 或 iPad 上安裝

請使用 Obsidian 1.11.4 以上版本。先在 Mac 安裝，想在 iPhone 或 iPad 看照片的話，再到該裝置重複第 1 步。

1. 開啟 [Obsidian 社群外掛頁面](https://community.obsidian.md/plugins/drive-image-viewer)，選擇 **Add to Obsidian → Install → Enable**

   你也可以在 Obsidian 的 **Settings → Community plugins → Browse** 搜尋 **Google Drive Image Viewer**，再選擇 **Install → Enable**。

2. 先在 [Mac 上連接 Google Drive](#mac)，接著就可以[配對 iPhone 或 iPad](#iphone)

已透過 BRAT 安裝的人，直接在 BRAT 更新即可。原本的連線會保留。

<details>
<summary>如果在商店裡還搜不到，可以用 BRAT 安裝</summary>

1. 在 Obsidian 開啟 **Settings → Community plugins → Browse**，搜尋 [BRAT](https://obsidian.md/plugins?id=obsidian42-brat)，依序選擇 **Install → Enable**
2. 開啟 **Settings → BRAT → Add beta plugin**，輸入 `vizance/google-drive-image-viewer`
3. GitHub Token 留白，選擇 **Latest version → Add plugin**，再確認 **Google Drive Image Viewer** 已啟用

iPhone 或 iPad 已啟用 BRAT 的話，也可以用該裝置掃描 Mac 上的[安裝 QR Code](images/brat-install.png)。

</details>

<a name="mac"></a>

## 在 Mac 連接 Google Drive

第一次登入前，先向 Google 取得一份專屬於你的設定檔。這份[唯讀授權](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)涵蓋帳號可查看及下載的**所有 Drive 檔案**，不限於照片。

1. 用能開啟照片的 Google 帳號進入[個人模式設定頁](https://console.cloud.google.com/auth/overview/personal)，選擇或建立專案
2. 選擇 **Desktop app（電腦版應用程式）** 建立用戶端，按 **Download JSON**。把檔案存到筆記庫以外的位置，請勿分享
3. 在同一個 Google Cloud 專案中啟用 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)
4. 回到 Mac 上的 Obsidian，開啟 [**Settings → Google Drive Image Viewer**](images/setup-mac.png)，按 **Choose JSON and sign in** 並選擇剛下載的 JSON。保持設定頁開啟
5. 在瀏覽器以同一個 Google 帳號完成授權。回到 Obsidian，確認 **Google Drive** 那一列顯示 **Connected on this device**

現在就能[在筆記裡貼上照片連結](../README.zh-TW.md#怎麼用)。只用 Mac 的話，設定到這裡就完成了。

<details>
<summary>找不到個人模式？</summary>

請依照 [Google 的電腦版設定說明](https://developers.google.com/workspace/guides/create-credentials#desktop)建立用戶端。如果選擇 **External** 且發布狀態為 **Testing**，請把自己加入 **Test users**。這種設定下，Drive 授權會在 [7 天後到期](https://support.google.com/cloud/answer/15549945)。

</details>

<a name="iphone"></a>

## 配對 iPhone 或 iPad

先在 Mac [連接 Google Drive](#mac)，並確認 iPhone 或 iPad 已經[安裝並啟用外掛](#install)。配對完成後，iPhone 或 iPad 可以獨立連線，Mac 不必開機。

**拍到 QR Code 的人就能看你的 Google Drive。** 分享螢幕或錄影時請不要顯示，也不要拍照或截圖。配對連結和掃描當下的除錯紀錄也請不要分享。

1. 在 iPhone 或 iPad 的 Obsidian 開啟要使用外掛的筆記庫
2. 在 Mac 開啟 **Settings → Google Drive Image Viewer**，按 [**Show QR code**](images/pair-mac.png)
3. 在 iPhone 或 iPad 開啟「相機」對準 QR Code，點一下出現的連結來開啟 Obsidian
4. 連線後，這台裝置可以檢視和下載這個帳號有權存取的所有 Google Drive 檔案。確認掃描的是自己 Mac 上的 QR Code，再按 [**Connect**](images/confirm-phone.png)
5. 看到 **Connected to Google Drive.** 後，在 Mac 按 **Done**

QR Code 會在 2 分鐘後消失。再次按 **Show QR code** 就能產生新的 QR Code。

如果你沒有掃描 QR Code，卻看到 **Connect Google Drive?**，請按 **Cancel**。這代表有其他 App 或網頁打開了配對連結。

<details>
<summary>不掃描，手動配對</summary>

相機讀不到 QR Code 時，可以改用手動配對。如果 Mac 已經顯示 **Connect with a code**，請從第 2 步開始。

1. 在 Mac 按 **Show QR code**，再按 [**Can't scan? Use a code instead**](images/manual-mac.png)
2. 在 Mac 按 **Copy encrypted data**
3. 在 [iPhone 或 iPad 的外掛設定頁](images/setup-phone.png)按 [**Can't scan? Use a code instead**](images/manual-phone.png)
4. 透過通用剪貼簿貼上加密資料，再輸入 Mac 顯示的配對碼並在 10 分鐘內按 **Connect**
5. iPhone 或 iPad 出現 **Connected on this device.** 後，在 Mac 按 **Done**

輸完 32 個字元，點欄位右邊的眼睛，配對碼就會分成兩行，方便你跟 Mac 上的配對碼逐行核對。再點一下就會藏起來。

如果複製失敗，按 **Command + C** 複製已選取的文字。畫面上有 **Scan a QR code instead** 的話，按一下就能改回掃描。

如果配對碼過期，請在 Mac 按 **Show new code**，重新複製並貼上新的加密資料，再輸入新的配對碼。

請勿把配對碼和加密資料一起儲存或傳送。

</details>

如果 QR Code 可能被別人拍到，或配對碼和加密資料一起外洩，請立即[撤銷授權](https://myaccount.google.com/connections)。只隱藏 QR Code 或等它過期並不夠。

## 解除連線

要解除單一裝置的連線，請在該裝置的外掛設定按 **Disconnect**。按 **Cancel** 可以保留連線，再按一次 **Disconnect** 才會確認解除。其他裝置會維持連線。日後要重新連線，Mac 需要用到原本的 JSON 檔，iPhone 或 iPad 則要再跟 Mac 配對一次。

所有配對裝置共用的授權可以到 [Google 帳戶連線管理](https://myaccount.google.com/connections)撤銷。
