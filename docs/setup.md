# Set up Google Drive Image Viewer

[繁體中文](setup.zh-TW.md) · [Back to README](../README.md)

<a name="install"></a>

## Install on Mac and iPhone or iPad

Use Obsidian 1.11.4 or later. Start on your Mac. Repeat step 1 on your iPhone or iPad if you want to view photos there.

1. Open the [official plugin page](https://community.obsidian.md/plugins/drive-image-viewer) and select **Add to Obsidian → Install → Enable**.

   You can also open **Settings → Community plugins → Browse**, search for **Google Drive Image Viewer**, then select **Install → Enable**.

2. [Connect Google Drive on your Mac](#mac). You can then [pair your iPhone or iPad](#iphone).

Already using BRAT? Update to the latest version in BRAT. You can keep your current connection.

<details>
<summary>Install with BRAT if the plugin doesn’t appear in search</summary>

1. In Obsidian, open **Settings → Community plugins → Browse**. Search for [BRAT](https://obsidian.md/plugins?id=obsidian42-brat), then select **Install → Enable**.
2. Open **Settings → BRAT → Add beta plugin** and enter `vizance/google-drive-image-viewer`.
3. Leave GitHub Token blank. Select **Latest version → Add plugin**, then make sure **Google Drive Image Viewer** is enabled.

If BRAT is already enabled on your iPhone or iPad, you can also open the [installation QR code](images/brat-install.png) on your Mac and scan it with that device.

</details>

<a name="mac"></a>

## Connect Google Drive on Mac

Before you sign in for the first time, create a Google configuration file for your account. The [read-only permission](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) lets the plugin view and download **all Drive files your account can access**, including files other than photos.

1. Open [Google’s Personal mode setup](https://console.cloud.google.com/auth/overview/personal) with the account you use to view your photos. Select or create a project.
2. Create a **Desktop app** client and select **Download JSON**. Keep the JSON file outside your vault and do not share it.
3. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in the same Google Cloud project.
4. In Obsidian on your Mac, open [**Settings → Google Drive Image Viewer**](images/setup-mac.png). Select **Choose JSON and sign in**, then choose the JSON file. Keep the settings page open.
5. Complete authorization in your browser with the same Google account. Return to Obsidian and check that the **Google Drive** row says **Connected on this device.**

You can now [paste a photo link into a note](../README.md#show-a-photo-in-a-note). If you only use a Mac, you’re done.

<details>
<summary>Can’t find Personal mode?</summary>

Follow [Google’s desktop OAuth instructions](https://developers.google.com/workspace/guides/create-credentials#desktop). If the audience is **External** and the publishing status is **Testing**, add your account to **Test users**. In that case, Drive authorization [expires after seven days](https://support.google.com/cloud/answer/15549945).

</details>

<a name="iphone"></a>

## Pair your iPhone or iPad

[Connect Google Drive on your Mac](#mac) first, then open **Settings → Google Drive Image Viewer** on both devices. Once paired, your iPhone or iPad can load photos even when your Mac is off.

1. On the Mac, select **Start pairing → Copy encrypted data**.
2. Use Universal Clipboard to paste the data into **Encrypted data** on the [plugin’s pairing screen on your iPhone or iPad](images/setup-phone.png).
3. Enter the **Pairing code** shown on the Mac and select **Finish pairing** within 10 minutes.
4. When the iPhone or iPad shows **Connected on this device.**, select **Hide pairing details** on the Mac.

Do not take a screenshot or store or send the pairing code and encrypted data together. If both are exposed, revoke access immediately.

## Disconnect

To disconnect one device, find **Disconnect this device** in its plugin settings and select **Disconnect**. To revoke the shared authorization for all paired devices, use [Google account connections](https://myaccount.google.com/connections).
