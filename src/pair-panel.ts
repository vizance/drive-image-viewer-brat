import { setIcon, type Setting } from 'obsidian';
import { explain } from './auth-core';
import type { LocalSession } from './auth-state';
import { drawQr, pairingLink, QR_VISIBLE, type Pair } from './pair-qr';

const pairSummary = 'Show the same photos on another device, even when this Mac is off.';
export const pairDescription = pairSummary + ' Do not show the code while sharing or recording your screen.';
const useCode = "Can't scan? Use a code instead";
const scanInstead = 'Scan a QR code instead';
const manualTitle = 'Connect with a code';
const googleAccount = 'https://myaccount.google.com/connections';
type Details = Pair & { expires: number };

function button(parent: HTMLElement, text: string, click: (event: MouseEvent) => void, cls = '') {
  const el = parent.createEl('button', { text, cls, attr: { type: 'button' } });
  el.onclick = event => { if (el.isConnected) click(event); };
  return el;
}

function status(parent: HTMLElement) {
  const message = parent.createDiv({ cls: 'div-auth-status', attr: { role: 'status' } });
  return (text: string, failed = false) => {
    message.textContent = text;
    message.classList.toggle('div-auth-error', failed);
  };
}

/** Keep the confirmation in this window. A button from a discarded row cannot disconnect. */
export function connection(row: Setting, state: LocalSession, desktop: boolean) {
  row.setClass('div-auth-connection');
  const say = status(row.infoEl);
  const idle = () => {
    say('');
    row.setName('Google Drive').setDesc('Connected on this device.');
    row.controlEl.replaceChildren();
    return button(row.controlEl, 'Disconnect', confirm);
  };
  const confirm = () => {
    const start = row.controlEl.querySelector('button')!;
    // Keep Cancel under the original pointer even on a double click or double tap.
    // The host stacks the buttons on narrow screens.
    const width = start.getBoundingClientRect().width;
    const stacked = row.controlEl.getBoundingClientRect().top >= row.infoEl.getBoundingClientRect().bottom;
    row.setName(desktop ? 'Disconnect this Mac?' : 'Disconnect this device?');
    row.setDesc(createFragment(desc => {
      desc.append(desktop ? 'You will need your JSON file to connect again. Other paired devices stay connected.'
        : 'You will need your Mac to connect again. Other devices stay connected.');
      desc.append(' To remove access on all devices, open your ');
      desc.createEl('a', { text: 'Google Account', attr: { href: googleAccount, target: '_blank', rel: 'noopener noreferrer' } });
      desc.append('.');
    }));
    row.controlEl.replaceChildren();
    const cancel = button(row.controlEl, 'Cancel', () => idle().focus());
    const remove = button(row.controlEl, 'Disconnect', event => {
      if (event.detail > 1 || !row.controlEl.contains(remove)) return;
      try { state.disconnect(); }
      catch { say('Could not disconnect this device. Revoke access in your Google Account.', true); }
    }, 'mod-warning');
    if (!stacked) {
      row.controlEl.append(cancel);
      cancel.setCssProps({ '--div-auth-cancel-size': width + 'px' });
    }
    cancel.focus();
  };
  idle();
  return () => {
    row.controlEl.replaceChildren();
    row.infoEl.querySelector('.div-auth-status')?.remove();
    row.settingEl.classList.remove('div-auth-connection');
  };
}

/** A new view ends the old one, including pending work, before replacing its contents. */
function panel(row: Setting, cls: string) {
  row.setClass(cls);
  const body = row.settingEl.createDiv('div-auth-panel');
  let view = new AbortController();
  const reset = () => {
    view.abort();
    body.replaceChildren();
  };
  return {
    body,
    next() {
      reset();
      view = new AbortController();
      return view.signal;
    },
    close() {
      reset();
      body.remove();
      row.settingEl.classList.remove(cls);
    },
  };
}

function countdown(parent: HTMLElement, signal: AbortSignal, end: number, format: (time: string) => string, finished: () => void) {
  const line = parent.createDiv({ cls: 'div-auth-time', attr: { 'aria-live': 'off' } });
  let timer: number;
  const tick = () => {
    if (signal.aborted) return;
    const ms = end - Date.now();
    if (ms <= 0) { finished(); return; }
    const seconds = Math.ceil(ms / 1000);
    line.textContent = format(Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    timer = window.setTimeout(tick, ms % 1000 || 1000);
  };
  signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true });
  tick();
}

function formatKey(code: string) {
  const hex = code.replace(/[\s-]/g, '');
  if (!/^[a-fA-F0-9]{32}$/.test(hex)) return '';
  const groups = hex.toUpperCase().match(/.{4}/g)!;
  return groups.slice(0, 4).join('-') + '\n' + groups.slice(4).join('-');
}

