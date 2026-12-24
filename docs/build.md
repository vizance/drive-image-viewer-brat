# Build and test

Run `npm ci --ignore-scripts`, `npm run build`, and `npm test` with Node 24. For browser acceptance, supply a Playwright installation with Chromium and WebKit via `PLAYWRIGHT_PATH`, optionally set `SCREENSHOTS_DIR`, then run `node scripts/verify-browser.mjs`. The fixtures use the built plugin and CodeMirror with simulated Obsidian UI, OAuth and media responses. A Google consent screen and both physical devices require separate manual acceptance.

# 建置與測試

使用 Node.js 24，依序執行 `npm ci --ignore-scripts`、`npm run build` 和 `npm test`。若要驗證瀏覽器操作，請準備含 Chromium 和 WebKit 的 Playwright，將 `PLAYWRIGHT_PATH` 指向 Playwright 套件目錄，執行 `node scripts/verify-browser.mjs`。如需保留截圖，可設定 `SCREENSHOTS_DIR`。這些測試會載入建置後的外掛，使用模擬的 Obsidian 介面、Google 授權和圖片回應。實際授權和裝置操作需要另外驗證。
