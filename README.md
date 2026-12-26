# Google Drive Image Viewer

[繁體中文](README.zh-TW.md)

Paste a Google Drive photo link into Obsidian and see the photo in your note. The photo stays in Drive. You can keep it private. Only the link syncs with your notes.

| After pasting the link | Tap the photo to edit the link |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="Live Preview showing the image alone" width="230"> | <img src="docs/images/revealed-phone.png" alt="The original URL appears above the image" width="230"> |

I used to host images on GitHub. The ones I put there were public, and the photos I wanted to keep private were already in Google Drive. I made this plugin so I could use those photos in my notes without syncing a second copy.

## Try it without signing in

You’ll need Obsidian 1.11.4 or later. Install and enable the plugin on each device you want to use.

- [Install the stable release](https://community.obsidian.md/plugins/drive-image-viewer) for private photos and [manual pairing in 1.0.1](https://github.com/vizance/google-drive-image-viewer/blob/1.0.1/docs/setup.md#iphone)
- [Install with BRAT](docs/BRAT.md) and select **1.1.0-beta.3** to try QR pairing, adjustable image sizes and pinch to zoom

In **Live Preview**, paste the following line into a blank note.

```text
https://drive-preview.invalid/demo
```

You should see a card titled **My morning**. The plugin draws it offline. The link only works inside Obsidian.

## Connect your Google Drive

You’ll need a Mac for the first sign-in.

The plugin requests [read-only access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). It can view and download **every Drive file your account can access**, including documents. It can’t edit files or change sharing permissions. Only connect devices and vaults you trust.

Follow the [Mac setup guide](docs/setup.md#mac) to create a desktop client in Google Cloud and enable the Drive API. Keep the downloaded JSON file outside your vault. In the plugin settings, select **Choose JSON and sign in**. After signing in, look for **Connected on this device**.

## How to use it

1. In Google Drive, select a photo and choose **Copy link**
2. In Obsidian, paste the link on its own line in **Live Preview**

The photo replaces the link on screen. Tap the photo to edit the URL, or tap the magnifying glass in the upper-right corner to see a larger view.

In 1.1.0, **Image size in notes** changes the preview size in Live Preview and Reading view. Choose **Medium** or **Large** to make handwriting easier to read.

For a [Bases card cover](docs/images/cards-phone.png), put one Drive photo link in the property you use for the cover.

## Pair an iPhone or iPad

**Stop screen sharing and recording first.** Anyone who captures the QR code can access your Drive.

With **1.1.0-beta.3** on both devices, select **Show QR code** in the plugin settings on your Mac. Scan it with the Camera app on your iPhone or iPad, then select **Connect** in Obsidian. If you can’t scan it, follow the [manual pairing steps](docs/setup.md#iphone).

Once paired, your device can load photos with your Mac turned off. If you think someone saw the QR code or obtained both manual pairing details, [revoke access through Google](https://myaccount.google.com/connections). The QR code hides after 2 minutes. Neither that timeout nor disconnecting one device revokes the shared authorization.

## If a photo doesn’t appear

Try the demo again. If it works, check your internet connection and open the photo in Drive with the same Google account. Make sure the link points to one photo and is the only text on its line.

The plugin fetches images directly from Google and stores credentials locally in Obsidian’s SecretStorage. It can’t upload photos or show Drive photos offline. Windows and Android are untested.

[Report an issue](https://github.com/vizance/google-drive-image-viewer/issues) with your device, plugin version and the steps you took. Leave out private links, credentials and pairing details.

## License

Free under the [MIT license](LICENSE). Uses the Obsidian API and CodeMirror. [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) also uses the MIT license.

Google Drive is a trademark of Google LLC. This plugin is not affiliated with Google or Obsidian.
