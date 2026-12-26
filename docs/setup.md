# Set up Google Drive Image Viewer

[繁體中文](setup.zh-TW.md) · [Back to README](../README.md)

<a name="install"></a>

## Install on Mac and iPhone or iPad

Use Obsidian 1.11.4 or later. Start on your Mac. Repeat step 1 on your iPhone or iPad if you want to view photos there.

1. Open the [official plugin page](https://community.obsidian.md/plugins/drive-image-viewer) and select **Add to Obsidian → Install → Enable**

   You can also open **Settings → Community plugins → Browse**, search for **Google Drive Image Viewer**, then select **Install → Enable**.

2. [Connect Google Drive on your Mac](#mac). You can then [pair your iPhone or iPad](#iphone)

Already using BRAT? Update to the latest version in BRAT. You can keep your current connection.

<details>
<summary>Install with BRAT if the plugin doesn’t appear in search</summary>

1. In Obsidian, open **Settings → Community plugins → Browse**. Search for [BRAT](https://obsidian.md/plugins?id=obsidian42-brat), then select **Install → Enable**
2. Open **Settings → BRAT → Add beta plugin** and enter `vizance/google-drive-image-viewer`
3. Leave GitHub Token blank. Select **Latest version → Add plugin**, then make sure **Google Drive Image Viewer** is enabled

If BRAT is already enabled on your iPhone or iPad, you can also open the [installation QR code](images/brat-install.png) on your Mac and scan it with that device.

</details>

<a name="mac"></a>

## Connect Google Drive on Mac

Before you sign in for the first time, create a Google configuration file for your account. The [read-only permission](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) lets the plugin view and download **all Drive files your account can access**, including files other than photos.

1. Open [Google’s Personal mode setup](https://console.cloud.google.com/auth/overview/personal) with the account you use to view your photos. Select or create a project
2. Create a **Desktop app** client and select **Download JSON**. Keep the JSON file outside your vault and do not share it
3. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in the same Google Cloud project
4. In Obsidian on your Mac, open [**Settings → Google Drive Image Viewer**](images/setup-mac.png). Select **Choose JSON and sign in**, then choose the JSON file. Keep the settings page open
5. Complete authorization in your browser with the same Google account. Return to Obsidian and check that the **Google Drive** row says **Connected on this device**

You can now [paste a photo link into a note](../README.md#how-to-use-it). If you only use a Mac, you’re done.

<details>
<summary>Can’t find Personal mode?</summary>

Follow [Google’s desktop OAuth instructions](https://developers.google.com/workspace/guides/create-credentials#desktop). If the audience is **External** and the publishing status is **Testing**, add your account to **Test users**. In that case, Drive authorization [expires after seven days](https://support.google.com/cloud/answer/15549945).

</details>

<a name="iphone"></a>

## Pair your iPhone or iPad

[Connect Google Drive on your Mac](#mac) first, then make sure the plugin is [installed and enabled](#install) on your iPhone or iPad. Once paired, your iPhone or iPad can load photos even when your Mac is off.

**Anyone who captures the QR code can view your Google Drive.** Do not show it while sharing or recording your screen, and do not take a photo or screenshot of it. Keep the pairing link and any debugging logs from the scan private.

1. On the iPhone or iPad, open the vault where you use the plugin
2. On the Mac, open **Settings → Google Drive Image Viewer** and select [**Show QR code**](images/pair-mac.png)
3. On the iPhone or iPad, open the Camera app, point it at the code and tap the link to open Obsidian
4. This device will be able to view and download all files the account can access in Google Drive. If you scanned the code on your own Mac, select [**Connect**](images/confirm-phone.png)
5. When you see **Connected to Google Drive.**, select **Done** on the Mac

The QR code disappears after 2 minutes. Select **Show QR code** again to create a new one.

If you see **Connect Google Drive?** without having scanned a code, select **Cancel**. Another app or web page opened the link.

<details>
<summary>Enter the code by hand</summary>

If the camera can’t read the QR code, use the steps below. If your Mac already shows **Connect with a code**, start at step 2.

1. On the Mac, select **Show QR code**, then [**Can't scan? Use a code instead**](images/manual-mac.png)
2. Select **Copy encrypted data** on the Mac
3. On the [plugin’s settings page on your iPhone or iPad](images/setup-phone.png), select [**Can't scan? Use a code instead**](images/manual-phone.png)
4. Use Universal Clipboard to paste the encrypted data, then type the code shown on the Mac and select **Connect** within 10 minutes
5. When the iPhone or iPad shows **Connected on this device.**, select **Done** on the Mac

Once you’ve entered all 32 characters, tap the eye beside the pairing code. Compare the two lines with the code on your Mac. Tap it again to hide the code.

If copying fails, press **Command + C** to copy the selected text. To return to the camera instructions, choose **Scan a QR code instead** when available.

If the code expires, select **Show new code** on the Mac. Copy and paste the new encrypted data and enter the new pairing code.

Do not store or send the pairing code and encrypted data together.

</details>

If someone else may have captured the QR code, or both the pairing code and encrypted data, [revoke access](https://myaccount.google.com/connections) immediately. Hiding the code or waiting for it to expire is not enough.

## Disconnect

To disconnect one device, select **Disconnect** in its plugin settings. Select **Cancel** to keep the connection, or select **Disconnect** a second time to confirm. Other paired devices stay connected. To reconnect a Mac, sign in again with your JSON file. To reconnect an iPhone or iPad, pair it with your Mac again.

To revoke the shared authorization for all paired devices, use [Google account connections](https://myaccount.google.com/connections).
