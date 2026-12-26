import { Platform, PluginSettingTab, Notice, requestUrl, requireApiVersion, Setting, type Plugin, type SettingDefinitionItem } from 'obsidian';
import { AuthError, desktopClient, exchange, explain, TOKEN_URL, type Exchange } from './auth-core';
import { signIn } from './auth-loopback';
import { LocalSession } from './auth-state';
import { drawQr, notices, pairingLink, PairModal, QR_VISIBLE, readPairing, type Pair } from './pair-qr';
import { readImageSize, type ImageSetting } from './settings-data';

const demo = 'https://drive-preview.invalid/demo';
const post: Exchange = async body => {
  const result = await requestUrl({
    url: TOKEN_URL, method: 'POST', contentType: 'application/x-www-form-urlencoded',
    body: body.toString(), throw: false,
  });
  return { status: result.status, data: result.json as unknown };
};

export class AuthController {
  private readonly state: LocalSession;
  private readonly tab: DriveSettings;
  private dialog?: PairModal;

  constructor(private plugin: Plugin, onChange: () => void, images: ImageSetting) {
    this.state = new LocalSession(plugin.app.secretStorage, post, () => {
      this.tab.updateConnection();
      onChange();
    });
    this.tab = new DriveSettings(plugin, this.state, images);
  }
  setup() { this.plugin.addSettingTab(this.tab); }
  connected = () => this.state.connected();
  token = (rejected?: string) => this.state.token(rejected);

  /** A scanned link, or one opened by any other app or web page. It never connects by itself. */
  receive(params: Record<string, unknown>) {
    if (Platform.isDesktopApp) { new Notice(notices.desktop); return; }
    // The open dialog keeps its own details, so another page cannot swap in someone else's account.
    if (this.dialog && !this.dialog.closed) return;
    if (this.state.connected()) { new Notice(notices.already); return; }
    const pair = readPairing(params);
    if (!pair) { new Notice(notices.invalid); return; }
    this.dialog = new PairModal(this.plugin.app, this.state, pair);
    this.dialog.open();
  }
  dispose() {
    this.dialog?.close();
    this.tab.hide();
    this.state.dispose();
  }
}