function showKey(parent: HTMLElement, code: string, signal: AbortSignal) {
  const key = parent.createEl('code', { cls: 'div-auth-key', text: formatKey(code) });
  signal.addEventListener('abort', () => { key.textContent = ''; }, { once: true });
}

function copyButton(parent: HTMLElement, details: Details, signal: AbortSignal) {
  const copy = button(parent, 'Copy encrypted data', () => { void write(); }, 'mod-cta');
  const say = status(parent);
  let field: HTMLTextAreaElement | undefined;
  async function write() {
    if (signal.aborted || Date.now() >= details.expires) return;
    copy.disabled = true;
    try {
      await navigator.clipboard.writeText(details.packet);
      if (signal.aborted) return;
      say("Copied. On your iPhone or iPad, open this plugin's settings, select " + useCode + ', then paste the encrypted data.');
      if (field) { field.value = ''; field.remove(); field = undefined; }
    } catch {
      if (signal.aborted || Date.now() >= details.expires) return;
      say('Could not copy. Select the text and copy it manually.', true);
      if (!field) {
        field = parent.createEl('textarea', { attr: { readonly: '', spellcheck: 'false', 'aria-label': 'Encrypted data' } });
        field.value = details.packet;
        field.onclick = () => field?.select();
      }
      field.focus();
      field.select();
    } finally {
      copy.disabled = false;
    }
  }
  signal.addEventListener('abort', () => { if (field) field.value = ''; }, { once: true });
}

