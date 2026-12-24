# Changelog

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
