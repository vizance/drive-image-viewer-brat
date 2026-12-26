# Google Drive Image Viewer

[English](README.md)

在 Obsidian 貼上 Google Drive 的照片連結，筆記裡就會直接顯示那張照片。

| 貼上連結後 | 點一下照片後 |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="即時預覽只顯示圖片" width="230"> | <img src="docs/images/revealed-phone.png" alt="點圖片後，原網址出現在圖片上方" width="230"> |

## 為什麼做這個

我不喜歡把圖片存進 Obsidian 的資料夾。檔案會越來越大，同步的時候也很浪費空間。

我原本用 GitHub 當圖床，可是放在那裡的圖片是公開的。後來想到我的照片本來就存在自己的 Google Drive（而且是私人的），那直接貼連結就好了，所以做了這個外掛。

照片不用改成公開。筆記庫裡只會有那一行連結，不會多出圖片檔。

## 安裝和設定

先到 [Obsidian 外掛商店](https://community.obsidian.md/plugins/drive-image-viewer)安裝並啟用。

第一次設定要在 Mac 上做。你得自己到 Google Cloud 建立一個登入用的 JSON 檔，再讓外掛讀取它。老實說這是最麻煩的一步，我把過程寫在 [Mac 設定教學](docs/setup.zh-TW.md#mac)裡。JSON 檔請放在筆記庫外面。

Mac 弄好之後，在外掛設定按 **Show QR code**，再用 iPhone 或 iPad 的相機掃描。回到 Obsidian 按 **Connect**（看[配對教學](docs/setup.zh-TW.md#iphone)）。之後 Mac 關機也能看照片。

> 這個 QR Code 就像鑰匙，別人拍到就能看你的 Google Drive。分享螢幕或錄影的時候不要打開。

## 怎麼用

1. 在 Google Drive 對照片按「複製連結」
2. 回到 Obsidian 的「即時預覽」，把連結單獨貼在一行

照片出現後，網址會自己收起來。想改網址就點一下照片。

想看大圖，點照片右上角的放大鏡。覺得筆記裡的照片太小，可以到設定改成中或大。

## 先說不方便的地方

- 一定要先有 Mac
- 我只在 Mac、iPhone 和 iPad 上用過，Windows 和 Android 還沒測
- 沒有網路就看不到照片
- 不能從 Obsidian 上傳照片
- 連結要自己一行，和文字寫在一起就不會變成照片

## 權限

外掛拿到的是 Google 的[唯讀權限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)。它不能改你的檔案，也不能改共用設定。

但是它看得到這個帳號能存取的**所有 Drive 檔案**，不只照片。所以請只在你信任的筆記庫裡啟用。照片是外掛直接跟 Google 拿的。

## 其他

免費，[MIT 授權](LICENSE)。QR Code 是用 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT）畫的，其他部分用 Obsidian 內建的 API 和 CodeMirror。

遇到問題請到 [GitHub Issues](https://github.com/vizance/google-drive-image-viewer/issues) 告訴我。

Google Drive 是 Google LLC 的商標。這個外掛和 Google、Obsidian 官方無關。