type Look = 'plain' | 'cta' | 'warning';
function action(row: Setting, label: string, run: () => void, look: Look = 'plain') {
  let el!: HTMLButtonElement;
  row.addButton(btn => {
    btn.setButtonText(label).onClick(run);
    if (look === 'cta') btn.setCta();
    // setDestructive needs Obsidian 1.13. The class works in every supported version.
    if (look === 'warning') btn.buttonEl.classList.add('mod-warning');
    el = btn.buttonEl;
  });
  return el;
}
function password(row: Setting, label: string, limit: number) {
  let el!: HTMLInputElement;
  row.setClass('div-auth-field').addText(text => { el = text.inputEl; });
  const attrs = { type: 'password', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
    spellcheck: 'false', maxlength: String(limit), 'aria-label': label };
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

type Say = (text: string, failed?: boolean) => void;
type OnClear = (undo: () => void) => void;
/** One settings row. Obsidian 1.13 and later renders it from the definition, display() on earlier versions. */
interface Row {
  name: string;
  desc: string | DocumentFragment;
  searchable: boolean;
  render: (row: Setting) => () => void;
}
const googleAccount = 'https://myaccount.google.com/connections';

class DriveSettings extends PluginSettingTab {
  private operation?: AbortController;
  private pairing?: Pair;
  private expiration?: number;
  private sayPairing?: Say;
  private visible = false;
  private readonly rendered = new Set<() => void>();
  constructor(plugin: Plugin, private state: LocalSession, private images: ImageSetting) { super(plugin.app, plugin); }

  updateConnection() {
    if (!this.state.connected()) this.endPairing();
    this.refresh();
  }

  private refresh() {
    if (requireApiVersion('1.13.0')) this.update();
    else if (this.visible) this.renderPage();
  }
  override getSettingDefinitions(): SettingDefinitionItem[] {
    return [{ type: 'group', cls: 'div-auth', items: this.rows() }];
  }
  // Called by Obsidian before 1.13 only.
  override display() { this.renderPage(); }
  private renderPage() {
    this.visible = true;
    this.clearRows();
    this.containerEl.replaceChildren();
    const panel = this.containerEl.createDiv({ cls: 'div-auth' });
    for (const { name, desc, render } of this.rows()) render(new Setting(panel).setName(name).setDesc(desc));
  }
  override hide() {
    this.visible = false;
    this.endPairing();
    this.clearRows();
    this.containerEl.replaceChildren();
  }

  private clearRows() { for (const clear of this.rendered) clear(); }
  private endPairing() {
    this.pairing = undefined;
    if (this.expiration !== undefined) window.clearTimeout(this.expiration);
    this.expiration = undefined;
  }

  /** Obsidian reuses a row's element between renders, so everything outside its control area is undone here. */
  private row(name: string, desc: string | DocumentFragment, build: (row: Setting, onClear: OnClear) => void, searchable = true): Row {
    return { name, desc, searchable, render: row => {
      const undo: (() => void)[] = [];
      const clear = () => {
        this.rendered.delete(clear);
        for (const step of undo.splice(0)) step();
      };
      this.rendered.add(clear);
      build(row, step => { undo.push(step); });
      return clear;
    } };
  }

  /** A line below the description that screen readers announce. */
  private status(row: Setting, onClear: OnClear): Say {
    const el = row.infoEl.createDiv({ cls: 'div-auth-status', attr: { role: 'status', 'aria-live': 'polite' } });
    onClear(() => el.remove());
    return (text, failed = false) => {
      el.textContent = text;
      el.classList.toggle('div-auth-error', failed);
    };
  }

  /** One operation at a time. Leaving or redrawing the row stops it. */
  private task(row: Setting, onClear: OnClear) {
    const say = this.status(row, onClear);
    onClear(() => {
      this.operation?.abort();
      this.operation = undefined;
    });
    const run = async (btn: HTMLButtonElement, hint: string, work: (signal: AbortSignal) => Promise<void>) => {
      if (this.operation) return;
      const op = new AbortController();
      this.operation = op;
      btn.disabled = true;
      say(hint);
      const stop = action(row, 'Cancel', () => this.refresh());
      try {
        await work(op.signal);
      } catch (e) {
        if (!op.signal.aborted) say(explain(e), true);
      } finally {
        if (this.operation === op) this.operation = undefined;
        btn.disabled = false;
        stop.remove();
      }
    };
    return { say, run };
  }

  private rows(): Row[] {
    const connected = this.state.connected();
    return [
      this.row('Google Drive', connected ? 'Connected on this device.' : 'Not connected on this device.', () => {}),
      ...(connected ? this.connectedRows() : Platform.isDesktopApp ? this.desktopRows() : this.mobileRows()),
      this.row('Image size in notes', 'Applies to Live Preview and Reading view. Bases card covers stay the same.', (row, onClear) => {
        const say = this.status(row, onClear);
        row.addDropdown(list => {
          list.addOptions({ small: 'Small', medium: 'Medium', large: 'Large' }).setValue(this.images.size)
            .onChange(value => {
              this.images.set(readImageSize({ imageSize: value }))
                .then(() => say(''), () => say('Could not save the image size. Try again.', true));
            });
          list.selectEl.setAttribute('aria-label', 'Image size in notes');
        });
      }),
      this.row('Try the demo', createFragment(desc => {
        desc.append('Paste the link on its own line in Live Preview or Reading view. No sign-in required.');
        desc.createDiv().createEl('code', { text: demo });
      }), (row, onClear) => {
        const say = this.status(row, onClear);
        action(row, 'Copy demo link', () => {
          void this.copy(demo, say, 'Copied. Paste the link on a blank line in a note.');
        });
      }),
    ];
  }

  private desktopRows(): Row[] {
    return [
      this.row('1. Create a Google OAuth client', 'Choose Desktop app and download the JSON file. Keep the file outside your vault.', row => {
        action(row, 'Open Google Cloud', () => { window.open('https://console.cloud.google.com/auth/overview/personal', '_blank'); });
      }),
      this.row('2. Turn on the Google Drive API', 'Use the same Google Cloud project as in step 1.', row => {
        action(row, 'Open API page', () => { window.open('https://console.cloud.google.com/apis/library/drive.googleapis.com', '_blank'); });
      }),
      this.row('3. Sign in with the JSON file', 'Sign in to the account that holds your images. Read-only access lets this plugin view and download all files in your Google Drive, so use it only on your own devices and in vaults you trust.', (row, onClear) => {
        const { run } = this.task(row, onClear);
        const input = row.controlEl.createEl('input', { attr: { type: 'file', accept: '.json,application/json' } });
        input.hidden = true;
        const start = action(row, 'Choose JSON and sign in', () => input.click(), 'cta');
        input.onchange = () => {
          const file = input.files?.[0];
          input.value = '';
          if (!file || !Platform.isDesktopApp) return;
          void run(start, 'Finish signing in to Google in your browser, then return here.', signal => this.signIn(file, signal));
        };
      }),
    ];
  }

  private async signIn(file: File, signal: AbortSignal) {
    if (file.size > 32768) throw new AuthError('This file is too large. Choose the Desktop app JSON file from Google Cloud.');
    const credentials = desktopClient(await file.text());
    if (signal.aborted) return;
    const flow = await signIn(credentials, signal, async url => {
      // Do not send OAuth to Obsidian's optional in-app web viewer.
      const { shell } = await import('electron');
      if (!signal.aborted) await shell.openExternal(url);
    });
    if (signal.aborted) return;
    const verified = await exchange(post, credentials, flow);
    if (!signal.aborted) this.state.accept(verified);
  }

  private mobileRows(): Row[] {
    let packet: HTMLInputElement;
    return [
      this.row('Pair with your Mac', 'On your Mac, open the plugin settings and select Start pairing, then Show QR code. Scan it with the Camera app, or enter the details below. Read-only access lets this plugin view and download all files in your Google Drive. Use it only on your own devices and in vaults you trust.', row => {
        row.setHeading();
      }),
      this.row('Encrypted data', 'On your Mac, select Start pairing, open Pair without scanning, then select Copy encrypted data. Paste it here using Universal Clipboard.', (row, onClear) => {
        const field = packet = password(row, 'Encrypted data', 12000);
        onClear(() => { field.value = ''; });
      }),
      this.row('Pairing code', 'Type the code shown on your Mac. Hyphens are optional.', (row, onClear) => {
        const { say, run } = this.task(row, onClear);
        const code = password(row, 'Pairing code', 128);
        onClear(() => { code.value = ''; });
        const toggle = action(row, 'Show code', () => {
          const reveal = code.type === 'password';
          code.type = reveal ? 'text' : 'password';
          toggle.textContent = reveal ? 'Hide code' : 'Show code';
          toggle.setAttribute('aria-pressed', String(reveal));
        });
        toggle.setAttribute('aria-pressed', 'false');
        const submit = action(row, 'Finish pairing', () => {
          const encrypted = packet.value;
          const key = code.value;
          if (!encrypted.trim() || !key.trim()) { say('Enter both the encrypted data and the pairing code.', true); return; }
          if (code.type === 'text') toggle.click();
          packet.value = '';
          code.value = '';
          void run(submit, 'Checking access with Google…', signal => this.state.link(encrypted, key, signal));
        }, 'cta');
        code.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
      }),
    ];
  }

  private connectedRows(): Row[] {
    const rows: Row[] = [];
    const pairing = this.pairing;
    if (Platform.isDesktopApp) {
      rows.push(this.row('Pair an iPhone or iPad', 'Show the same photos on another device. It connects on its own, even when this Mac is off.', (row, onClear) => {
        const { say, run } = this.task(row, onClear);
        this.sayPairing = say;
        if (pairing) {
          action(row, 'Hide pairing details', () => {
            this.endPairing();
            this.refresh();
          });
          return;
        }
        const start = action(row, 'Start pairing', () => {
          void run(start, 'Preparing pairing details…', signal => this.startPairing(signal));
        }, 'cta');
      }));
      if (pairing) rows.push(...this.pairingRows(pairing));
    }
    rows.push(this.row('Disconnect this device', createFragment(desc => {
      desc.append('Removes access on this device only. To revoke access on all devices, open your ');
      desc.createEl('a', { text: 'Google Account', attr: { href: googleAccount, target: '_blank', rel: 'noopener noreferrer' } });
      desc.append('.');
    }), (row, onClear) => {
      const say = this.status(row, onClear);
      action(row, 'Disconnect', () => {
        try { this.state.disconnect(); }
        catch { say('Could not disconnect this device. Revoke access in your Google Account.', true); }
      }, 'warning');
    }));
    return rows;
  }

  private async startPairing(signal: AbortSignal) {
    const { packet, code, expires } = await this.state.pairing();
    if (signal.aborted) return;
    this.pairing = { packet, code };
    this.expiration = window.setTimeout(() => {
      this.endPairing();
      this.refresh();
      this.sayPairing?.('Pairing details expired. Select Start pairing to try again.');
    }, Math.max(0, expires - Date.now()));
    this.refresh();
  }

  // These rows only exist while pairing, so settings search leaves them out.
  private pairingRows(pairing: Pair): Row[] {
    const link = pairingLink(pairing);
    const manual = this.row('Pair without scanning', '', (row, onClear) => {
      row.setClass('div-auth-manual');
      const box = row.settingEl.createEl('details');
      onClear(() => box.remove());
      box.open = !link;
      box.createEl('summary', { text: 'Pair without scanning' });
      this.manualRows(box, pairing, !link);
    }, false);
    if (!link) return [manual];
    return [this.row('Scan with your iPhone or iPad', 'Open the Camera app and scan the code. Anyone who captures this code can view your Google Drive, so do not show it while sharing or recording your screen.', (row, onClear) => {
      row.setClass('div-auth-scan');
      let hide: (() => void) | undefined;
      const toggle = action(row, 'Show QR code', () => {
        if (hide) { hide(); return; }
        const canvas = drawQr(row.settingEl, link);
        const timer = window.setTimeout(() => hide?.(), QR_VISIBLE);
        toggle.textContent = 'Hide QR code';
        hide = () => {
          hide = undefined;
          window.clearTimeout(timer);
          // Clear the pixels too, not just the element.
          canvas.width = canvas.height = 0;
          canvas.remove();
          toggle.textContent = 'Show QR code';
        };
      }, 'cta');
      onClear(() => hide?.());
    }, false), manual];
  }

  private manualRows(box: HTMLElement, data: Pair, primary: boolean) {
    const encrypted = new Setting(box).setName('Encrypted data')
      .setDesc('Paste this on your iPhone or iPad within 10 minutes. Never share or screenshot it.');
    const note = box.createDiv({ attr: { role: 'status' } });
    action(encrypted, 'Copy encrypted data', () => {
      void this.copy(data.packet, text => { note.textContent = text; }, 'Copied. Paste it into Encrypted data on your iPhone or iPad.');
    }, primary ? 'cta' : 'plain');
    const manual = box.createEl('details');
    manual.createEl('summary', { text: 'Copy encrypted data manually' });
    const field = manual.createEl('textarea', { attr: { readonly: '', spellcheck: 'false', 'aria-label': 'Encrypted data' } });
    field.value = data.packet;
    field.onclick = () => field.select();
    new Setting(box).setName('Pairing code').setClass('div-auth-field')
      .setDesc('Type this code on your iPhone or iPad. Keep it separate from the encrypted data. Never share or screenshot it.')
      .controlEl.createEl('code', { text: data.code, cls: 'div-auth-key' });
  }

  private async copy(data: string, say: Say, success: string) {
    try {
      await navigator.clipboard.writeText(data);
      say(success);
    } catch { say('Could not copy. Select the text and copy it manually.'); }
  }
}
