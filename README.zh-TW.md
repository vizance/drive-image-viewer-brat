# Google Drive Image Viewer

[English](README.md) · 作者 Chi Chu

在 Obsidian 筆記裡，把 Google Drive 的照片連結單獨貼在一行，照片就會出現。照片可以繼續設為「受限制」，筆記庫只要同步那一行連結，不會多一份圖片附件。

[先試一張示範圖](#不用登入-google-就能先試) · [在 Mac 連接 Google Drive](#連接自己的-google-drive) · [配對 iPhone 或 iPad](#在-iphone-或-ipad-看照片)

第一次連接自己的 Google Drive 需要一台 Mac 和一個 Google 帳號。看自己的照片時需要網路。

我原本用 GitHub 當圖床，可是放在那裡的圖片是公開的。後來想到，我的照片本來就存在自己的 Google Drive 裡。我不想把照片公開，也不想為了同步再存一份。那能不能貼個連結就好？

所以我做了這個外掛。

| 貼上連結後 | 點一下照片後 |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="即時預覽只顯示圖片" width="230"> | <img src="docs/images/revealed-phone.png" alt="點圖片後，原網址出現在圖片上方" width="230"> |

## 不用登入 Google 就能先試

使用 Obsidian 1.11.4 以上版本，從 [Obsidian 外掛商店](https://community.obsidian.md/plugins/drive-image-viewer)安裝並啟用 **Google Drive Image Viewer**。從 1.0.1 更新的話，原本的連線會保留。

打開一篇空白筆記並切到「即時預覽」，把下面這行單獨貼進去。

```text
https://drive-preview.invalid/demo
```

看到 **My morning** 圖卡，就代表外掛能在筆記裡顯示圖片。這張圖是外掛自己畫的，離線也能看。它不會連到 Google，所以還不能用來確認帳號有沒有連上。

## 連接自己的 Google Drive

外掛會向 Google Drive 申請[唯讀權限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)，無法修改檔案或共用設定。

**外掛可以檢視和下載這個帳號能存取的所有 Drive 檔案，包括文件。**

請只在你信任的裝置和筆記庫授權。

照著 [Mac 設定教學](docs/setup.zh-TW.md#mac)，在 Google Cloud 建立電腦版用戶端並啟用 Google Drive API。下載的 JSON 檔請放在筆記庫外面。

回到 Mac 上的 Obsidian，開啟 **Settings → Google Drive Image Viewer**，按 **Choose JSON and sign in** 選取檔案。登入後看到 **Connected on this device** 就完成連線了。

## 怎麼用

1. 在 Google Drive 選一張照片，按「複製連結」
2. 回到 Obsidian 的「即時預覽」，把連結單獨貼在一行

網址會收起來。想改網址就點一下照片。

如果照片裡的手寫字太小，有兩種放大方式。

- **想放大所有筆記裡的照片**，到外掛設定的 **Image size in notes**，把 **Small** 改成 **Medium** 或 **Large**。即時預覽和閱讀模式都會跟著調整
- **只想看清楚這一張**，點照片右上角的放大鏡。用兩指縮放、點兩下或滾動滑鼠滾輪，再拖曳看細節。要關閉大圖，按 **Close image**、點照片外面或按 Esc

想拿照片當 [Bases 卡片封面](docs/images/cards-phone.png)，在指定為封面的屬性貼上一個 Drive 照片連結就好。筆記裡的圖片大小設定不會影響封面。

## 在 iPhone 或 iPad 看照片

兩台裝置都要安裝並啟用外掛 1.1.0。在 iPhone 或 iPad 的 Obsidian 打開要用的筆記庫。

**先停止分享螢幕和錄影。** 拍到 QR Code 的人可以檢視和下載你的 Drive 檔案。

1. 在已連線的 Mac 開啟外掛設定，按 **Show QR code**
2. 用 iPhone 或 iPad 的「相機」掃描自己 Mac 上的 QR Code，點開連結
3. 在 Obsidian 按 **Connect**。看到 **Connected to Google Drive** 後，回到 Mac 按 **Done**

配對完成後，Mac 關機也能在手機或平板連網看照片。掃不到的話，選 **Can't scan? Use a code instead**，照著[手動配對教學](docs/setup.zh-TW.md#iphone)操作。

QR Code 會在 2 分鐘後隱藏。如果有人拍到它，或同時拿到加密資料和配對碼，請到 [Google 帳戶撤銷授權](https://myaccount.google.com/connections)。等它消失或只在一台裝置按 **Disconnect**，其他裝置仍然能存取檔案。

## 卡在哪一步？

- **示範連結還是網址**，先確認外掛已啟用，切到「即時預覽」，把示範連結單獨貼在一行
- **看得到 My morning，卻看不到自己的照片**，先確認裝置已連網，用登入外掛的 Google 帳號在 Drive 開啟那張照片。複製單張照片的連結，單獨貼在一行
- **Mac 找不到 Show QR code**，先看外掛版本。1.0.1 沒有掃碼功能。更新到 1.1.0 後，確認外掛設定顯示 **Connected on this device**。還沒連線的話，先[在 Mac 登入](#連接自己的-google-drive)
- **Mac 看得到照片，手機看不到**，先確認手機已連網，在同一個筆記庫啟用外掛。若手機的外掛設定還沒顯示 **Connected on this device**，請先[配對手機](#在-iphone-或-ipad-看照片)

有問題歡迎到 [GitHub Issues](https://github.com/vizance/google-drive-image-viewer/issues) 告訴我你用的裝置、外掛版本、卡在哪一步，以及能不能看到示範圖。請別貼私人連結、登入資料或配對資訊。

## 照片和登入資料存在哪裡？

照片留在 Google Drive。外掛會直接連到 Google 取得授權、檔案資訊和照片。登入資料由 Obsidian 的 SecretStorage 存在裝置上。目前不能從外掛上傳照片，也不能離線看 Drive 照片。Windows 和 Android 還沒測過。

## 授權

免費使用，採用 [MIT 授權](LICENSE)。外掛使用 Obsidian API 和 CodeMirror。[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 也採用 MIT 授權。

Google Drive 是 Google LLC 的商標。這個外掛與 Google 和 Obsidian 官方無關。
