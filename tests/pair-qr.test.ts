// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { AuthController } from '../src/auth';
import { PAIR_TTL, READ_SCOPE, seal, unseal, type Grant } from '../src/auth-core';
import { PAIR_ACTION, pairingLink, QR_VISIBLE, readPairing, type Pair } from '../src/pair-qr';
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

function device({ connected = false, desktop = false } = {}) {
  ui.platform.isDesktopApp = desktop;
  const saved = new Map(connected ? [[SECRET, JSON.stringify(demo)]] : []);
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
    manual: () => root.querySelector<HTMLDetailsElement>('.div-auth-manual > details')!,
    canvas: () => root.querySelector('canvas'),
    modal: () => document.querySelector<HTMLElement>('.modal'),
  };
}
async function pairing() {
  const page = device({ connected: true, desktop: true });
  page.click('Start pairing');
  await vi.waitFor(() => expect(page.manual()).not.toBeNull());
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

  it('offers the code without drawing it', async () => {
    const page = await pairing();
    const row = page.row('Scan with your iPhone or iPad')!;
    expect(row.querySelector('.setting-item-description')!.textContent).toBe('Open the Camera app and scan the code. Anyone who captures this code can view your Google Drive, so do not show it while sharing or recording your screen.');
    expect([...row.querySelectorAll('button')].map(el => el.textContent)).toEqual(['Show QR code']);
    expect(page.canvas()).toBeNull();
    expect([...page.root.querySelectorAll('.mod-cta')].map(el => el.textContent)).toEqual(['Show QR code']);
  });

  it('draws a black-on-white code that decodes to the exact link', async () => {
    const page = await pairing();
    page.click('Show QR code');
    const canvas = page.canvas()!;
    expect(canvas.getAttribute('aria-label')).toBe('Pairing QR code');
    expect(canvas.width).toBeGreaterThanOrEqual(240);
    expect(pixels!.quietZone()).toBe(4);
    const text = pixels!.read()!.data;
    const packet = page.root.querySelector('textarea')!.value;
    const code = page.root.querySelector('.div-auth-key')!.textContent!;
    expect(text).toBe(pairingLink({ packet, code }));
    const pair = readPairing(received(text))!;
    expect(await unseal(pair.packet, pair.code)).toEqual(demo);
  });

  it('hides the code from the same button, and can show it again', async () => {
    const page = await pairing();
    page.click('Show QR code');
    const canvas = page.canvas()!;
    page.click('Hide QR code');
    expect(page.canvas()).toBeNull();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    page.click('Show QR code');
    expect(page.canvas()).not.toBeNull();
  });

  it('hides the code after 2 minutes and keeps the pairing details', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const page = await pairing();
    page.click('Show QR code');
    expect(QR_VISIBLE).toBe(120_000);
    await vi.advanceTimersByTimeAsync(119_999);
    expect(page.canvas()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(page.canvas()).toBeNull();
    expect(page.find('Show QR code')).toBeDefined();
    expect(page.manual()).not.toBeNull();
  });

  it.each(['settings close', 'the details are hidden', 'the details expire', 'the device disconnects'])('removes the code when %s', async reason => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const page = await pairing();
    if (reason === 'the details expire') await vi.advanceTimersByTimeAsync(PAIR_TTL - 60_000);
    page.click('Show QR code');
    const canvas = page.canvas()!;
    if (reason === 'settings close') page.tab.close();
    else if (reason === 'the details are hidden') page.click('Hide pairing details');
    else if (reason === 'the device disconnects') page.click('Disconnect');
    else await vi.advanceTimersByTimeAsync(60_000);
    expect(page.root.querySelector('canvas, textarea, .div-auth-key')).toBeNull();
    expect(canvas.width).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the manual method in a closed section', async () => {
    const page = await pairing();
    expect(page.manual().open).toBe(false);
    expect(page.manual().querySelector('summary')!.textContent).toBe('Pair without scanning');
    expect([...page.manual().querySelectorAll('.setting-item-name')].map(el => el.textContent)).toEqual(['Encrypted data', 'Pairing code']);
  });

  it('leaves the QR row out and opens the manual section when the link is too long', async () => {
    const page = device({ connected: true, desktop: true });
    page.tab.close();
    page.saved.set(SECRET, JSON.stringify({ ...demo, refresh: 'r'.repeat(1500) }));
    const long = new AuthController({
      app: { secretStorage: { getSecret: (id: string) => page.saved.get(id) ?? null, setSecret: vi.fn() } },
      addSettingTab: (value: unknown) => { page.tab = value as Tab; },
    } as unknown as Plugin, vi.fn(), new ImageSetting({ loadData: async () => null, saveData: vi.fn() }, vi.fn()));
    long.setup();
    page.tab.open();
    const root = page.tab.containerEl;
    page.click('Start pairing');
    await vi.waitFor(() => expect(root.querySelector('textarea')).not.toBeNull());
    expect(root.textContent).not.toContain('Scan with your iPhone or iPad');
    expect(root.textContent).not.toContain('Show QR code');
    expect(root.querySelector<HTMLDetailsElement>('.div-auth-manual > details')!.open).toBe(true);
    long.dispose();
  });
});

describe('scanned link on a phone or tablet', () => {
  const params = async (time?: number) => received(pairingLink(await seal(demo, time))!);
  const untouched = (page: ReturnType<typeof device>) => {
    expect(ui.request).not.toHaveBeenCalled();
    expect(page.setSecret).not.toHaveBeenCalled();
    expect(page.saveData).not.toHaveBeenCalled();
  };

  it('asks first, then connects', async () => {
    const page = device();
    page.controller.receive(await params());
    const modal = page.modal()!;
    expect(modal.querySelector('.modal-title')!.textContent).toBe('Connect Google Drive?');
    expect(modal.querySelector('p')!.textContent).toBe('Only continue if you just scanned the QR code on your own Mac.');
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

  it('explains an expired link inside the dialog and stores nothing', async () => {
    const page = device();
    page.controller.receive(await params(Date.now() - PAIR_TTL - 1000));
    page.click('Connect');
    await vi.waitFor(() => expect(page.modal()!.querySelector('.div-auth-error')).not.toBeNull());
    expect(page.modal()!.querySelector('.div-auth-error')!.textContent).toContain('pairing details expired');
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
  for (const file of ['auth', 'auth-core', 'auth-state', 'pair-qr', 'settings-data', 'main']) {
    expect(readFileSync(`src/${file}.ts`, 'utf8')).not.toMatch(/console\.(log|info|warn|error|debug)|localStorage/);
  }
});
