# Google Drive Image Viewer

[English](README.md)

把 Google Drive 的照片連結貼進 Obsidian，筆記裡就會顯示照片。照片可以維持「受限制」。筆記庫只要同步那一行連結，不會多出一份圖片附件。

| 貼上連結後 | 點一下照片後 |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="即時預覽只顯示圖片" width="230"> | <img src="docs/images/revealed-phone.png" alt="點圖片後，原網址出現在圖片上方" width="230"> |

我原本用 GitHub 當圖床，可是放在那裡的圖片是公開的。後來想到，我的照片本來就存在自己的 Google Drive 裡。我不想把照片公開，也不想為了同步再存一份。那能不能貼個連結就好？

所以我做了這個外掛。

## 不用登入 Google 就能先試

請使用 Obsidian 1.11.4 以上版本。想在哪台裝置看照片，就在那台裝置安裝並啟用外掛。

- 從 [Obsidian 外掛商店](https://community.obsidian.md/plugins/drive-image-viewer)安裝正式版 1.0.1，可以看私人照片，也可以[手動配對手機或平板](https://github.com/vizance/google-drive-image-viewer/blob/1.0.1/docs/setup.zh-TW.md#iphone)
- 想試掃 QR Code、調整照片大小或雙指縮放，請用 [BRAT](docs/BRAT.md) 安裝 **1.1.0-beta.3**

打開一篇空白筆記，切到「即時預覽」。把下面這行貼進筆記裡。

```text
https://drive-preview.invalid/demo
```

看到 **My morning** 圖卡，就代表外掛能顯示圖片了。這張圖卡是外掛自己畫的，離線也能看。示範連結只在 Obsidian 裡有效。

## 連接自己的 Google Drive

外掛需要 Google Drive 的[唯讀權限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)。

**外掛可以檢視和下載這個帳號能存取的所有 Drive 檔案**，包括文件。它不能修改檔案或變更共用設定。請只在你信任的裝置和筆記庫授權。

第一次設定要在 Mac 上做。照著 [Mac 設定教學](docs/setup.zh-TW.md#mac)在 Google Cloud 建立電腦版用戶端，並啟用 Google Drive API。下載的 JSON 檔請放在筆記庫外面。

回到外掛設定，按 **Choose JSON and sign in** 選取這個檔案。登入後看到 **Connected on this device** 就可以了。

## 怎麼用

1. 在 Google Drive 選一張照片，按「複製連結」
2. 回到 Obsidian 的「即時預覽」，把連結單獨貼在一行

看到照片後，網址就會收起來。想改網址就點一下照片，想看大圖就點右上角的放大鏡。

如果手寫筆記裡的字太小，試試 1.1.0 的 **Image size in notes**。把 **Small** 改成 **Medium** 或 **Large** 就能放大預覽。即時預覽和閱讀模式都會跟著調整。

想拿照片當 [Bases 卡片封面](docs/images/cards-phone.png)，在指定為封面的屬性貼上一個 Drive 照片連結就好。

## 在 iPhone 或 iPad 看照片

**請先停止分享螢幕和錄影。** 拍到 QR Code 的人就能存取你的 Google Drive。

兩台裝置都裝好 **1.1.0-beta.3** 後，在 Mac 的外掛設定按 **Show QR code**。用 iPhone 或 iPad 的「相機」掃描，點開連結後在 Obsidian 按 **Connect**。掃不到也可以[手動配對](docs/setup.zh-TW.md#iphone)。

配對完成後，就算 Mac 關機，手機和平板也能連網看照片。

如果有人拍到 QR Code 或同時拿到加密資料和配對碼，請到 [Google 帳戶撤銷授權](https://myaccount.google.com/connections)。QR Code 會在 2 分鐘後隱藏。等它消失或只在一台裝置按 **Disconnect**，都不會撤銷其他裝置的授權。

## 貼了連結卻沒看到照片？

先試試上面的示範連結。如果圖卡有出現，再檢查網路和登入的帳號。用同一個帳號在 Drive 打開那張照片，確認連結指向單張照片，而且那一行沒有其他文字。

外掛直接向 Google 讀取照片，登入資料由 Obsidian 的 SecretStorage 存在本機。目前不能從外掛上傳照片，也不能離線看 Drive 照片。Windows 和 Android 還沒測過。

有問題歡迎到 [GitHub Issues](https://github.com/vizance/google-drive-image-viewer/issues) 告訴我你用的裝置、外掛版本，以及在哪一步遇到問題。請別貼私人連結、登入資料或配對資訊。

## 授權

免費使用，採用 [MIT 授權](LICENSE)。外掛使用 Obsidian API 和 CodeMirror。產生 QR Code 的 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 也採用 MIT 授權。

Google Drive 是 Google LLC 的商標。這個外掛與 Google 和 Obsidian 官方無關。
