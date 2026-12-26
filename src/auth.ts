import { Platform, PluginSettingTab, requestUrl, Setting, type Plugin } from 'obsidian';
import { AuthError, desktopClient, exchange, TOKEN_URL, type Exchange } from './auth-core';
import { signIn } from './auth-loopback';
import { LocalSession } from './auth-state';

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

  constructor(private plugin: Plugin, onChange: () => void) {
    this.state = new LocalSession(plugin.app.secretStorage, post, () => {
      this.tab.updateConnection();
      onChange();
    });
    this.tab = new DriveSettings(plugin, this.state);
  }
  setup() { this.plugin.addSettingTab(this.tab); }
  connected = () => this.state.connected();
  token = (rejected?: string) => this.state.token(rejected);
  dispose() { this.tab.hide(); this.state.dispose(); }
}

type Look = 'plain' | 'cta' | 'warning';
function action(row: Setting, label: string, run: () => void, look: Look = 'plain') {
  let el!: HTMLButtonElement;
  row.addButton(btn => {
    btn.setButtonText(label).onClick(run);
    if (look === 'cta') btn.setCta();
    if (look === 'warning') btn.setWarning();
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

class DriveSettings extends PluginSettingTab {
  private operation?: AbortController;
  private expiration?: number;
  private visible = false;
  private status?: HTMLElement;
  constructor(plugin: Plugin, private state: LocalSession) { super(plugin.app, plugin); }

  updateConnection() { if (this.visible) this.display(); }

  private cancel() {
    this.operation?.abort();
    this.operation = undefined;
    if (this.expiration !== undefined) window.clearTimeout(this.expiration);
    this.expiration = undefined;
  }
  override hide() {
    this.visible = false;
    this.cancel();
    this.status = undefined;
    this.clearInputs();
    this.containerEl.replaceChildren();
  }

  private clearInputs() {
    for (const field of this.containerEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')) {
      field.value = '';
    }
  }

  private message(text: string, failed = false) {
    if (!this.status) return;
    this.status.textContent = text;
    this.status.classList.toggle('div-auth-error', failed);
  }

  private async run(row: Setting, btn: HTMLButtonElement, hint: string, work: (signal: AbortSignal) => Promise<void>) {
    if (this.operation) return;
    const op = new AbortController();
    this.operation = op;
    btn.disabled = true;
    this.message(hint);
    const stop = action(row, 'Cancel', () => this.display());
    try {
      await work(op.signal);
    } catch (e) {
      if (!op.signal.aborted) this.message(e instanceof AuthError ? e.message : 'Could not connect. Check your internet connection and try again.', true);
    } finally {
      if (this.operation === op) this.operation = undefined;
      btn.disabled = false;
      stop.remove();
    }
  }

  override display() {
    this.cancel();
    this.visible = true;
    const root = this.containerEl;
    this.clearInputs();
    root.replaceChildren();
    const panel = root.createDiv({ cls: 'div-auth' });
    const connect = panel.createDiv();
    this.status = panel.createDiv({ cls: 'div-auth-status', attr: { role: 'status', 'aria-live': 'polite' } });
    const connected = this.state.connected();
    new Setting(connect).setName('Google Drive')
      .setDesc(connected ? 'Connected on this device.' : 'Not connected on this device.');
    if (connected) this.connectedPanel(connect);
    else if (Platform.isDesktopApp) this.desktopPanel(connect);
    else this.mobilePanel(connect);
    const example = new Setting(panel).setName('Try the demo')
      .setDesc('Paste the link on its own line in Live Preview or Reading view. No sign-in required.');
    example.descEl.createDiv().createEl('code', { text: demo });
    const result = panel.createDiv({ attr: { role: 'status' } });
    action(example, 'Copy demo link', () => {
      void this.copy(demo, result, 'Copied. Paste the link on a blank line in a note.');
    });
  }

  private desktopPanel(group: HTMLElement) {
    const client = new Setting(group).setName('1. Create a Google OAuth client')
      .setDesc('Choose Desktop app and download the JSON file. Keep the file outside your vault.');
    action(client, 'Open Google Cloud', () => { window.open('https://console.cloud.google.com/auth/overview/personal', '_blank'); });
    const api = new Setting(group).setName('2. Turn on the Google Drive API')
      .setDesc('Use the same Google Cloud project as in step 1.');
    action(api, 'Open API page', () => { window.open('https://console.cloud.google.com/apis/library/drive.googleapis.com', '_blank'); });
    const login = new Setting(group).setName('3. Sign in with the JSON file')
      .setDesc('Sign in to the account that holds your images. Read-only access lets this plugin view and download all files in your Google Drive, so use it only on your own devices and in vaults you trust.');
    const input = group.createEl('input', { attr: { type: 'file', accept: '.json,application/json' } });
    input.hidden = true;
    const start = action(login, 'Choose JSON and sign in', () => input.click(), 'cta');
    input.onchange = () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file || !Platform.isDesktopApp) return;
      void this.run(login, start, 'Finish signing in to Google in your browser, then return here.', async signal => {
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
      });
    };
  }

  private mobilePanel(group: HTMLElement) {
    new Setting(group).setName('Pair with your Mac').setHeading()
      .setDesc('Read-only access lets this plugin view and download all files in your Google Drive. Use it only on your own devices and in vaults you trust.');
    const data = new Setting(group).setName('Encrypted data')
      .setDesc('On your Mac, open the plugin settings and select Start pairing, then Copy encrypted data. Paste it here using Universal Clipboard.');
    const packet = password(data, 'Encrypted data', 12000);
    const pairing = new Setting(group).setName('Pairing code')
      .setDesc('Type the code shown on your Mac. Hyphens are optional.');
    const code = password(pairing, 'Pairing code', 128);
    const toggle = action(pairing, 'Show code', () => {
      const reveal = code.type === 'password';
      code.type = reveal ? 'text' : 'password';
      toggle.textContent = reveal ? 'Hide code' : 'Show code';
      toggle.setAttribute('aria-pressed', String(reveal));
    });
    toggle.setAttribute('aria-pressed', 'false');
    const submit = action(pairing, 'Finish pairing', () => {
      const encrypted = packet.value;
      const key = code.value;
      if (!encrypted.trim() || !key.trim()) { this.message('Enter both the encrypted data and the pairing code.', true); return; }
      if (code.type === 'text') toggle.click();
      packet.value = '';
      code.value = '';
      void this.run(pairing, submit, 'Checking access with Google…', signal => this.state.link(encrypted, key, signal));
    }, 'cta');
    code.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
  }

  private connectedPanel(group: HTMLElement) {
    if (Platform.isDesktopApp) {
      const row = new Setting(group).setName('Pair an iPhone or iPad')
        .setDesc('Show the same photos on another device. It connects on its own, even when this Mac is off.');
      const pair = action(row, 'Start pairing', () => {
        void this.run(row, pair, 'Preparing pairing details…', async signal => {
          const data = await this.state.pairing();
          if (signal.aborted) return;
          this.message('');
          this.showPacket(row, data);
          pair.hidden = true;
        });
      }, 'cta');
    }
    const local = new Setting(group).setName('Disconnect this device')
      .setDesc('Removes access on this device only. To revoke access on all devices, open your ');
    local.descEl.createEl('a', { text: 'Google Account',
      attr: { href: 'https://myaccount.google.com/connections', target: '_blank', rel: 'noopener noreferrer' } });
    local.descEl.append('.');
    action(local, 'Disconnect', () => {
      try { this.state.disconnect(); }
      catch { this.message('Could not disconnect this device. Revoke access in your Google Account.', true); }
    }, 'warning');
  }

  private showPacket(row: Setting, data: { packet: string; code: string; expires: number }) {
    action(row, 'Hide pairing details', () => this.display());
    const box = row.settingEl.parentElement!.createDiv();
    row.settingEl.after(box);
    const encrypted = new Setting(box).setName('Encrypted data')
      .setDesc('Paste this on your iPhone or iPad within 10 minutes. Never share or screenshot it.');
    const note = box.createDiv({ attr: { role: 'status' } });
    action(encrypted, 'Copy encrypted data', () => {
      void this.copy(data.packet, note, 'Copied. Paste it into Encrypted data on your iPhone or iPad.');
    }, 'cta');
    const manual = box.createEl('details');
    manual.createEl('summary', { text: 'Copy encrypted data manually' });
    const field = manual.createEl('textarea', { attr: { readonly: '', spellcheck: 'false', 'aria-label': 'Encrypted data' } });
    field.value = data.packet;
    field.onclick = () => field.select();
    new Setting(box).setName('Pairing code').setClass('div-auth-field')
      .setDesc('Type this code on your iPhone or iPad. Keep it separate from the encrypted data. Never share or screenshot it.')
      .controlEl.createEl('code', { text: data.code, cls: 'div-auth-key' });
    this.expiration = window.setTimeout(() => {
      this.display();
      this.message('Pairing details expired. Select Start pairing to try again.');
    }, Math.max(0, data.expires - Date.now()));
  }

  private async copy(data: string, status: HTMLElement, success: string) {
    try {
      await navigator.clipboard.writeText(data);
      status.textContent = success;
    } catch { status.textContent = 'Could not copy. Select the text and copy it manually.'; }
  }
}
