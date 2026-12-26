# Build and test

Run `npm ci --ignore-scripts`, `npm run lint`, `npm run build`, and `npm test` with Node 24. For browser acceptance, supply a Playwright installation with Chromium and WebKit via `PLAYWRIGHT_PATH`, optionally set `SCREENSHOTS_DIR`, then run `node scripts/verify-browser.mjs`. The fixtures use the built plugin and CodeMirror with simulated Obsidian UI, OAuth and media responses. The QR code in the screenshots holds a made-up credential. A Google consent screen and both physical devices require separate manual acceptance.

## Lint

`npm run lint` applies the recommended rules from [eslint-plugin-obsidianmd](https://github.com/obsidianmd/eslint-plugin) to `src`. It fails on any warning, and version 1.1.0 has none, so there are no remaining warnings to explain. Do not silence a rule with a disable comment. Fix the code, or adjust the rule in `eslint.config.mjs` and give the reason here.

Two rules differ from the package defaults:

- `obsidianmd/ui/sentence-case` also knows iPhone, iPad, Mac, Google Account, Google Cloud, OAuth and QR. With its default list, the rule asks for “iphone” and “mac”. The Obsidian directory may run it with the defaults and report these names again. In 1.1.0 that means seven warnings: “Google Account”, “Show QR code”, “Hide QR code”, “Pairing QR code”, two descriptions with “iPhone or iPad” and one sentence with “Mac”. They are product names and an acronym, so the capitals are correct. Leave them
- `no-restricted-syntax` reports every `createElement` call. The packaged rule only sees calls on the global `document`, while the directory review lists calls on any document

## Third-party code

`main.js` includes one library, [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 by Kazuhiko Arase, under the MIT license. The build writes its full notice at the top of `main.js`. All other packages are development tools.

## Known limits

The 8 MB image limit is checked after a response has arrived. Obsidian's `requestUrl` returns whole responses and cannot stop a download halfway. The plugin asks for at most 8 MB with a `Range` header, but a server can ignore it. An oversized response is then downloaded and discarded without being decoded or shown.

# 建置與測試

使用 Node.js 24，依序執行 `npm ci --ignore-scripts`、`npm run lint`、`npm run build` 和 `npm test`。若要驗證瀏覽器操作，請準備含 Chromium 和 WebKit 的 Playwright，將 `PLAYWRIGHT_PATH` 指向 Playwright 套件目錄，執行 `node scripts/verify-browser.mjs`。如需保留截圖，可設定 `SCREENSHOTS_DIR`。這些測試會載入建置後的外掛，使用模擬的 Obsidian 介面、Google 授權和圖片回應。截圖裡的 QR Code 使用虛構的登入資料。實際授權和裝置操作需要另外驗證。

## 程式碼檢查

`npm run lint` 用 [eslint-plugin-obsidianmd](https://github.com/obsidianmd/eslint-plugin) 的建議規則檢查 `src`，只要有一個警告就會失敗。1.1.0 沒有任何警告，因此沒有需要說明的剩餘項目。請不要用註解關閉規則。遇到警告時修改程式，或調整 `eslint.config.mjs` 並在這裡寫下理由。

有兩條規則和套件預設值不同：

- `obsidianmd/ui/sentence-case` 多認得 iPhone、iPad、Mac、Google Account、Google Cloud、OAuth 和 QR。預設清單沒有這些名稱，會要求改成「iphone」和「mac」。Obsidian 官方審查可能使用預設值，再次列出這些名稱。以 1.1.0 來說會有 7 個警告：「Google Account」「Show QR code」「Hide QR code」「Pairing QR code」、兩段含「iPhone or iPad」的說明，以及一句含「Mac」的提示。這些是產品名稱和縮寫，現在的大小寫是正確的，請維持原樣
- `no-restricted-syntax` 會抓出所有 `createElement` 呼叫。套件的規則只看得到全域 `document`，官方審查則會列出任何 document 上的呼叫

## 第三方程式碼

`main.js` 只包含一個第三方函式庫：Kazuhiko Arase 的 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4，採 MIT 授權。建置時會把完整的授權聲明寫在 `main.js` 開頭。其他套件都只在開發時使用。

## 已知限制

8 MB 的圖片上限要等回應下載完才檢查。Obsidian 的 `requestUrl` 只會回傳完整的內容，無法中途停止下載。外掛會用 `Range` 標頭要求最多 8 MB，但伺服器可以忽略這個要求。超過上限的內容仍會下載完，接著直接丟棄，不會解碼或顯示。
