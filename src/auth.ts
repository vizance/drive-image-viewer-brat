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

function button(parent: HTMLElement, label: string, action: () => void, primary = false) {
  const btn = parent.createEl('button', { text: label, attr: { type: 'button' } });
  if (primary) btn.classList.add('mod-cta');
  btn.onclick = action;
  return btn;
}
function link(parent: HTMLElement, text: string, href: string) {
  parent.createEl('a', { text, attr: { href, target: '_blank', rel: 'noopener noreferrer' } });
}
function password(parent: HTMLElement, text: string, limit: number) {
  const label = parent.createEl('label', { text });
  return label.createEl('input', { attr: { type: 'password', autocomplete: 'off', autocorrect: 'off',
    autocapitalize: 'off', spellcheck: 'false', maxlength: String(limit), 'aria-label': text } });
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

  private async run(btn: HTMLButtonElement, hint: string, work: (signal: AbortSignal) => Promise<void>) {
    if (this.operation) return;
    const op = new AbortController();
    this.operation = op;
    btn.disabled = true;
    this.message(hint);
    const stop = button(btn.parentElement!, 'Cancel', () => this.display());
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
    const connect = panel.createDiv({ cls: 'div-auth-group' });
    this.status = panel.createDiv({ cls: 'div-auth-status', attr: { role: 'status', 'aria-live': 'polite' } });
    if (this.state.connected()) this.connectedPanel(connect);
    else {
      new Setting(connect).setName(Platform.isDesktopApp ? 'Connect Google Drive' : 'Pair with your Mac').setHeading();
      connect.createEl('p', { text: 'Read-only access lets this plugin view and download all files in your Google Drive. Use it only on your own devices and in vaults you trust.' });
      if (Platform.isDesktopApp) this.desktopPanel(connect);
      else this.mobilePanel(connect);
    }
    const example = panel.createDiv({ cls: 'div-auth-group' });
    new Setting(example).setName('Try the demo').setHeading();
    example.createEl('p', { text: 'Paste the link on its own line in Live Preview or Reading view. No sign-in required.' });
    example.createEl('code', { text: demo });
    const result = example.createDiv({ attr: { role: 'status' } });
    button(example, 'Copy demo link', () => {
      void this.copy(demo, result, 'Copied. Paste the link on a blank line in a note.');
    });
  }

  private desktopPanel(group: HTMLElement) {
    const steps = group.createEl('ol');
    const first = steps.createEl('li');
    link(first, 'Create a personal Google OAuth client', 'https://console.cloud.google.com/auth/overview/personal');
    first.append('. Choose Desktop app and download the JSON file.');
    const second = steps.createEl('li');
    second.append('In the same project, ');
    link(second, 'enable the Google Drive API', 'https://console.cloud.google.com/apis/library/drive.googleapis.com');
    second.append('.');
    steps.createEl('li', { text: 'Choose the JSON file and sign in to the account that holds your images. Keep the file outside your vault.' });
    const input = group.createEl('input', { attr: { type: 'file', accept: '.json,application/json' } });
    input.hidden = true;
    const start = button(group, 'Choose JSON and sign in', () => input.click(), true);
    input.onchange = () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file || !Platform.isDesktopApp) return;
      void this.run(start, 'Finish signing in to Google in your browser, then return here.', async signal => {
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
    group.createEl('p', { text: 'On your Mac, open the plugin settings and select Pair iPhone. Paste the encrypted data using Universal Clipboard, then type the code shown on your Mac. Hyphens are optional.' });
    const packet = password(group, 'Encrypted data', 12000);
    const code = password(group, 'Pairing code', 128);
    const toggle = button(group, 'Show code', () => {
      const reveal = code.type === 'password';
      code.type = reveal ? 'text' : 'password';
      toggle.textContent = reveal ? 'Hide code' : 'Show code';
      toggle.setAttribute('aria-pressed', String(reveal));
    });
    toggle.setAttribute('aria-pressed', 'false');
    const submit = button(group, 'Finish pairing', () => {
      const data = packet.value;
      const key = code.value;
      if (!data.trim() || !key.trim()) { this.message('Enter both the encrypted data and the pairing code.', true); return; }
      if (code.type === 'text') toggle.click();
      packet.value = '';
      code.value = '';
      void this.run(submit, 'Checking access with Google…', signal => this.state.link(data, key, signal));
    }, true);
    code.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
  }

  private connectedPanel(group: HTMLElement) {
    new Setting(group).setName('Connected to Google Drive').setHeading();
    group.createEl('p', { text: 'Paste a Google Drive image link on its own line. The image stays out of your vault.' });
    if (Platform.isDesktopApp) {
      const pair = button(group, 'Pair iPhone', () => {
        void this.run(pair, 'Preparing pairing details…', async signal => {
          const data = await this.state.pairing();
          if (signal.aborted) return;
          this.message('');
          this.showPacket(group, data);
          pair.hidden = true;
        });
      }, true);
    }
    const local = group.createDiv({ cls: 'div-auth-details' });
    const sentence = local.createEl('p', { text: 'Disconnecting removes access on this device only. To revoke access on all devices, open your ' });
    link(sentence, 'Google Account', 'https://myaccount.google.com/connections');
    sentence.append('.');
    button(local, 'Disconnect this device', () => {
      try { this.state.disconnect(); }
      catch { this.message('Could not disconnect this device. Revoke access in your Google Account.', true); }
    });
  }

  private showPacket(group: HTMLElement, data: { packet: string; code: string; expires: number }) {
    const box = group.createDiv({ cls: 'div-auth-pack' });
    group.querySelector('.div-auth-details')?.before(box);
    box.createEl('p', { text: 'Finish pairing within 10 minutes. Never share or screenshot these details. Keep the encrypted data and code separate.' });
    const note = box.createDiv({ attr: { role: 'status' } });
    button(box, 'Copy encrypted data', () => {
      void this.copy(data.packet, note, 'Copied. Paste it into Encrypted data on your iPhone.');
    }, true);
    const manual = box.createEl('details');
    manual.createEl('summary', { text: 'Copy encrypted data manually' });
    const field = manual.createEl('textarea', { attr: { readonly: '', spellcheck: 'false', 'aria-label': 'Encrypted data' } });
    field.value = data.packet;
    field.onclick = () => field.select();
    box.createEl('p', { text: 'Type this pairing code on your iPhone.' });
    box.createEl('code', { text: data.code, cls: 'div-auth-key' });
    button(box, 'Hide pairing details', () => this.display());
    this.expiration = window.setTimeout(() => {
      this.display();
      this.message('Pairing details expired. Select Pair iPhone to start again.');
    }, Math.max(0, data.expires - Date.now()));
  }

  private async copy(data: string, status: HTMLElement, success: string) {
    try {
      await navigator.clipboard.writeText(data);
      status.textContent = success;
    } catch { status.textContent = 'Could not copy. Select the text and copy it manually.'; }
  }
}
