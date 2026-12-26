# Google Drive Image Viewer

[繁體中文](README.zh-TW.md)

Paste a Google Drive photo link into Obsidian and the photo shows up right there in your note.

| After pasting the link | After tapping the photo |
| --- | --- |
| <img src="docs/images/live-phone.png" alt="Live Preview showing the image alone" width="230"> | <img src="docs/images/revealed-phone.png" alt="The original URL appears above the image" width="230"> |

## Why I made this

I don’t like keeping images in my Obsidian folder. It keeps growing, and syncing all of it wastes space.

I used to host my images on GitHub, but everything there was public. Then I realized my photos were already in my own Google Drive (and private). Pasting a link should be enough, so I made this plugin.

Your photos don’t have to be public. Your vault only gets that one line with the link, never an image file.

## Install and set up

Install and enable it from the [Obsidian plugin directory](https://community.obsidian.md/plugins/drive-image-viewer).

The first setup has to happen on a Mac. You need to create a sign-in file (JSON) in Google Cloud yourself, then let the plugin read it. Honestly, this is the most annoying part, so I wrote it all down in the [Mac setup guide](docs/setup.md#mac). Keep the JSON file outside your vault.

Once the Mac is ready, select **Show QR code** in the plugin settings. Scan it with your iPhone or iPad camera, then select **Connect** in Obsidian (see the [pairing guide](docs/setup.md#iphone)). After that, photos load even when the Mac is off.

> Treat this QR code like a key. Anyone who captures it can view your Google Drive, so don’t open it while sharing or recording your screen.

## How to use it

1. In Google Drive, choose **Copy link** on a photo
2. Back in Obsidian, switch to **Live Preview** and paste the link on its own line

When the photo appears, the URL hides itself. Tap the photo if you want to edit the URL.

For a bigger view, tap the magnifying glass in the photo’s upper-right corner. If photos look too small in your notes, change the size to Medium or Large in settings.

## The inconvenient parts

- You need a Mac first
- I’ve only used it on Mac, iPhone and iPad. Windows and Android are untested
- No internet, no photos
- You can’t upload photos from Obsidian
- The link needs its own line. It won’t turn into a photo if there’s other text next to it

## Permissions

The plugin gets [read-only access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) from Google. It can’t change your files or their sharing settings.

It can, however, see **every Drive file this account can access**, not only photos. Please enable it only in vaults you trust. Photos come straight from Google to the plugin.

## Everything else

Free, under the [MIT license](LICENSE). QR codes are drawn with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). The rest uses the Obsidian API and CodeMirror that come with Obsidian.

If something breaks, tell me in [GitHub Issues](https://github.com/vizance/google-drive-image-viewer/issues).

Google Drive is a trademark of Google LLC. This plugin is not affiliated with Google or Obsidian.
