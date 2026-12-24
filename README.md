# Drive Image Viewer

[繁體中文](README.zh-TW.md)

Paste a private Google Drive image link on its own line in Obsidian. Live Preview shows the photo, and a tap reveals the original URL. You can also use a Drive link as a Bases card cover. Your vault syncs the link without an extra image attachment.

**Version 0.1.4** · Obsidian 1.11.4 or later · Mac and iPhone · [Latest release](https://github.com/vizance/google-drive-image-viewer/releases/latest)

| Live Preview | After tapping the image |
| --- | --- |
| ![Demo with the URL hidden](docs/images/live-phone.png) | ![Demo with the URL ready to edit](docs/images/revealed-phone.png) |

The screenshots use a simulated Obsidian interface and sample data. You can try the demo before connecting your Google account.

## Install on each device

Install [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) separately on your Mac and iPhone.

1. Open **Settings → Community plugins → Browse**. Find **BRAT**, then select **Install → Enable**.
2. Open **Settings → BRAT → Add beta plugin** and paste this repository address.

   ```text
   vizance/google-drive-image-viewer
   ```

3. Leave the GitHub token field blank. Select **Latest version → Add plugin**, then enable **Drive Image Viewer**.

Alternatively, open [the installation QR code](docs/images/brat-install.png) on your Mac and scan it with your iPhone after enabling BRAT. If you use [Obsidian Sync](https://obsidian.md/help/sync/settings), you can leave both community plugin sync options off on iPhone.

**Updating an existing installation?** Use BRAT to check for updates. Your saved connection and notes carry over. If the old interface stays visible, turn Drive Image Viewer off and back on.

For a manual Mac installation, download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/vizance/google-drive-image-viewer/releases/latest). Put them in `<vault>/.obsidian/plugins/drive-image-viewer/`, restart Obsidian, and enable the plugin. Do not choose the automatically generated Source code archives.

## Try the demo

Open **Settings → Drive Image Viewer → Copy demo link**, then paste the link on its own line in a note. You can also paste this address directly.

```text
https://drive-preview.invalid/demo
```

The plugin draws this demo locally. You do not need to sign in or open the address in a browser.

## Connect Google Drive on Mac

The requested `drive.readonly` permission allows viewing and downloading **all Drive files your account can access**, including files that are not images. Use your own account and trusted devices and plugins. Read more about [Google Drive authorization scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview/personal) with the account that holds your images. In [Personal mode](https://support.google.com/cloud/answer/15544987?hl=en), only the project creator can sign in. Choose **Desktop app**, create the client and select **Download JSON** right away.
2. Keep the JSON outside your vault and do not share it. In the same Google Cloud project, enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
3. On your Mac, open **Settings → Drive Image Viewer** and select **Choose JSON and sign in**. Choose the JSON file and keep the settings page open.
4. Authorize the same Google account in your browser. Return to Obsidian and look for **Connected to Google Drive**.

If Personal mode is unavailable, follow Google's [desktop OAuth instructions](https://developers.google.com/workspace/guides/create-credentials#desktop). For an External app in Testing, add yourself as a test user. This Drive authorization expires after seven days. Personal mode is not subject to that limit. See [Google's publishing status guidance](https://support.google.com/cloud/answer/15549945?hl=en).

![Illustrated Mac setup](docs/images/setup-mac.png)

## Show a private photo

Copy the sharing URL for a single JPG or PNG in Drive. Keep its access set to **Restricted**, then paste the URL alone on a line in a note.

- In **Live Preview**, click or tap the photo to edit the link. Move the cursor to another line to hide it.
- On Mac, hover over the photo to reveal the magnifier. On iPhone, tap the magnifier directly. **Zoom in** [enlarges the loaded preview](docs/images/zoom-mac.png). Tap the enlarged image or press Esc to return.
- In [Reading view](docs/images/demo-phone.png), select a real photo to open it in Drive. **Source mode** shows the original Markdown.

## Use a photo in Bases

1. In the note's properties, paste a single plain Drive URL into a text field such as `cover`. An existing cover field works too.
2. Open the `.base` file in its own tab. In the [Cards view](https://obsidian.md/help/bases/views/cards), set **Image property** to that field.
3. Check the cover and click the card to open the note. You can test with the demo URL first. Table cells and embedded Bases are not supported in this version.

<img src="docs/images/cards-phone.png" alt="Illustrated Bases cards on iPhone" width="280">

## Pair your iPhone

Connect on your Mac first, then open the plugin settings on both devices.

1. On Mac, select **Pair iPhone → Copy encrypted data**.
2. Paste it into **Encrypted data** on iPhone using Universal Clipboard.
3. Manually enter the **Pairing code** shown on your Mac. Select **Finish pairing** within 10 minutes.
4. Wait for **Connected to Google Drive**, then select **Hide pairing details** on Mac. Open the same note on your iPhone. Your Mac can now be offline. Your iPhone still needs internet access to load private images.

**Keep the code and encrypted data separate.** Never screenshot them or share them together. The ten-minute limit only controls import. If both are exposed, [revoke access immediately](https://myaccount.google.com/connections).

<img src="docs/images/setup-phone.png" alt="Illustrated iPhone pairing" width="280">

## Troubleshooting and privacy

- **Only a link appears.** Paste the URL on its own line outside code blocks and lists. Paste a link instead of clipboard image data to avoid creating attachments. Folder links, shortcuts and Google Photos links are unsupported.
- **A preview fails.** Open the photo with the same account in Drive, check that the Drive API is enabled, then select **Retry** or run **Refresh image previews**. If authorization expired, sign in again and pair the phone again.
- **HEIC or large images.** Drive thumbnails are preferred. HEIC, HEIF, TIFF and BMP require a thumbnail. Without one, only JPEG, PNG, GIF, WebP and AVIF originals under 8 MiB are attempted, with a 16-megapixel limit when dimensions are known.
- **Performance.** The plugin loads nearby previews, processes up to two at once and releases previews as you scroll away. It does not scan your entire vault.

The plugin contacts Google for authorization, Drive file information and images. Native cards can also request the cover URL directly. Synced or shared notes contain links with file IDs. System caches may exist outside the vault. The plugin cannot change Drive sharing settings.

Authorization is stored locally via [Obsidian SecretStorage](https://docs.obsidian.md/plugins/guides/secret-storage). **Disconnect this device** clears the connection on that device only. Both devices share one grant. [Revoke it in your Google Account](https://myaccount.google.com/connections) to withdraw access on both devices.

## Account, network and license

Drive Image Viewer is free. To preview your images, you need your own Google account, a desktop OAuth client, and an internet connection. The first time you authorize the plugin on a Mac, select a JSON file stored outside your vault so the plugin can read its authorization settings. After you sign in through your browser, a temporary local server on your Mac receives the response from Google. The plugin uses no analytics or relay server.

The plugin is released under the [MIT license](LICENSE). At runtime, it uses Obsidian’s built-in API and CodeMirror without bundling additional third-party libraries.

## Build and test

Run `npm ci --ignore-scripts`, `npm run build`, and `npm test` with Node 24. For browser acceptance, supply a Playwright installation with Chromium and WebKit via `PLAYWRIGHT_PATH`, optionally set `SCREENSHOTS_DIR`, then run `node scripts/verify-browser.mjs`. The fixtures use the built plugin and CodeMirror with simulated Obsidian UI, OAuth and media responses. A Google consent screen and both physical devices require separate manual acceptance.
