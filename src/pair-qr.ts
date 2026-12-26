import { Modal, Notice, Setting, type App } from 'obsidian';
import qrcode from 'qrcode-generator';
import { explain } from './auth-core';
import type { LocalSession } from './auth-state';

/** obsidian:// action. Also registered in main.ts. */
export const PAIR_ACTION = 'drive-image-viewer';
export const QR_VISIBLE = 2 * 60 * 1000;
// A longer link needs modules too small for a camera to read from a screen.
const MAX_LINK = 2000;
const QUIET_ZONE = 4;

/** Carries the encrypted data and its key. Treat it like a password: draw it, never log or store it. */
export interface Pair { packet: string; code: string }

export function pairingLink({ packet, code }: Pair): string | null {
  const link = 'obsidian://' + PAIR_ACTION + '?v=1&p=' + encodeURIComponent(packet) + '&c=' + encodeURIComponent(code);
  return link.length > MAX_LINK ? null : link;
}

/** Any web page can open an obsidian:// link, so check the shape before showing anything. */
export function readPairing(params: Record<string, unknown>): Pair | null {
  const { v, p, c } = params;
  if (v !== '1' || typeof p !== 'string' || typeof c !== 'string' || p.length > 12000 || c.length > 128) return null;
  if (!/^DIV1\.[\w-]+\.[\w-]+$/.test(p) || !/^[a-fA-F0-9]{32}$/.test(c.replace(/-/g, ''))) return null;
  return { packet: p, code: c };
}

export function drawQr(parent: HTMLElement, text: string): HTMLCanvasElement {
  const qr = qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const total = count + 2 * QUIET_ZONE;
  const cell = Math.max(3, Math.ceil(320 / total));
  const canvas = parent.createEl('canvas', { cls: 'div-auth-qr', attr: { role: 'img', 'aria-label': 'Pairing QR code' } });
  // Align the rendered modules to whole pixels when space allows (see auth.css).
  canvas.setCssProps({ '--div-qr-unit': total + 'px' });
  canvas.width = canvas.height = total * cell;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');
  // Always black on white. Cameras often fail on inverted codes in a dark theme.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, total * cell, total * cell);
  ctx.fillStyle = '#000';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((col + QUIET_ZONE) * cell, (row + QUIET_ZONE) * cell, cell, cell);
    }
  }
  return canvas;
}

export const notices = {
  connected: 'Connected to Google Drive.',
  already: 'This device is already connected. Disconnect it in the plugin settings first.',
  invalid: 'This pairing code is not valid. Show a new QR code on your Mac.',
  desktop: 'Scan this code with your iPhone or iPad.',
};

/** Nothing is decrypted, sent or stored until the user selects Connect. */
export class PairModal extends Modal {
  private readonly operation = new AbortController();
  private pair: Pair | null;
  constructor(app: App, private state: LocalSession, pair: Pair) {
    super(app);
    this.pair = pair;
  }

  get closed() { return this.operation.signal.aborted; }

  override onOpen() {
    this.setTitle('Connect Google Drive?');
    this.contentEl.classList.add('div-auth');
    this.contentEl.createEl('p', { text: 'Only continue if you just scanned the QR code on your own Mac.' });
    this.contentEl.createEl('p', { text: 'This device can view and download all files this account can access in Google Drive.' });
    const status = this.contentEl.createDiv({ cls: 'div-auth-status', attr: { role: 'status', 'aria-live': 'polite' } });
    new Setting(this.contentEl)
      .addButton(btn => btn.setButtonText('Connect').setCta().onClick(() => { void this.connect(btn.buttonEl, status); }))
      .addButton(btn => btn.setButtonText('Cancel').onClick(() => this.close()));
  }

  // On a phone, onClose waits for an animation. Stop the work as soon as the dialog is dismissed.
  override close() {
    this.operation.abort();
    this.pair = null;
    super.close();
  }
  override onClose() { this.contentEl.replaceChildren(); }

  private async connect(button: HTMLButtonElement, status: HTMLElement) {
    const { pair, state, operation: { signal } } = this;
    if (!pair) return;
    // The device may have been paired another way while this dialog was open.
    if (state.connected()) {
      this.close();
      new Notice(notices.already);
      return;
    }
    button.disabled = true;
    status.classList.remove('div-auth-error');
    status.textContent = 'Checking access with Google…';
    try {
      await state.link(pair.packet, pair.code, signal);
      if (signal.aborted || !state.connected()) return;
      this.close();
      new Notice(notices.connected);
    } catch (e) {
      if (signal.aborted) return;
      status.textContent = explain(e);
      status.classList.add('div-auth-error');
    } finally {
      button.disabled = false;
    }
  }
}
