// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { AuthController } from '../src/auth';
import { PAIR_TTL, READ_SCOPE, seal, unseal, type Grant } from '../src/auth-core';
import { PAIR_ACTION, pairingLink, QR_VISIBLE, readPairing, type Pair } from '../src/pair-qr';
import { LocalSession } from '../src/auth-state';
import { ImageSetting } from '../src/settings-data';
import { ui } from './obsidian-ui';

vi.mock('obsidian', () => import('./obsidian-ui'));

// Made up for this test. It opens nothing.
const demo: Grant = { clientId: '1234-local-example.apps.googleusercontent.com',
  clientSecret: 'example-credentials', refresh: 'example-grant' };
const SECRET = 'drive-image-viewer-google-grant';
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));
/** The parameters Obsidian hands to the plugin for a scanned link. */
function received(link: string): Record<string, string> {
  const url = new URL(link);
  return { action: url.hostname, ...Object.fromEntries(url.searchParams) };
}

/** Paints canvas rectangles into real pixels, so the QR code can be read back. */
class Pixels {
  fillStyle = '';
  data = new Uint8ClampedArray();
  constructor(readonly canvas: HTMLCanvasElement) {}
  fillRect(x: number, y: number, w: number, h: number) {
    const { width, height } = this.canvas;
    if (!this.data.length) this.data = new Uint8ClampedArray(width * height * 4);
    const value = { '#fff': 255, '#000': 0 }[this.fillStyle];
    if (value === undefined) throw new Error('Unexpected colour ' + this.fillStyle);
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) this.data.set([value, value, value, 255], (row * width + col) * 4);
    }
  }
  read() { return jsQR(this.data, this.canvas.width, this.canvas.height, { inversionAttempts: 'dontInvert' }); }
  /** Width of the white border, in modules. */
  quietZone() {
    const { width } = this.canvas;
    const dark = (x: number, y: number) => this.data[(y * width + x) * 4] === 0;
    let edge = 0;
    while (!dark(edge, edge)) edge++;
    let finder = 0;
    while (dark(edge + finder, edge)) finder++;
    // A finder pattern is seven modules wide.
    return edge / (finder / 7);
  }
}
let pixels: Pixels | undefined;

interface Tab { containerEl: HTMLElement; open(): void; close(): void }
let controller: AuthController | undefined;
const consoles: ReturnType<typeof vi.spyOn>[] = [];

function device({ connected = false, desktop = false, grant = demo } = {}) {
  ui.platform.isDesktopApp = desktop;
  const saved = new Map(connected ? [[SECRET, JSON.stringify(grant)]] : []);
  const setSecret = vi.fn((id: string, value: string) => { saved.set(id, value); });
  const saveData = vi.fn(async (_data: unknown) => {});
  let tab!: Tab;
  controller = new AuthController({
    app: { secretStorage: { getSecret: (id: string) => saved.get(id) ?? null, setSecret } },
    addSettingTab: (value: unknown) => { tab = value as Tab; },
  } as unknown as Plugin, vi.fn(), new ImageSetting({ loadData: async () => null, saveData }, vi.fn()));
  controller.setup();
  tab.open();
  const root = tab.containerEl;
  const button = (label: string, parent: ParentNode = document) =>
    [...parent.querySelectorAll('button')].find(el => el.textContent === label);
  return {
    tab, root, saved, setSecret, saveData, controller,
    find: (label: string) => button(label, root),
    click(label: string) {
      const el = button(label);
      if (!el) throw new Error('Missing button: ' + label);
      el.click();
    },
    row: (name: string) => [...root.querySelectorAll<HTMLElement>('.setting-item')]
      .find(el => el.querySelector('.setting-item-name')!.textContent === name),
    canvas: () => root.querySelector('canvas'),
    modal: () => document.querySelector<HTMLElement>('.modal'),
  };
}
async function pairing() {
  const page = device({ connected: true, desktop: true });
  page.click('Show QR code');
  await vi.waitFor(() => expect(page.canvas()).not.toBeNull(), { interval: 0 });
  return page;
}

