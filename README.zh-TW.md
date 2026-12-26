# Google Drive Image Viewer

[English](README.md) · 作者 Chi Chu

我其實很不喜歡把圖片存在 Obsidian 的資料夾裡。

舉個例子，我會把手寫筆記拍下來存在 Google Drive 裡。假設今天我想在 Obsidian 的日記裡放這張照片，為什麼還要再存一份到 Obsidian？

照片愈放愈多，光是同步這些照片就很浪費空間。

我原本用 GitHub 當圖床。可是放在那裡的圖片是公開的，有些自己寫的東西我並不想公開。

後來我就在想，既然照片都已經在我的 Google Drive 裡了...

**那我可不可以只貼連結，就直接在 Obsidian 裡看到照片？**

所以我做了 Google Drive Image Viewer 這個外掛。

第一版做出來的時候，已經可以在 Mac 上看到照片了。可是我又覺得有一個缺點...每張照片上面都會多一長串網址。

我平常看筆記的時候，其實只想看到照片就好了。

所以後來就改成下面左圖的樣子。哪天想看原來的網址，再點一下照片就好 (右圖)。

| 平常看筆記的時候 | 點一下圖片後 |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="示範筆記裡只顯示 My morning 這張圖" width="230"> | <img src="docs/images/revealed-phone.png" alt="點一下圖，原來的網址就出現在上方" width="230"> |

## 怎麼用

你可以先跟我做個小實驗，不用登入 Google。

先到 [Obsidian 外掛商店](https://community.obsidian.md/plugins/drive-image-viewer)安裝 Google Drive Image Viewer。安裝完記得把外掛打開 (需要 Obsidian 1.11.4 以上版本)。

接下來開一篇空白筆記，切換到「即時預覽」(Live Preview)。把下面這個網址單獨貼在一行。

```text
https://drive-preview.invalid/demo
```

你應該會看到跟上面左圖一樣的 **My morning**。請你點一下這張圖，剛才貼上去的網址就會跑出來。

如果貼上去還是只看到網址，先確認外掛有打開，再看看那一行有沒有其他文字。

## 怎麼換成我自己的照片？

剛才那張圖是我放在外掛裡給你試用的，沒連網也看得到。要換成你自己的照片，就得先在 Mac 上登入 Google Drive。

老實說，這是整個過程中最麻煩的地方。

你得自己到 Google Cloud 建立一個電腦版用戶端、下載 JSON 檔，還要啟用 Google Drive API。我把整個過程寫在 [Mac 設定教學](docs/setup.zh-TW.md#mac)裡。

授權前有件事要先跟你說。雖然我只是想看照片，可是 Google Drive 的[唯讀權限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)也包括文件跟試算表。

**只要是這個帳號在 Google Drive 裡看得到的檔案，外掛都可以讀取和下載。**

外掛沒辦法上傳照片、修改檔案或更改共用設定。請只在你信任的裝置和筆記庫使用。

回到 Obsidian 的設定，找到 **Google Drive Image Viewer**。點 **Choose JSON and sign in** 選取剛才下載的檔案。登入後看到 **Connected on this device** 就設定好了。

JSON 檔記得留著，放在筆記庫以外的地方。哪天不小心按到 **Disconnect**，重新登入還會用到它。

接下來就跟剛才貼示範圖一樣。

1. 到 Google Drive 找一張照片，按「複製連結」。照片的共用設定維持「受限制」就好
2. 回到 Obsidian 的「即時預覽」，把連結單獨貼在一行

這樣你在筆記裡看到的是照片，實際存進筆記的就只有那一行網址。

如果你跟我一樣放的是手寫筆記，字太小看不清楚怎麼辦？

點一下照片右上角的放大鏡。在手機上還可以用兩根手指放大來看。看完點照片外面或按 **Close image** 就可以關掉。

如果每一張都得放大才看得清楚，那就直接到外掛設定的 **Image size in notes** 把 **Small** 改成 **Medium** 或 **Large**。即時預覽跟閱讀模式裡的照片都會跟著變大。

我自己也會用 Obsidian 的 Bases 來看照片。把同一個連結貼在你拿來當封面的欄位裡，就可以[像這樣看到一張張照片](docs/images/cards-phone.png)。

## iPhone 跟 iPad 也看得到嗎？

可以。而且配對完就算把 Mac 關機，手機跟平板只要有網路還是看得到照片。

我自己測試的時候就碰到一個問題。Mac 明明已經連上 Google Drive 了，怎麼找都找不到 QR Code。

後來才發現我的 Mac 裝的是 1.0.1 (這一版根本就沒有 QR Code...)。

所以請你先確認兩邊都裝好 1.1.0，也都開啟了外掛。原本用 1.0.1 的人直接更新就好，不用重新登入。

**如果你正在錄影或分享螢幕，請先關掉。拍到這個 QR Code 的人就能讀取和下載你 Google Drive 裡的檔案。**

1. 在 iPhone 或 iPad 的 Obsidian 打開你要用的筆記庫
2. 在 Mac 的外掛設定裡按 **Show QR code**
3. 用 iPhone 或 iPad 的「相機」掃自己 Mac 上的 QR Code。點一下出現的連結，回到 Obsidian 按 **Connect**
4. 看到 **Connected to Google Drive** 後，回到 Mac 按 **Done**

如果相機一直掃不到，還可以[手動配對](docs/setup.zh-TW.md#iphone)。

萬一有人拍到 QR Code，或是同時拿到你手動配對用的加密資料和配對碼，請到 [Google 帳戶撤銷授權](https://myaccount.google.com/connections)。

QR Code 雖然 2 分鐘後就會消失，已經連上的裝置還是能看你的檔案。按 **Disconnect** 也只會讓你手上這台裝置斷線。

## 貼了連結，怎麼還是看不到照片？

你可以先把[前面的示範連結](#怎麼用)貼進同一篇筆記試試看。

看得到示範圖，卻看不到自己的照片？先確認有連上網路。再用剛才登入外掛的 Google 帳號到 Drive 打開那張照片，重新複製單張照片的連結。

如果 Mac 看得到照片，手機卻看不到呢？請到手機的外掛設定看一下有沒有 **Connected on this device**。筆記裡的網址會跟著同步，登入資料不會。

至於 Windows 跟 Android，我還沒測試過。

有問題可以到 [GitHub Issues](https://github.com/vizance/google-drive-image-viewer/issues) 跟我說。告訴我你用哪台裝置、外掛版本、做到哪一步，還有看不看得到 My morning 這張圖。請不要貼私人照片連結、JSON 檔或配對資料。

---

外掛直接跟 Google 連線，取得授權、檔案資訊和照片。登入資料存在各台裝置的 Obsidian SecretStorage 裡。

這個外掛免費，採用 [MIT 授權](LICENSE)。我用 Obsidian API 和 CodeMirror 開發，用 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) 產生 QR Code。

Google Drive 是 Google LLC 的商標。這個外掛和 Google、Obsidian 官方無關。
