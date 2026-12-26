# Changelog

## 1.1.0

Upgrading from 1.0.1 keeps your Google Drive connection and your current photo size. The plugin ID, Google permissions and minimum Obsidian version (1.11.4) are unchanged.

### Read a receipt or a handwritten note

Set the maximum height in **Image size in notes**. Choose **Small** (196 px, the default), **Medium** (400 px) or **Large** (720 px). The setting applies to Live Preview and Reading view. Bases card covers keep their size.

Tap the magnifying glass to open a photo. The preview appears right away. If Drive provides a sharper image, it replaces the preview as soon as it loads. Pinch, scroll or double-tap to zoom, then drag to move around.

**Tapping the photo no longer closes it.** Select **Close image**, tap outside the photo or press Esc.

### Pair an iPhone or iPad

**Keep the QR code private.** Anyone who captures it can view and download files from your Drive. Stop screen sharing and recording before you start.

1. On your connected Mac, select **Show QR code** in the plugin settings
2. Scan it with the Camera app on your iPhone or iPad and tap the link
3. Review the access details in Obsidian and select **Connect**

The code hides after 2 minutes. If someone may have captured it, [revoke access through Google](https://myaccount.google.com/connections).

For manual pairing, choose **Can't scan? Use a code instead**. Tap the eye to compare the two lines of the code with your Mac.

### Manage your connection

**Disconnect** now asks for confirmation. Select **Cancel** to stay connected. On Obsidian 1.13 or later, you can also search for the plugin’s settings.

---

從 1.0.1 升級後，原本的 Google Drive 連線和照片大小都會保留。外掛 ID 和 Google 授權範圍維持不變。最低需求仍是 Obsidian 1.11.4。

### 看清楚收據和手寫筆記

在外掛設定的 **Image size in notes** 選擇照片高度上限。預設的 **Small** 和原來一樣是 196 px。想再大一點，可以選 **Medium**（400 px）或 **Large**（720 px）。即時預覽和閱讀模式都會跟著調整，Bases 卡片封面維持原本的大小。

點照片右上角的放大鏡，會先看到原本的預覽圖。如果 Drive 有更清晰的版本，載入後就會換上去。用雙指、滾輪或連點兩下縮放，再拖曳到想看的地方。

**現在點照片不會關閉大圖了。** 想關閉時，按 **Close image**、點照片外面或按 Esc。

### 配對 iPhone 或 iPad

**拍到 QR Code 的人可以檢視和下載你的 Drive 檔案。** 開始前請先停止分享螢幕和錄影。

1. 在已連線的 Mac 打開外掛設定，按 **Show QR code**
2. 用 iPhone 或 iPad 的「相機」掃描，點一下出現的連結
3. 回到 Obsidian 看過權限說明，再按 **Connect**

QR Code 會在 2 分鐘後隱藏。如果可能被別人拍到，請到 [Google 帳戶撤銷授權](https://myaccount.google.com/connections)。

想手動配對就選 **Can't scan? Use a code instead**。點眼睛圖示後，配對碼會分成兩行，方便跟 Mac 逐行核對。

### 管理裝置連線

現在按 **Disconnect** 會先請你確認。誤按的話，選 **Cancel** 就能保留連線。使用 Obsidian 1.13 以上版本，也可以直接搜尋外掛設定。

## 1.0.1

The settings page was hard to read inside Obsidian: long grey paragraphs, a numbered list and loose buttons. It now uses the same rows as other Obsidian settings. The connection status comes first, followed by one row for each step or action, and the text follows your theme.

The plugin now appears as **Google Drive Image Viewer** instead of a name joined by hyphens. Pairing also works on iPad, so the settings and guides now say “iPhone or iPad”. The pairing button on your Mac is now **Start pairing**.

The plugin ID and Google permissions are unchanged. Your existing connection carries over.

---

原本的設定頁在 Obsidian 裡不好讀，有大段灰字、編號清單和零散的按鈕。現在改用和其他 Obsidian 設定相同的排列方式：最上面先顯示連線狀態，接著一個步驟或動作一列，文字顏色也會跟著你的主題。

外掛名稱原本是一串用連字號接起來的英文，現在顯示為 **Google Drive Image Viewer**。iPad 也能配對，所以設定頁和教學都改成「iPhone 或 iPad」。Mac 上的配對按鈕改名為 **Start pairing**。

外掛 ID 和 Google 授權範圍維持不變，原有的連線會保留。

## 1.0.0

Paste a Google Drive photo link on its own line in Live Preview to see the photo in your note. You can keep the photo **Restricted** in Drive. Only the link syncs with your vault.

[Set up the plugin on Mac and iPhone](https://github.com/vizance/google-drive-image-viewer/blob/main/docs/setup.md). If you’re updating from 0.1.4, your existing connection carries over.

---

在 Obsidian 的「即時預覽」中，把 Google Drive 的照片連結單獨貼在一行，就能在筆記裡看到照片。照片可以維持「受限制」，同步筆記時只需要同步連結。

第一次使用請看 [Mac 與 iPhone 設定教學](https://github.com/vizance/google-drive-image-viewer/blob/main/docs/setup.zh-TW.md)。從 0.1.4 更新會保留原有的連線，不用重新設定。

## 0.1.4

Version 0.1.4 includes the source code, build instructions, an MIT license and a root-level manifest for Obsidian Community review. Live Preview skips links inside multiline comments. Settings use native headings, and desktop sign-in components load only when needed. The plugin ID and requested Google access are unchanged.

0.1.4 公開了原始碼和建置方式，並補上 MIT 授權與根目錄的 manifest.json，方便 Obsidian 社群目錄審查。即時預覽會略過多行註解裡的連結。設定頁改用原生標題，桌面登入元件也只在需要時載入。外掛 ID 和 Google 授權範圍維持不變。

## 0.1.3

Settings, sign-in, iPhone pairing, preview controls, errors and the demo are now in English. Follow the [English setup guide](https://github.com/vizance/google-drive-image-viewer#readme) or the [Traditional Chinese guide](https://github.com/vizance/google-drive-image-viewer/blob/main/README.zh-TW.md) for matching button names and sample screens. The plugin ID and Google permissions are unchanged.

設定、登入、iPhone 配對、預覽操作、錯誤提示和示範圖已改為英文。[繁體中文教學](https://github.com/vizance/google-drive-image-viewer/blob/main/README.zh-TW.md)和英文教學都附有新版畫面，方便對照操作。外掛 ID 和 Google 授權範圍維持不變。

## 0.1.2

Use a private Drive link in the existing image property of a native Bases card. In Live Preview, click the photo to edit its URL or select the magnifier to enlarge it in place. Zoom reuses the loaded image. Standard cover links and the original Markdown are preserved.

原生 Bases 卡片可以沿用既有圖片欄位顯示私人 Drive 照片。在即時預覽點照片即可編輯網址，點放大鏡則會在筆記中放大，沿用已載入的圖片。原有的圖片網址和筆記內容都會保留。

## 0.1.1

Live Preview now shows the photo alone once it loads. Click or tap to edit its link, then move the cursor to another line to hide it. Source mode retains the Markdown, and failed loads keep a usable link. Images fit narrow screens. Install on iPhone via BRAT without syncing desktop plugins.

即時預覽會在照片載入後收起網址。點一下照片就能編輯連結，移到別行會再次收起。原始碼模式與載入失敗時都會保留原文。修正窄螢幕圖片裁切。iPhone 可用 BRAT 單獨安裝，無須同步電腦上的其他外掛。