beforeEach(() => {
  pixels = undefined;
  ui.version = '1.11.4';
  ui.notices.length = 0;
  ui.request.mockReset().mockImplementation(async () => ({
    status: 200, json: { scope: READ_SCOPE, access_token: 'example-access', token_type: 'Bearer', expires_in: 3600 },
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return (pixels = new Pixels(this)) as unknown as RenderingContext;
  } as never);
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    consoles.push(vi.spyOn(console, level).mockImplementation(() => {}));
  }
});
afterEach(() => {
  controller?.dispose();
  controller = undefined;
  vi.useRealTimers();
  for (const spy of consoles.splice(0)) expect(spy).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('pairing link', () => {
  it('survives the trip through a URL, and a new link is short enough to scan', async () => {
    const transfer = await seal(demo);
    const link = pairingLink(transfer)!;
    expect(link).toBe(`obsidian://${PAIR_ACTION}?v=1&p=${transfer.packet}&c=${transfer.code}`);
    expect(readPairing(received(link))).toEqual({ packet: transfer.packet, code: transfer.code });
  });
  it('is refused above 2000 characters', () => {
    const base = pairingLink({ packet: '', code: 'c' })!.length;
    expect(pairingLink({ packet: 'x'.repeat(2000 - base), code: 'c' })).toHaveLength(2000);
    expect(pairingLink({ packet: 'x'.repeat(2001 - base), code: 'c' })).toBeNull();
  });
});

describe.each(['1.11.4', '1.13.0'])('QR code on the Mac, Obsidian %s', version => {
  beforeEach(() => { ui.version = version; });

  const title = 'Pair an iPhone or iPad';
  const manual = "Can't scan? Use a code instead";
  const scan = 'Scan a QR code instead';

  it('offers one Show QR code action after the warning, without preparing any details', () => {
    const prepare = vi.spyOn(LocalSession.prototype, 'pairing');
    const page = device({ connected: true, desktop: true });
    const row = page.row(title)!;
    expect(row.querySelector('.setting-item-description')!.textContent).toBe(
      'Show the same photos on another device, even when this Mac is off. Do not show the code while sharing or recording your screen.');
    expect([...row.querySelectorAll('button')].map(el => el.textContent)).toEqual(['Show QR code']);
    expect(page.root.querySelector('canvas, textarea, .div-auth-key')).toBeNull();
    expect([...page.root.querySelectorAll('.mod-cta')].map(el => el.textContent)).toEqual(['Show QR code']);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('shows progress once, contains the error in the same row, and allows retry', async () => {
    const prepare = vi.spyOn(LocalSession.prototype, 'pairing').mockRejectedValueOnce(new Error('private'));
    const page = device({ connected: true, desktop: true });
    page.click('Show QR code');
    expect(page.find('Show QR code')!.disabled).toBe(true);
    expect(page.row(title)!.textContent).toContain('Preparing pairing details…');
    page.click('Show QR code');
    expect(prepare).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(page.row(title)!.querySelector('.div-auth-error')?.textContent)
      .toBe('Could not connect. Check your internet connection and try again.'));
    expect(page.canvas()).toBeNull();
    expect(page.find('Show QR code')!.disabled).toBe(false);
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.canvas()).not.toBeNull());
  });

  it('offers a retry when a canvas is unavailable, without leaving a blank panel', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(null);
    const page = device({ connected: true, desktop: true });
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.row(title)!.querySelector('.div-auth-error')?.textContent)
      .toBe('Could not draw the QR code. Try again.'));
    expect(page.canvas()).toBeNull();
    expect(page.find('Show QR code')!.disabled).toBe(false);
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.canvas()).not.toBeNull());
  });

  it('opens the steps and draws a black-on-white code for the exact link in one press', async () => {
    const details = await seal(demo);
    vi.spyOn(LocalSession.prototype, 'pairing').mockResolvedValueOnce(details);
    const page = await pairing();
    const row = page.row(title)!;
    for (const text of ['Scan to connect', 'Open the Camera app on your iPhone or iPad',
      'Point it at the code and tap the link', 'In Obsidian, select Connect',
      'Anyone who scans this code can view your Google Drive. Keep it private.']) {
      expect(row.textContent).toContain(text);
    }
    for (const button of [manual, 'Done']) expect(row.contains(page.find(button)!)).toBe(true);
    expect(page.root.querySelector('textarea, .div-auth-key')).toBeNull();
    expect(page.find('Copy encrypted data')).toBeUndefined();
    const canvas = page.canvas()!;
    expect(row.contains(canvas)).toBe(true);
    expect(canvas.getAttribute('aria-label')).toBe('Pairing QR code');
    expect(canvas.width).toBeGreaterThanOrEqual(280);
    expect(pixels!.quietZone()).toBe(4);
    const text = pixels!.read()!.data;
    expect(text).toBe(pairingLink(details));
    const pair = readPairing(received(text))!;
    expect(await unseal(pair.packet, pair.code)).toEqual(demo);
  });

  it('puts the privacy warning once above the visible and hidden QR, restoring the usual descriptions on exit', async () => {
    vi.useFakeTimers();
    const page = await pairing();
    const row = page.row(title)!;
    const warning = 'Anyone who scans this code can view your Google Drive. Keep it private.';
    const summary = 'Show the same photos on another device, even when this Mac is off.';
    const description = () => row.querySelector('.setting-item-description')!.textContent;
    const checkWarning = () => {
      expect(description()).toBe(warning);
      expect(row.textContent!.split(warning)).toHaveLength(2);
    };
    checkWarning();
    await vi.advanceTimersByTimeAsync(QR_VISIBLE);
    checkWarning();
    page.click(manual);
    await vi.waitFor(() => expect(page.find('Copy encrypted data')).toBeDefined());
    expect(description()).toBe(summary);
    expect(row.textContent).not.toContain(warning);
    page.click('Done');
    expect(description()).toBe(summary + ' Do not show the code while sharing or recording your screen.');
  });

  it.each([manual, 'Done', 'Disconnect'])('returns focus only from replaced pairing controls on timeout: %s', async label => {
    vi.useFakeTimers();
    const page = await pairing();
    const focused = page.find(label)!;
    focused.focus();
    expect(document.activeElement).toBe(focused);
    await vi.advanceTimersByTimeAsync(QR_VISIBLE);
    expect(document.activeElement).toBe(label === 'Disconnect' ? focused : page.find('Show QR code'));
  });

  it('counts down every second without a live announcement', async () => {
    vi.useFakeTimers();
    const page = await pairing();
    const time = page.root.querySelector('.div-auth-time')!;
    expect(time.textContent).toBe('Hides in 2:00');
    expect(time.closest('[role=status], [role=alert], [aria-live=polite], [aria-live=assertive]')).toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(time.textContent).toBe('Hides in 1:59');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(time.textContent).toBe('Hides in 1:58');
    await vi.advanceTimersByTimeAsync(57_000);
    expect(time.textContent).toBe('Hides in 1:01');
  });

  it('clears pixels at two minutes, then draws a different code on request', async () => {
    vi.useFakeTimers();
    const page = await pairing();
    const canvas = page.canvas()!;
    const first = received(pixels!.read()!.data);
    expect(QR_VISIBLE).toBe(120_000);
    await vi.advanceTimersByTimeAsync(119_999);
    expect(page.canvas()).toBe(canvas);
    expect(page.root.textContent).toContain('Hides in 0:01');
    await vi.advanceTimersByTimeAsync(1);
    expect(page.canvas()).toBeNull();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    expect(page.root.textContent).toContain('The code is hidden');
    expect(page.root.querySelector('.div-auth-hidden')!.contains(page.find('Show QR code')!)).toBe(true);
    expect(document.activeElement).toBe(page.find('Show QR code'));
    await vi.advanceTimersByTimeAsync(1); // jsdom queues selectionchange when focus moves during the timeout.
    expect(vi.getTimerCount()).toBe(0);
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.canvas()).not.toBeNull());
    const second = received(pixels!.read()!.data);
    expect(second.c).not.toBe(first.c);
    expect(second.p).not.toBe(first.p);
    expect(page.root.textContent).not.toContain('The code is hidden');
  });

  it('offers manual pairing after the QR is hidden, without bringing the QR back', async () => {
    vi.useFakeTimers();
    const page = await pairing();
    const original = received(pixels!.read()!.data);
    await vi.advanceTimersByTimeAsync(QR_VISIBLE);
    page.click(manual);
    await vi.waitFor(() => expect(page.find('Copy encrypted data')).toBeDefined());
    expect(page.canvas()).toBeNull();
    expect(page.root.querySelector('.div-auth-key')!.textContent!.replace(/[\s-]/g, '')).not.toBe(original.c.replace(/-/g, ''));
    expect(page.root.textContent).toContain('Works for 10:00 more.');
  });

  it.each(['settings close', 'Done', 'disconnect', 'unload', 'pagehide'])('stops all timers and clears the QR code on %s', async reason => {
    vi.useFakeTimers();
    const page = await pairing();
    const canvas = page.canvas()!;
    if (reason === 'settings close') page.tab.close();
    if (reason === 'Done') page.click('Done');
    if (reason === 'disconnect') { page.click('Disconnect'); page.click('Disconnect'); }
    if (reason === 'unload') page.controller.dispose();
    if (reason === 'pagehide') page.root.ownerDocument.defaultView!.dispatchEvent(new Event('pagehide'));
    expect(page.root.querySelector('canvas, textarea, .div-auth-key')).toBeNull();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    await vi.advanceTimersByTimeAsync(0); // jsdom queues a selectionchange event after focus().
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['settings close', 'disconnect', 'unload', 'pagehide'])('ignores a late pairing response after %s', async reason => {
    vi.useFakeTimers();
    const details = await seal(demo);
    let answer!: (data: typeof details) => void;
    vi.spyOn(LocalSession.prototype, 'pairing').mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    const page = device({ connected: true, desktop: true });
    page.click('Show QR code');
    if (reason === 'settings close') page.tab.close();
    if (reason === 'disconnect') { page.click('Disconnect'); page.click('Disconnect'); }
    if (reason === 'unload') page.controller.dispose();
    if (reason === 'pagehide') page.root.ownerDocument.defaultView!.dispatchEvent(new Event('pagehide'));
    answer(details);
    await vi.advanceTimersByTimeAsync(0);
    expect(page.root.querySelector('canvas, textarea, .div-auth-key')).toBeNull();
    expect(pixels).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the QR code and keeps its original expiry when switching to manual', async () => {
    vi.useFakeTimers();
    const page = await pairing();
    const canvas = page.canvas()!;
    const first = received(pixels!.read()!.data);
    await vi.advanceTimersByTimeAsync(60_000);
    page.click(manual);
    expect(page.canvas()).toBeNull();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    expect(page.root.querySelector('.div-auth-key')!.textContent!.replace(/[\s-]/g, '')).toBe(first.c.replace(/-/g, ''));
    expect(page.root.textContent).toContain('Works for 9:00 more.');
    page.click(scan);
    await vi.waitFor(() => expect(page.canvas()).not.toBeNull());
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(received(pixels!.read()!.data).c).not.toBe(first.c);
    page.click('Done');
    await vi.advanceTimersByTimeAsync(0); // jsdom queues a selectionchange event after focus().
    expect(vi.getTimerCount()).toBe(0);
  });

  it('opens only the manual steps when the link is too long', async () => {
    const page = device({ connected: true, desktop: true, grant: { ...demo, refresh: 'r'.repeat(1500) } });
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.find('Copy encrypted data')).toBeDefined());
    expect(page.root.textContent).toContain('Connect with a code');
    expect(page.root.textContent).not.toContain('Scan to connect');
    expect(page.root.textContent).not.toContain('Show QR code');
    expect(page.find(scan)).toBeUndefined();
    expect(page.canvas()).toBeNull();
    expect(page.root.querySelector('.div-auth-key')).not.toBeNull();
    expect(page.root.querySelector('textarea')).toBeNull();
  });
});

