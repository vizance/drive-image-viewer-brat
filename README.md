# Google Drive Image Viewer

[繁體中文](README.zh-TW.md) · By Chi Chu

Paste a Google Drive photo link on its own line in an Obsidian note. The photo appears in your note and can stay **Restricted** in Drive. Only the link syncs with the note, so your vault doesn’t need a second copy of the photo.

[Try the demo](#try-it-without-signing-in) · [Connect Google Drive on Mac](#connect-your-google-drive) · [Pair an iPhone or iPad](#pair-an-iphone-or-ipad)

You need a Mac and a Google account for the first sign-in. Viewing your own photos requires an internet connection.

I used to host images on GitHub, where they were public. My private photos were already in Google Drive, so I made this plugin to use them in my notes without syncing a second copy.

| After pasting the link | Tap the photo to edit the link |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="Live Preview showing the image alone" width="230"> | <img src="docs/images/revealed-phone.png" alt="The original URL appears above the image" width="230"> |

## Try it without signing in

In Obsidian 1.11.4 or later, [install Google Drive Image Viewer](https://community.obsidian.md/plugins/drive-image-viewer) and enable it. If you’re upgrading from 1.0.1, your existing connection stays in place.

In a blank note, switch to **Live Preview** and paste this line on its own.

```text
https://drive-preview.invalid/demo
```

If you see a card titled **My morning**, the plugin can display an image in your note. It draws this card offline, so the demo can’t tell you whether you’re connected to Google Drive.

## Connect your Google Drive

The plugin requests [read-only access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) to **every Drive file your account can access**, including documents. It can view and download those files, but cannot edit them or change sharing permissions. Connect only devices and vaults you trust.

Follow the [Mac setup guide](docs/setup.md#mac) to create a desktop client in Google Cloud and enable the Google Drive API. Keep the downloaded JSON outside your vault. In Obsidian on your Mac, go to **Settings → Google Drive Image Viewer** and select **Choose JSON and sign in**. After signing in, look for **Connected on this device**.

## How to use it

1. In Google Drive, select a photo and choose **Copy link**
2. In Obsidian’s **Live Preview**, paste the link on its own line

The photo replaces the link in Live Preview. Tap the photo to edit the link.

If the handwriting in a photo is hard to read, you have two options.

- **Make all photos larger.** In the plugin settings, change **Image size in notes** from **Small** to **Medium** or **Large**. This affects both Live Preview and Reading view
- **Inspect one photo.** Tap the magnifying glass in the top right. Pinch, double-tap or scroll to zoom, then drag to see details. To close the image, select **Close image**, tap outside the photo or press Esc

To use a photo as a [Bases card cover](docs/images/cards-phone.png), paste one Drive photo link into the cover property. The image size setting doesn’t affect covers.

## Pair an iPhone or iPad

Install and enable version 1.1.0 on both devices. On your iPhone or iPad, open the vault you want to use in Obsidian.

**Stop screen sharing and recording first.** Anyone who captures the QR code can view and download your Drive files.

1. On your connected Mac, open the plugin settings and select **Show QR code**
2. Scan the code on your own Mac with the Camera app on your iPhone or iPad and open the link
3. In Obsidian, select **Connect**. When you see **Connected to Google Drive**, select **Done** on your Mac

Once paired, your device can load photos over the internet even when your Mac is off. If you can’t scan the code, select **Can't scan? Use a code instead** and follow the [manual pairing instructions](docs/setup.md#iphone).

The QR code disappears after two minutes. If someone may have captured it or obtained both the encrypted data and the pairing code, [revoke access through Google](https://myaccount.google.com/connections). Waiting for the code to disappear or selecting **Disconnect** on one device leaves other devices connected.

## Troubleshooting

- **The demo link stays a URL.** Check that the plugin is enabled, switch to Live Preview and paste the link on its own line
- **You see My morning but not your photo.** Check your internet connection. Open the photo in Drive with the same Google account you used for the plugin. Copy the link to that single photo and paste it on its own line
- **You can’t find Show QR code on Mac.** Check the plugin version. Version 1.0.1 has no QR pairing. After updating to 1.1.0, look for **Connected on this device** in the plugin settings. If you’re disconnected, [sign in on your Mac](#connect-your-google-drive)
- **Photos appear on your Mac but not on your phone.** Check that your phone is online and the plugin is enabled in the same vault. If its settings don’t say **Connected on this device**, [pair your phone](#pair-an-iphone-or-ipad)

[Report an issue](https://github.com/vizance/google-drive-image-viewer/issues) with your device, plugin version, the steps you took and whether the demo worked. Leave out private links, credentials and pairing details.

## Where your data stays

Photos stay in Drive. The plugin contacts Google for sign-in, file details and images. Obsidian’s SecretStorage keeps credentials on the device. The plugin cannot upload photos or display Drive photos offline. Windows and Android are untested.

## License

Free under the [MIT license](LICENSE). The plugin uses the Obsidian API and CodeMirror. [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) also uses the MIT license.

Google Drive is a trademark of Google LLC. This plugin is not affiliated with Google or Obsidian.
