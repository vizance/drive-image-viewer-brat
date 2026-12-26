# Google Drive Image Viewer

[繁體中文](README.zh-TW.md)

Paste a Google Drive™ photo link into an Obsidian note to see the photo inline. The photo can stay **Restricted** in Drive. Your vault stores only the link, so there’s no extra attachment to sync.

[Add to Obsidian](https://community.obsidian.md/plugins/drive-image-viewer) · [Connect Google Drive on Mac](docs/setup.md#mac) · [Pair your iPhone or iPad](docs/setup.md#iphone)

## Show a photo in a note

1. In Google Drive, select a photo and choose **Copy link**.
2. In Obsidian, switch to **Live Preview** and paste the link on its own line. The URL disappears when the photo loads.

Click or tap the photo to view or edit its URL. To see a larger preview, select the magnifying glass in the upper-right corner.

| After pasting the link | After tapping the photo |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="Live Preview showing the image alone" width="230"> | <img src="docs/images/revealed-phone.png" alt="The original URL appears above the image" width="230"> |

## Access and privacy

The plugin is free. Viewing private photos requires a Google account and an internet connection. At first sign-in, the plugin reads the Google configuration file (JSON) you select outside your vault to authenticate with Google. It fetches file information and photos directly from Google.

Google’s [read-only permission](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) allows the plugin to view and download **all Drive files your account can access**, including files other than photos. It cannot edit files or change sharing permissions. Enable it only in vaults you trust.

[MIT license](LICENSE) · Uses the Obsidian API and CodeMirror included with Obsidian.

Google Drive is a trademark of Google LLC. This is an independent community plugin.
