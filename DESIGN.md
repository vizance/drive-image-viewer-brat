# Google Drive Image Viewer settings

## Who uses this page

Someone who already sees photos on their Mac opens settings with an iPhone or iPad in hand. They need to know whether this device is connected, where to find the QR code and what to do after scanning it.

## Colour

Use Obsidian’s theme. The page uses `--background-primary`, and each native setting row uses `--setting-items-background`. Use `--text-normal` for actions and steps, `--text-muted` for hints and timers, and a mix of 65% `--text-accent` with 35% `--text-normal` for method switches. Older engines fall back to the theme accent. Keep Obsidian’s own primary button colours. Use `--background-modifier-border` for separators. Red is reserved for errors and the final disconnect confirmation. Pairing codes must scan in both themes, so the canvas always uses black (#000) on white (#fff).

## Type

Keep the host’s interface font, page title, row labels and descriptions. Use `--font-ui-medium` for steps and `--font-ui-small` for hints and timers. Method headings use 1.4 em at weight 650. Inputs use 16 px. The manual code uses a monospace face at weight 600, up to 1.4 em, sized to fit two lines. Use tabular digits for timers.

## Spacing and shape

Use the host row padding and corner radius. Separate steps by 14 px. Use a 24 px circle for each number and indent the step text by 36 px. Give buttons and fields a minimum height of 44 px. At 520 px of available panel width, place the steps beside the QR code. In narrower panels, put the QR code and timer above the steps. Scroll just enough to bring them into view when the user opens or returns to the QR code. Allow a 28 px column gap and a 20 px gap when stacked. Keep the code square and reserve its space when hidden.

## Components

Use a native Setting row for the connection, pairing, image size and demo. Keep the active method inside the pairing row. Number the steps in reading order. Keep the steps and code in `.div-auth-panel`. Use a plain **Done** button to close the panel and a text button (`.div-auth-link`) to switch methods. The 20 px eye icon sits in a 44 px button (`.div-auth-eye`) inside the code field. Only show the two-line copy of a complete code when the eye is open. Use the same four groups per line on both devices. Both text and eye buttons have a 2 px keyboard focus outline. Show copy feedback and errors beside the action that triggered them. Clear the missing-fields message once both fields contain text.

## Limits

- Use one primary action per state. Keep **Disconnect** neutral until the user confirms and focus **Cancel** first. Avoid placing the destructive action under the previous pointer position
- Show the screen-sharing warning before revealing the QR code. While pairing, put the privacy notice above the QR code. Leave four white modules around it
- Hide the QR code after two minutes. If focus was in the replaced panel, move it to **Show QR code**. Manual pairing details expire ten minutes after creation. A hidden code does not revoke access
- Show one method at a time. Clear sensitive fields and pixels when leaving the relevant view

## Wording

Use English, sentence case and the device names “Mac” and “iPhone or iPad”. Use **Show QR code** on the Mac, **Connect** on the receiving device and **Can't scan? Use a code instead** on both. Use **Scan a QR code instead** to go back. Start with Mac sign-in. Explain Drive access before the user confirms a scan. For an expired manual code, direct the user to **Show new code** and ask for fresh encrypted data and a fresh code.
