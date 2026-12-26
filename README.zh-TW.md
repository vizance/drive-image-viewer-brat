# Google Drive Image Viewer

[English](README.md)

把 Google Drive™ 的照片連結貼進 Obsidian，就能直接在筆記裡看照片。照片可以維持「受限制」，筆記庫只存連結，不會多出一份圖片附件。

[從 Obsidian 商店安裝](https://community.obsidian.md/plugins/drive-image-viewer) · [在 Mac 連接 Google Drive](docs/setup.zh-TW.md#mac) · [配對 iPhone 或 iPad](docs/setup.zh-TW.md#iphone)

## 在筆記裡顯示照片

1. 在 Google Drive 選一張照片，按「複製連結」。
2. 在 Obsidian 切到「即時預覽」，找一個空白行，只貼上連結。照片載入後，網址就會收起來。

點一下照片就能查看或編輯原網址。想看大圖，點照片右上角的放大鏡。

| 貼上連結後 | 點一下照片後 |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="即時預覽只顯示圖片" width="230"> | <img src="docs/images/revealed-phone.png" alt="點圖片後，原網址出現在圖片上方" width="230"> |

## 權限與隱私

外掛免費使用。預覽私人照片需要 Google 帳號和網路連線。首次登入時，外掛會讀取你在筆記庫外選取的 Google 設定檔（JSON），向 Google 驗證身分，之後直接向 Google 取得檔案資訊和照片。

Google 的[唯讀權限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)允許外掛查看及下載**帳號可存取的所有 Drive 檔案**，不限於照片。外掛無法修改檔案或變更共用權限。請只在你信任的筆記庫中啟用。

[MIT 授權](LICENSE) · 使用 Obsidian 內建的 API 和 CodeMirror。

Google Drive 是 Google LLC 的商標。本外掛由社群獨立開發。
