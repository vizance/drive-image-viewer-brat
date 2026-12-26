import { Platform, PluginSettingTab, Notice, requestUrl, requireApiVersion, Setting, type Plugin, type SettingDefinitionItem } from 'obsidian';
import { AuthError, desktopClient, exchange, explain, TOKEN_URL, type Exchange } from './auth-core';
import { signIn } from './auth-loopback';
import { LocalSession } from './auth-state';
import { notices, PairModal, readPairing } from './pair-qr';
import { connection, desktopPairing, mobilePairing, pairDescription } from './pair-panel';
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

type Look = 'plain' | 'cta';
function action(row: Setting, label: string, run: () => void, look: Look = 'plain') {
  let el!: HTMLButtonElement;
  row.addButton(btn => {
    btn.setButtonText(label).onClick(run);
    if (look === 'cta') btn.setCta();
    el = btn.buttonEl;
  });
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
class DriveSettings extends PluginSettingTab {
  private operation?: AbortController;
  private visible = false;
  private readonly rendered = new Set<() => void>();
  constructor(plugin: Plugin, private state: LocalSession, private images: ImageSetting) { super(plugin.app, plugin); }

  updateConnection() {
    // Stop pairing immediately even if the host defers the settings redraw.
    this.clearRows();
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
    this.clearRows();
    this.containerEl.replaceChildren();
  }

  private clearRows() { for (const clear of this.rendered) clear(); }
  /** Obsidian reuses a row's element between renders, so everything outside its control area is undone here. */
  private row(name: string, desc: string | DocumentFragment, build: (row: Setting, onClear: OnClear) => void, searchable = true): Row {
    return { name, desc, searchable, render: row => {
      const undo: (() => void)[] = [];
      const clear = () => {
        this.rendered.delete(clear);
        for (const step of undo.splice(0)) step();
      };
      // A separate settings window can close without first calling hide().
      const owner = row.settingEl.ownerDocument.defaultView;
      owner?.addEventListener('pagehide', clear);
      undo.push(() => owner?.removeEventListener('pagehide', clear));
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
    const account: Row[] = [];
    if (connected) {
      account.push(this.row('Google Drive', 'Connected on this device.', (row, onClear) => {
        onClear(connection(row, this.state, Platform.isDesktopApp));
      }));
      if (Platform.isDesktopApp) {
        account.push(this.row('Pair an iPhone or iPad', pairDescription, (row, onClear) => {
          onClear(desktopPairing(row, this.state));
        }));
      }
    } else if (Platform.isDesktopApp) {
      account.push(this.row('Google Drive', 'Not connected on this device.', () => {}), ...this.desktopRows());
    } else {
      account.push(this.row('Connect with your Mac', 'Not connected', (row, onClear) => {
        onClear(mobilePairing(row, this.state));
      }));
    }
    return [
      ...account,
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

  private async copy(data: string, say: Say, success: string) {
    try {
      await navigator.clipboard.writeText(data);
      say(success);
    } catch { say('Could not copy. Select the text and copy it manually.'); }
  }
}