export function desktopPairing(row: Setting, state: LocalSession) {
  const page = panel(row, 'div-auth-pair');
  const { body } = page;
  const message = row.infoEl.createDiv();
  const say = status(message);

  // Generate fresh details for each new QR, never re-display an expired or hidden link.
  function prepare(parent: HTMLElement, label: string, signal: AbortSignal, manual = false, cls = 'mod-cta') {
    const start = button(parent, label, () => { void open(); }, cls);
    async function open() {
      if (signal.aborted || start.disabled) return;
      start.disabled = true;
      say('Preparing pairing details…');
      try {
        const pair = await state.pairing();
        if (signal.aborted) return;
        const link = pairingLink(pair);
        if (manual || !link) showManual(pair, !!link);
        else scan(pair, link);
      } catch (error) {
        if (signal.aborted) return;
        start.disabled = false;
        say(explain(error), true);
      }
    }
    return start;
  }

  function idle() {
    const signal = page.next();
    row.setDesc(pairDescription);
    row.controlEl.replaceChildren();
    say('');
    return prepare(row.controlEl, 'Show QR code', signal);
  }

  function expand(description = pairSummary) {
    const signal = page.next();
    row.setDesc(description);
    row.controlEl.replaceChildren();
    say('');
    button(row.controlEl, 'Done', () => idle().focus());
    return signal;
  }

  function heading(parent: HTMLElement, text: string, focus = true) {
    const title = parent.createDiv({ cls: 'div-auth-title', text, attr: { role: 'heading', 'aria-level': '3', tabindex: '-1' } });
    if (focus) title.focus({ preventScroll: true });
  }

  function scan(pair?: Details, link?: string) {
    const focused = body.ownerDocument.activeElement;
    const restoreFocus = body.contains(focused) || row.controlEl.contains(focused);
    const signal = expand('Anyone who scans this code can view your Google Drive. Keep it private.');
    const steps = body.createDiv('div-auth-steps');
    heading(steps, 'Scan to connect', !!pair);
    const list = steps.createEl('ol');
    const open = list.createEl('li', { text: 'Open the ' });
    open.createEl('strong', { text: 'Camera' });
    open.append(' app on your iPhone or iPad');
    list.createEl('li', { text: 'Point it at the code and tap the link' });
    list.createEl('li', { text: 'In Obsidian, select ' }).createEl('strong', { text: 'Connect' });
    const side = body.createDiv('div-auth-side');
    if (!pair || !link) {
      prepare(steps, useCode, signal, true, 'div-auth-link');
      const hidden = side.createDiv('div-auth-hidden');
      hidden.createDiv({ text: 'The code is hidden' });
      const renew = prepare(hidden, 'Show QR code', signal);
      if (restoreFocus) renew.focus({ preventScroll: true });
      return;
    }
    button(steps, useCode, () => { if (!signal.aborted) showManual(pair, true); }, 'div-auth-link');
    try {
      const canvas = drawQr(side, link);
      signal.addEventListener('abort', () => { canvas.width = canvas.height = 0; canvas.remove(); }, { once: true });
    } catch {
      idle();
      say('Could not draw the QR code. Try again.', true);
      return;
    }
    countdown(side, signal, Math.min(pair.expires, Date.now() + QR_VISIBLE), time => 'Hides in ' + time, () => scan());
    if (!signal.aborted) side.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function showManual(pair: Details, canScan: boolean) {
    const signal = expand();
    const steps = body.createDiv('div-auth-steps');
    heading(steps, manualTitle);
    const list = steps.createEl('ol');
    const first = list.createEl('li', { text: 'Copy the encrypted data, then paste it on your iPhone or iPad' });
    copyButton(first, pair, signal);
    const second = list.createEl('li', { text: 'Type this code on your iPhone or iPad' });
    showKey(second, pair.code, signal);
    countdown(steps, signal, pair.expires, time => 'Works for ' + time + ' more. Never share or screenshot it.', () => {
      const next = expand();
      const box = body.createDiv('div-auth-steps');
      box.createDiv({ cls: 'div-auth-title', text: 'This code expired', attr: { role: 'status' } });
      prepare(box, 'Show new code', next, true);
    });
    if (canScan && !signal.aborted) prepare(steps, scanInstead, signal, false, 'div-auth-link');
  }

  idle();
  return () => {
    page.close();
    message.remove();
    row.controlEl.replaceChildren();
  };
}

function password(parent: HTMLElement, label: string, limit: number) {
  return parent.createEl('input', { attr: { type: 'password', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
    spellcheck: 'false', maxlength: String(limit), 'aria-label': label } });
}

export function mobilePairing(row: Setting, state: LocalSession) {
  const page = panel(row, 'div-auth-mobile');
  const { body } = page;
  function instructions() {
    const signal = page.next();
    row.setName('Connect with your Mac');
    const list = body.createEl('ol');
    list.createEl('li', { text: "On your Mac, sign in to Google Drive in this plugin's settings, then select " })
      .createEl('strong', { text: 'Show QR code' });
    const scan = list.createEl('li', { text: 'Scan it with the ' });
    scan.createEl('strong', { text: 'Camera' });
    scan.append(' app on this device');
    list.createEl('li', { text: 'Tap the link, then select ' }).createEl('strong', { text: 'Connect' });
    body.createDiv({ cls: 'div-auth-hint', text: 'This plugin can view every file in your Google Drive. Connect only your own devices.' });
    return button(body, useCode, () => { if (!signal.aborted) manual(); }, 'div-auth-link');
  }

  function manual() {
    const signal = page.next();
    row.setName(manualTitle);
    const list = body.createEl('ol');
    const first = list.createEl('li', { text: 'Paste the encrypted data' });
    first.createDiv({ cls: 'div-auth-hint', text: "On your Mac, select Show QR code, then Can't scan?" });
    const packet = password(first.createDiv('div-auth-field'), 'Encrypted data', 12000);
    const second = list.createEl('li', { text: 'Type the code shown on your Mac' });
    const box = second.createDiv('div-auth-field');
    const code = password(box, 'Pairing code', 128);
    const toggle = button(box, '', () => reveal(code.type === 'password'), 'div-auth-eye');
    let check: HTMLElement | undefined;
    function updateCheck() {
      const text = code.type === 'text' ? formatKey(code.value) : '';
      if (text) {
        check ??= box.createEl('code', { cls: 'div-auth-key' });
        check.textContent = text;
      } else if (check) {
        check.textContent = '';
        check.remove();
        check = undefined;
      }
    }
    function reveal(visible: boolean) {
      code.type = visible ? 'text' : 'password';
      updateCheck();
      toggle.setAttribute('aria-label', visible ? 'Hide code' : 'Show code');
      toggle.setAttribute('aria-pressed', String(visible));
      setIcon(toggle, visible ? 'eye-off' : 'eye');
    }
    reveal(false);
    function clear() {
      packet.value = code.value = '';
      if (code.type !== 'password') reveal(false);
    }
    signal.addEventListener('abort', clear, { once: true });
    const say = status(body);
    let missing = false;
    function edited() {
      if (missing && packet.value.trim() && code.value.trim()) {
        missing = false;
        say('');
      }
    }
    packet.oninput = edited;
    code.oninput = () => { updateCheck(); edited(); };
    const submit = button(body, 'Connect', () => { void link(); }, 'mod-cta');
    button(body, scanInstead, () => { if (!signal.aborted) instructions().focus(); }, 'div-auth-link');
    code.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
    packet.focus();
    async function link() {
      if (signal.aborted || submit.disabled || state.connected()) return;
      const encrypted = packet.value;
      const key = code.value;
      clear();
      missing = !encrypted.trim() || !key.trim();
      if (missing) { say('Enter both the encrypted data and the pairing code.', true); return; }
      packet.disabled = code.disabled = toggle.disabled = submit.disabled = true;
      say('Checking access with Google…');
      try {
        await state.link(encrypted, key, signal);
      } catch (error) {
        if (!signal.aborted) say(explain(error, 'manual'), true);
      } finally {
        packet.disabled = code.disabled = toggle.disabled = submit.disabled = false;
      }
    }
  }
  instructions();
  return () => page.close();
}