describe('scanned link on a phone or tablet', () => {
  const params = async (time?: number) => received(pairingLink(await seal(demo, time))!);
  const untouched = (page: ReturnType<typeof device>) => {
    expect(ui.request).not.toHaveBeenCalled();
    expect(page.setSecret).not.toHaveBeenCalled();
    expect(page.saveData).not.toHaveBeenCalled();
  };

  it.each(['1.11.4', '1.13.0'])('explains Drive access before connecting on Obsidian %s', async version => {
    ui.version = version;
    const page = device();
    page.controller.receive(await params());
    const modal = page.modal()!;
    expect(modal.querySelector('.modal-title')!.textContent).toBe('Connect Google Drive?');
    expect(modal.querySelector('p')!.textContent).toBe('Only continue if you just scanned the QR code on your own Mac.');
    expect(modal.textContent).toContain('This device can view and download all files this account can access in Google Drive.');
    expect([...modal.querySelectorAll('button')].map(el => el.textContent)).toEqual(['Connect', 'Cancel']);
    await settle();
    untouched(page);
    page.click('Connect');
    await vi.waitFor(() => expect(ui.notices).toEqual(['Connected to Google Drive.']));
    expect(page.modal()).toBeNull();
    expect(page.controller.connected()).toBe(true);
    expect(page.setSecret.mock.calls).toEqual([[SECRET, JSON.stringify(demo)]]);
    expect(page.row('Google Drive')!.textContent).toContain('Connected on this device.');
    expect(page.saveData).not.toHaveBeenCalled();
  });

  it.each(['Cancel', 'dismiss'])('sends and stores nothing after %s', async way => {
    const page = device();
    page.controller.receive(await params());
    if (way === 'Cancel') page.click('Cancel');
    else page.controller.dispose();
    await settle();
    expect(page.modal()).toBeNull();
    expect(page.controller.connected()).toBe(false);
    untouched(page);
    expect(ui.notices).toEqual([]);
  });

  it('stores nothing when it is canceled while Google is checking', async () => {
    const page = device();
    let answer!: (value: object) => void;
    ui.request.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    page.controller.receive(await params());
    page.click('Connect');
    await vi.waitFor(() => expect(ui.request).toHaveBeenCalledOnce());
    page.click('Cancel');
    answer({ status: 200, json: { scope: READ_SCOPE, access_token: 'late', token_type: 'Bearer', expires_in: 3600 } });
    await settle();
    expect(page.controller.connected()).toBe(false);
    expect(page.setSecret).not.toHaveBeenCalled();
    expect(ui.notices).toEqual([]);
  });

  it('keeps an existing connection', async () => {
    const page = device({ connected: true });
    page.controller.receive(await params());
    expect(page.modal()).toBeNull();
    expect(ui.notices).toEqual(['This device is already connected. Disconnect it in the plugin settings first.']);
    expect(page.controller.connected()).toBe(true);
    untouched(page);
  });

  it.each<[string, (good: Record<string, string>) => Record<string, unknown>]>([
    ['another version', good => ({ ...good, v: '2' })],
    ['no version', ({ p, c }) => ({ p, c })],
    ['no packet', ({ v, c }) => ({ v, c })],
    ['no code', ({ v, p }) => ({ v, p })],
    ['a packet over 12000 characters', good => ({ ...good, p: good.p.padEnd(12001, 'x') })],
    ['a code over 128 characters', good => ({ ...good, c: good.c.padEnd(129, '-') })],
    ['another kind of packet', good => ({ ...good, p: '<img src=x>' })],
    ['a code that is not hexadecimal', good => ({ ...good, c: 'z'.repeat(32) })],
    ['a parameter without a value', good => ({ ...good, p: 'true' })],
    ['values that are not text', good => ({ ...good, p: [good.p], c: {} })],
  ])('refuses a link with %s', async (_name, change) => {
    const page = device();
    page.controller.receive(change(await params()));
    expect(page.modal()).toBeNull();
    expect(ui.notices).toEqual(['This pairing code is not valid. Show a new QR code on your Mac.']);
    untouched(page);
  });

  it.each(['1.11.4', '1.13.0'])('explains an expired scan inside the dialog and stores nothing on Obsidian %s', async version => {
    ui.version = version;
    const page = device();
    page.controller.receive(await params(Date.now() - PAIR_TTL - 1000));
    page.click('Connect');
    await vi.waitFor(() => expect(page.modal()!.querySelector('.div-auth-error')).not.toBeNull());
    expect(page.modal()!.querySelector('.div-auth-error')!.textContent).toBe(
      'The pairing details expired or the device clocks differ. Show a new QR code on your Mac.');
    untouched(page);
    expect(ui.notices).toEqual([]);
  });

  it('only shows a hint on desktop', async () => {
    const page = device({ desktop: true });
    page.controller.receive(await params());
    expect(page.modal()).toBeNull();
    expect(ui.notices).toEqual(['Scan this code with your iPhone or iPad.']);
    untouched(page);
  });

  const other: Grant = { ...demo, refresh: 'second-grant' };
  const later = async () => received(pairingLink(await seal(other))!);

  it.each(['valid', 'invalid'])('ignores a second, %s link while the dialog is open and connects the first', async kind => {
    const page = device();
    page.controller.receive(await params());
    const modal = page.modal()!;
    const before = modal.outerHTML;
    page.controller.receive(kind === 'valid' ? await later() : { v: '2' });
    expect([...document.querySelectorAll('.modal')]).toEqual([modal]);
    expect(modal.outerHTML).toBe(before);
    expect(ui.notices).toEqual([]);
    page.click('Connect');
    await vi.waitFor(() => expect(ui.notices).toEqual(['Connected to Google Drive.']));
    expect(page.setSecret.mock.calls).toEqual([[SECRET, JSON.stringify(demo)]]);
  });

  it('ignores a second link while the first is connecting', async () => {
    const page = device();
    let answer!: (value: object) => void;
    ui.request.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    page.controller.receive(await params());
    const modal = page.modal();
    page.click('Connect');
    await vi.waitFor(() => expect(ui.request).toHaveBeenCalledOnce());
    page.controller.receive(await later());
    expect(page.modal()).toBe(modal);
    answer({ status: 200, json: { scope: READ_SCOPE, access_token: 'first', token_type: 'Bearer', expires_in: 3600 } });
    await vi.waitFor(() => expect(ui.notices).toEqual(['Connected to Google Drive.']));
    expect(page.setSecret.mock.calls).toEqual([[SECRET, JSON.stringify(demo)]]);
  });

  it('accepts the next link once the dialog was canceled', async () => {
    const page = device();
    page.controller.receive(await params());
    page.click('Cancel');
    page.controller.receive(await later());
    page.click('Connect');
    await vi.waitFor(() => expect(page.setSecret.mock.calls).toEqual([[SECRET, JSON.stringify(other)]]));
  });

  it('never repeats the packet or the code in notices, messages, plugin data or the page', async () => {
    const cases: [Pair, () => ReturnType<typeof device>][] = [
      [await seal(demo), () => device()],
      [await seal(demo, Date.now() - PAIR_TTL - 1000), () => device()],
      [await seal(demo), () => device({ connected: true })],
      [await seal(demo), () => device({ desktop: true })],
      [{ packet: 'not-a-packet-9f3a7c', code: 'not-a-code-51be' }, () => device()],
      // Right shape, wrong contents: decryption fails.
      [{ packet: (await seal(demo)).packet, code: (await seal(demo)).code }, () => device()],
    ];
    for (const [pair, start] of cases) {
      ui.notices.length = 0;
      const page = start();
      page.controller.receive({ v: '1', p: pair.packet, c: pair.code });
      const seen = [document.body.innerHTML];
      if (page.modal()) {
        page.click('Connect');
        await vi.waitFor(() => expect(page.modal()?.querySelector('.div-auth-error') ?? ui.notices[0]).toBeTruthy());
      }
      seen.push(document.body.innerHTML, ...ui.notices, JSON.stringify(page.saveData.mock.calls));
      for (const text of seen) {
        expect(text).not.toContain(pair.packet);
        expect(text).not.toContain(pair.code);
      }
      page.controller.dispose();
      document.body.replaceChildren();
    }
    // The console is checked after every test in this file.
  });
});

it('registers the link before anything can delay the plugin', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  expect(main).toContain('registerObsidianProtocolHandler(PAIR_ACTION');
  expect(main.indexOf('registerObsidianProtocolHandler')).toBeLessThan(main.indexOf('await '));
  for (const file of ['auth', 'auth-core', 'auth-state', 'pair-qr', 'pair-panel', 'settings-data', 'main']) {
    expect(readFileSync(`src/${file}.ts`, 'utf8')).not.toMatch(/console\.(log|info|warn|error|debug)|localStorage/);
  }
});
