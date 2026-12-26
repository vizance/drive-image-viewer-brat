// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { AuthController } from '../src/auth';
import {
  callback, consentUrl, desktopClient, exchange, newProof, PAIR_TTL, READ_SCOPE,
  seal, unseal, type Exchange, type Grant,
} from '../src/auth-core';
import { LocalSession } from '../src/auth-state';
import { ImageSetting } from '../src/settings-data';
import { ui } from './obsidian-ui';

const host = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock('../src/auth-loopback', () => ({ signIn: host.signIn }));
vi.mock('obsidian', () => import('./obsidian-ui'));

const demo: Grant = { clientId: '1234-local-example.apps.googleusercontent.com',
  clientSecret: 'example-credentials', refresh: 'example-grant' };
const response = (access = 'example-access', scope = READ_SCOPE) => ({
  status: 200,
  data: { scope, access_token: access, token_type: 'Bearer', expires_in: 3600 },
});
function setup(post: Exchange, existing = false) {
  const store = { getSecret: () => existing ? JSON.stringify(demo) : null, setSecret: vi.fn() };
  const changed = vi.fn();
  const local = new LocalSession(store, post, changed);
  return { local, changed, store };
}

describe('Google desktop consent', () => {
  it('accepts a desktop file without inheriting endpoints or accepting a web client', () => {
    const installed = { client_id: demo.clientId, client_secret: demo.clientSecret, token_uri: 'https://example.invalid' };
    expect(desktopClient(JSON.stringify({ installed }))).toEqual({ clientId: demo.clientId, clientSecret: demo.clientSecret });
    expect(() => desktopClient(JSON.stringify({ web: installed }))).toThrow('Desktop app client');
    expect(() => desktopClient('not-json')).toThrow('Desktop app client');
  });
  it('only asks for readonly with PKCE and a fresh state, never sends the secret or verifier to the browser', async () => {
    const proof = await newProof();
    const link = new URL(consentUrl(demo, 'http://127.0.0.1:8101/', proof));
    expect(link.origin).toBe('https://accounts.google.com');
    expect(link.searchParams.get('scope')).toBe(READ_SCOPE);
    expect(link.searchParams.get('code_challenge_method')).toBe('S256');
    expect(link.searchParams.get('code_challenge')).toBe(Buffer.from(await crypto.subtle.digest(
      'SHA-256', new TextEncoder().encode(proof.verifier),
    )).toString('base64url'));
    expect(link.href).not.toContain(proof.verifier);
    expect(link.href).not.toContain(demo.clientSecret);
    expect(proof.state).not.toBe((await newProof()).state);
  });
  it('rejects wrong and duplicate state, a foreign path, a duplicate code and a canceled grant', () => {
    const verify = (raw: string) => callback(raw, 'http://127.0.0.1:4000/', 'unique');
    expect(verify('/?state=unique&code=ok')).toBe('ok');
    expect(verify('/?state=wrong&code=ok')).toBeNull();
    expect(verify('/?state=unique&state=wrong&code=ok')).toBeNull();
    expect(verify('/?state=unique&code=a&code=b')).toBeNull();
    expect(verify('//example.invalid/?state=unique&code=ok')).toBeNull();
    expect(() => verify('/?state=unique&error=access_denied')).toThrow('Google did not grant access');
  });
  it('requires the grant, correct scope and bearer type before accepting credentials', async () => {
    const params = { code: 'example-code', verifier: 'example-verifier', redirect: 'http://127.0.0.1:8101/' };
    const credentials = { clientId: demo.clientId, clientSecret: demo.clientSecret };
    const session = await exchange(async form => {
      expect(form.get('grant_type')).toBe('authorization_code');
      expect(form.get('code_verifier')).toBe(params.verifier);
      expect(form.get('redirect_uri')).toBe(params.redirect);
      return { status: 200, data: { ...response().data, refresh_token: demo.refresh } };
    }, credentials, params);
    expect(session.grant).toEqual(demo);
    await expect(exchange(async () => response(), credentials, params)).rejects.toThrow('Google did not grant ongoing access');
    await expect(exchange(async () => response('x', READ_SCOPE + ' email'), demo)).rejects.toThrow('read-only access to Google Drive');
    await expect(exchange(async () => response('x', ''), demo)).rejects.toThrow('read-only access to Google Drive');
    await expect(exchange(async () => { throw new Error('sensitive'); }, demo)).rejects.not.toThrow('sensitive');
  });
});

describe('Encrypted cross-device transfer', () => {
  it('preserves a valid grant and rejects wrong keys, changes and expired packets', async () => {
    const t = Date.now();
    const packet = await seal(demo, t);
    expect(packet.packet).not.toContain(demo.refresh);
    expect(packet.packet).not.toContain(demo.clientSecret);
    expect(packet.code.replace(/-/g, '')).toMatch(/^[A-F0-9]{32}$/);
    expect(await unseal(packet.packet, packet.code.replace(/-/g, '').toLowerCase(), t)).toEqual(demo);
    expect((await seal(demo, t)).packet).not.toBe(packet.packet);
    const changed = packet.packet.slice(0, 27) + (packet.packet[27] === 'z' ? 'x' : 'z') + packet.packet.slice(28);
    await expect(unseal(changed, packet.code, t)).rejects.toThrow('encrypted data or pairing code is incorrect');
    await expect(unseal(packet.packet, (await seal(demo, t)).code, t)).rejects.toThrow('encrypted data or pairing code is incorrect');
    await expect(unseal(packet.packet, packet.code, t + PAIR_TTL)).rejects.toThrow('pairing details expired');
    await expect(unseal(packet.packet, packet.code, t - 60000)).rejects.toThrow('device clocks differ');
  });
  it('validates the imported grant before persistence, then stores only refresh material in SecretStorage', async () => {
    const transfer = await seal(demo);
    const post = vi.fn(async () => response());
    const { local, store, changed } = setup(post);
    await expect(local.token()).rejects.toThrow('Google Drive is disconnected');
    expect(post).not.toHaveBeenCalled();
    await local.link(transfer.packet, transfer.code, new AbortController().signal);
    expect(post).toHaveBeenCalledOnce();
    expect(local.connected()).toBe(true);
    expect(await local.token()).toBe('example-access');
    expect(store.setSecret).toHaveBeenCalledWith('drive-image-viewer-google-grant', JSON.stringify(demo));
    expect(changed).toHaveBeenCalledOnce();
    local.disconnect();
    expect(store.setSecret).toHaveBeenLastCalledWith('drive-image-viewer-google-grant', '');
    expect(local.connected()).toBe(false);
  });
  it('does not save credentials when Google denies the grant', async () => {
    const packet = await seal(demo);
    const { local, store } = setup(async () => ({ status: 400, data: { error: 'invalid_grant' } }));
    await expect(local.link(packet.packet, packet.code, new AbortController().signal)).rejects.toThrow('Google access has expired or been revoked');
    expect(local.connected()).toBe(false);
    expect(store.setSecret).not.toHaveBeenCalled();
  });
  it('reopens an existing account under the same local key without changing the stored grant', async () => {
    const store = { getSecret: vi.fn(() => JSON.stringify(demo)), setSecret: vi.fn() };
    const post = vi.fn(async () => response());
    const local = new LocalSession(store, post, vi.fn());
    expect(store.getSecret).toHaveBeenCalledWith('drive-image-viewer-google-grant');
    expect(local.connected()).toBe(true);
    expect(post).not.toHaveBeenCalled();
    expect(await local.token()).toBe('example-access');
    expect(store.setSecret).not.toHaveBeenCalled();
    local.dispose();
  });
  it('deduplicates concurrent refresh and handles a stale 401 only once', async () => {
    let i = 0;
    const { local } = setup(async form => {
      expect(form.get('grant_type')).toBe('refresh_token');
      expect(form.get('refresh_token')).toBe(demo.refresh);
      return response('access-' + ++i);
    }, true);
    expect(await Promise.all([local.token(), local.token()])).toEqual(['access-1', 'access-1']);
    expect(await local.token('access-1')).toBe('access-2');
    expect(await local.token('access-1')).toBe('access-2');
    expect(i).toBe(2);
  });
  it('does not restore a disconnected or disposed grant after a stale response', async () => {
    for (const action of ['disconnect', 'dispose'] as const) {
      const { local, store } = setup(async () => response(), true);
      const pending = local.token();
      local[action]();
      await expect(pending).rejects.toThrow('Google Drive is disconnected');
      expect(local.connected()).toBe(false);
      expect(store.setSecret).toHaveBeenCalledTimes(action === 'disconnect' ? 1 : 0);
    }
  });
});

const read = (path: string) => readFileSync(path, 'utf8');
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

type Tab = {
  containerEl: HTMLElement; open(): void; close(): void; update(): void;
  getSettingDefinitions(): { items: { name: string; desc: string | DocumentFragment; searchable: boolean }[] }[];
};

// Obsidian builds this page in two ways. Both have to behave the same.
describe.each(['1.11.4', '1.13.0'])('Settings page on Obsidian %s', version => {
  let controller: AuthController | undefined;
  let copied: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;
  let opened: ReturnType<typeof vi.spyOn>;

  function open(connected: boolean, desktop = true) {
    ui.version = version;
    ui.platform.isDesktopApp = desktop;
    const saved = new Map(connected ? [['drive-image-viewer-google-grant', JSON.stringify(demo)]] : []);
    const secretStorage = {
      getSecret: (id: string) => saved.get(id) ?? null,
      setSecret: (id: string, value: string) => { saved.set(id, value); },
    };
    const store = { loadData: async () => null, saveData: vi.fn(async (_data: unknown) => {}) };
    const resized = vi.fn();
    let tab!: Tab;
    controller = new AuthController({
      app: { secretStorage }, addSettingTab: (value: unknown) => { tab = value as Tab; },
    } as unknown as Plugin, vi.fn(), new ImageSetting(store, resized));
    controller.setup();
    tab.open();
    const root = tab.containerEl;
    const find = (label: string) => [...root.querySelectorAll('button')].find(el =>
      (el.getAttribute('aria-label') ?? el.textContent) === label);
    return {
      tab, root, saved, find, store, resized,
      click(label: string) {
        const el = find(label);
        if (!el) throw new Error('Missing button: ' + label);
        el.click();
      },
      // Each row reports its own progress. At most one has something to say.
      status: () => {
        const all = [...root.querySelectorAll<HTMLElement>('.div-auth-status')];
        return all.find(el => el.textContent) ?? all[0];
      },
      rows: () => [...root.querySelectorAll<HTMLElement>('.setting-item')].map(el => ({
        el,
        title: el.querySelector('.setting-item-name')!.textContent!,
        text: el.querySelector('.setting-item-description')!.textContent!,
        buttons: [...el.querySelectorAll('button')].filter(b => !b.hidden).map(b => b.textContent),
      })),
      field: (label: string) => root.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')!,
    };
  }
  const titles = (page: ReturnType<typeof open>) => page.rows().map(row => row.title);
  function choose(page: ReturnType<typeof open>, content: string) {
    const input = page.root.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { configurable: true,
      value: [{ size: content.length, text: async () => content }] });
    input.dispatchEvent(new Event('change'));
  }
  const desktopFile = JSON.stringify({ installed: { client_id: demo.clientId, client_secret: demo.clientSecret } });

  beforeEach(() => {
    copied = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copied } });
    opened = vi.spyOn(window, 'open').mockReturnValue(null);
    ui.request.mockReset().mockResolvedValue({ status: 200, json: response().data });
    host.signIn.mockReset();
    // The pixel-level assertions run separately in pair-qr.test.ts.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect() {} } as unknown as RenderingContext);
  });
  afterEach(() => {
    controller?.dispose();
    controller = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('identifies itself as Google Drive Image Viewer 1.1.0 under the same plugin ID', () => {
    expect(JSON.parse(read('manifest.json'))).toMatchObject({
      name: 'Google Drive Image Viewer', id: 'drive-image-viewer', version: '1.1.0', minAppVersion: '1.11.4',
    });
  });
  it.each([
    [true, true, 'Connected on this device.'], [true, false, 'Connected on this device.'],
    [false, true, 'Not connected on this device.'],
  ])('shows the connection first (connected %s, desktop %s)', (connected, desktop, text) => {
    expect(open(connected, desktop).rows()[0]).toMatchObject({
      title: 'Google Drive', text, buttons: connected ? ['Disconnect'] : [],
    });
  });
  it('lists desktop setup as three rows with one button each and a single call to action', () => {
    const page = open(false);
    expect(titles(page)).toEqual(['Google Drive', '1. Create a Google OAuth client',
      '2. Turn on the Google Drive API', '3. Sign in with the JSON file', 'Image size in notes', 'Try the demo']);
    const steps = page.rows().slice(1, 4);
    expect(steps.map(row => row.buttons)).toEqual([['Open Google Cloud'], ['Open API page'], ['Choose JSON and sign in']]);
    for (const { text } of steps) expect(text).toMatch(/^[^.]+\.( [^.]+\.)?$/);
    expect(steps[2].text).toContain('view and download all files in your Google Drive');
    expect([...page.root.querySelectorAll('.mod-cta')].map(el => el.textContent)).toEqual(['Choose JSON and sign in']);
    page.click('Open Google Cloud');
    page.click('Open API page');
    expect(opened.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      'https://console.cloud.google.com/auth/overview/personal',
      'https://console.cloud.google.com/apis/library/drive.googleapis.com',
    ]);
  });
  const manual = "Can't scan? Use a code instead";
  const scan = 'Scan a QR code instead';
  function enterCode() {
    const page = open(false, false);
    page.click(manual);
    return page;
  }
  function type(field: HTMLInputElement, value: string) {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const compactCode = 'aaaabbbbccccddddeeeeffff00001111';
  const displayedCode = 'AAAA-BBBB-CCCC-DDDD\nEEEE-FFFF-0000-1111';
  const missing = 'Enter both the encrypted data and the pairing code.';
  const copiedHint = "Copied. On your iPhone or iPad, open this plugin's settings, select Can't scan? Use a code instead, then paste the encrypted data.";
  it('lists connected desktop actions as rows', () => {
    const page = open(true);
    expect(titles(page)).toEqual(['Google Drive', 'Pair an iPhone or iPad', 'Image size in notes', 'Try the demo']);
    expect(page.rows()[1].buttons).toEqual(['Show QR code']);
  });
  it('does not offer pairing from a connected phone or tablet', () => {
    expect(titles(open(true, false))).toEqual(['Google Drive', 'Image size in notes', 'Try the demo']);
  });
  it('shows scanning steps first with no manual fields on a phone or tablet', () => {
    const page = open(false, false);
    expect(titles(page)).toEqual(['Connect with your Mac', 'Image size in notes', 'Try the demo']);
    const [first] = page.rows();
    expect(first.text).toBe('Not connected');
    expect(first.buttons).toEqual([manual]);
    const steps = [
      "On your Mac, sign in to Google Drive in this plugin's settings, then select Show QR code",
      'Scan it with the Camera app on this device',
      'Tap the link, then select Connect',
      'This plugin can view every file in your Google Drive. Connect only your own devices.',
    ];
    for (const step of steps) expect(first.el.textContent).toContain(step);
    expect(page.root.querySelector('input, textarea')).toBeNull();
  });
  it('replaces scanning steps with two labelled fields and one Connect button', () => {
    const page = enterCode();
    const [card] = page.rows();
    expect(card.el.textContent).toContain('Connect with a code');
    expect(card.el.textContent).toContain('Paste the encrypted data');
    expect(card.el.textContent).toContain("On your Mac, select Show QR code, then Can't scan?");
    expect(card.el.textContent).toContain('Type the code shown on your Mac');
    expect(card.el.textContent).not.toContain('Scan it with the Camera app on this device');
    expect(card.buttons).toContain(scan);
    expect([...page.root.querySelectorAll('.mod-cta')].map(el => el.textContent)).toEqual(['Connect']);
    for (const [label, limit] of [['Encrypted data', '12000'], ['Pairing code', '128']]) {
      const field = page.field(label);
      expect(card.el.contains(field)).toBe(true);
      expect(field.closest('.div-auth-field')).not.toBeNull();
      expect(field.type).toBe('password');
      expect(Object.fromEntries(['autocomplete', 'autocorrect', 'autocapitalize', 'spellcheck', 'maxlength']
        .map(name => [name, field.getAttribute(name)]))).toEqual({
        autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: limit });
    }
  });
  it('shows and hides the code with an eye button inside its field', () => {
    const page = enterCode();
    const field = page.field('Pairing code');
    const toggle = page.find('Show code')!;
    expect(field.parentElement!.contains(toggle)).toBe(true);
    expect(toggle.querySelector('svg')).not.toBeNull();
    page.click('Show code');
    expect(field.type).toBe('text');
    expect(page.find('Hide code')!.getAttribute('aria-pressed')).toBe('true');
    page.click('Hide code');
    expect(field.type).toBe('password');
    expect(page.find('Show code')!.getAttribute('aria-pressed')).toBe('false');
  });
  it('shows all eight groups only on request, updates edits and wipes the visible copy on hide', () => {
    const page = enterCode();
    const field = page.field('Pairing code');
    type(field, compactCode);
    expect(page.root.textContent).not.toContain(displayedCode);
    page.click('Show code');
    const preview = () => field.closest('.div-auth-field')!.querySelector('.div-auth-key');
    expect(preview()?.textContent).toBe(displayedCode);
    type(field, compactCode.slice(0, -1));
    expect(page.root.textContent).not.toContain(displayedCode);
    type(field, compactCode.slice(0, -1) + '2');
    const visible = preview()!;
    expect(visible.textContent).toBe(displayedCode.slice(0, -1) + '2');
    page.click('Hide code');
    expect(visible.textContent).toBe('');
    expect(field.type).toBe('password');
    expect(field.value).toBe(compactCode.slice(0, -1) + '2');
    expect(page.root.textContent).not.toContain('AAAA-BBBB-CCCC-DDDD');
  });
  it.each(['Encrypted data', 'Pairing code'])('clears the missing-field error when %s is filled last', last => {
    const page = enterCode();
    const link = vi.spyOn(LocalSession.prototype, 'link');
    page.click('Connect');
    expect(page.status().textContent).toBe(missing);
    const other = last === 'Encrypted data' ? 'Pairing code' : 'Encrypted data';
    type(page.field(other), 'example');
    type(page.field(last), ' ');
    expect(page.status().textContent).toBe(missing);
    type(page.field(last), 'example');
    expect(page.status().textContent).toBe('');
    expect(page.root.querySelector('.div-auth-error')).toBeNull();
    expect(page.find('Connect')!.disabled).toBe(false);
    expect(link).not.toHaveBeenCalled();
    expect(ui.request).not.toHaveBeenCalled();
    expect(page.saved.size).toBe(0);
  });
  it.each([
    ['empty', missing],
    ['wrong', 'The encrypted data or pairing code is incorrect.'],
    ['expired', 'The pairing details expired or the device clocks differ. On your Mac, select Show new code. Copy the new encrypted data and enter the new code.'],
    ['rejected', 'Google access has expired or been revoked.'],
  ])('explains %s details in the manual card and leaves empty fields ready for retry', async (reason, message) => {
    const page = enterCode();
    const transfer = await seal(demo, Date.now() - (reason === 'expired' ? PAIR_TTL : 0));
    if (reason === 'rejected') ui.request.mockResolvedValueOnce({ status: 400, json: { error: 'invalid_grant' } });
    const [data, code] = [page.field('Encrypted data'), page.field('Pairing code')];
    data.value = transfer.packet;
    code.value = reason === 'empty' ? ' ' : reason === 'wrong' ? 'bad-code' : transfer.code;
    page.click('Show code');
    page.click('Connect');
    expect([data.value, code.value]).toEqual(['', '']);
    await vi.waitFor(() => expect(page.rows()[0].el.querySelector('.div-auth-error')?.textContent).toContain(message));
    if (reason === 'expired') expect(page.status().textContent).not.toContain('QR code');
    expect(page.field('Encrypted data').value).toBe('');
    expect(page.field('Pairing code').value).toBe('');
    expect(page.field('Pairing code').type).toBe('password');
    expect(page.find('Connect')!.disabled).toBe(false);
    expect(page.saved.size).toBe(0);
    expect(ui.request).toHaveBeenCalledTimes(reason === 'rejected' ? 1 : 0);
  });
  it('clears both values on submit, then connects the device', async () => {
    const page = enterCode();
    const transfer = await seal(demo);
    const [data, code] = [page.field('Encrypted data'), page.field('Pairing code')];
    data.value = transfer.packet;
    type(code, transfer.code);
    page.click('Show code');
    const visible = page.root.querySelector('.div-auth-key')!;
    expect(visible?.textContent?.replace('\n', '-')).toBe(transfer.code);
    page.click('Connect');
    expect(visible.textContent).toBe('');
    expect([data.value, code.value]).toEqual(['', '']);
    expect(page.status().textContent).toBe('Checking access with Google…');
    await vi.waitFor(() => expect(page.rows()[0].text).toBe('Connected on this device.'));
    expect(page.saved.get('drive-image-viewer-google-grant')).toBe(JSON.stringify(demo));
    expect(page.root.querySelector('input')).toBeNull();
  });
  it.each(['switch', 'close', 'pagehide'])('clears both typed values on %s', way => {
    const page = enterCode();
    const [data, code] = [page.field('Encrypted data'), page.field('Pairing code')];
    data.value = 'typed';
    type(code, compactCode);
    page.click('Show code');
    const visible = page.root.querySelector('.div-auth-key')!;
    expect(visible?.textContent).toBe(displayedCode);
    if (way === 'switch') page.click(scan);
    else if (way === 'pagehide') {
      page.root.ownerDocument.defaultView!.dispatchEvent(new Event('pagehide'));
      expect([data.value, code.value]).toEqual(['', '']);
      expect(page.root.querySelector('input')).toBeNull();
      page.tab.open();
    } else {
      page.tab.close();
      expect(page.root.childElementCount).toBe(0);
      page.tab.open();
    }
    expect([data.value, code.value]).toEqual(['', '']);
    expect(visible.textContent).toBe('');
    expect(page.root.textContent).not.toContain(displayedCode);
    expect(page.root.querySelector('input')).toBeNull();
    page.click(manual);
    expect(page.field('Pairing code').type).toBe('password');
    expect(page.field('Encrypted data').value).toBe('');
  });
  it.each(['switch', 'close', 'pagehide'])('does not store a late response after %s during manual connection', async way => {
    const page = enterCode();
    let answer!: (result: object) => void;
    ui.request.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    const transfer = await seal(demo);
    page.field('Encrypted data').value = transfer.packet;
    page.field('Pairing code').value = transfer.code;
    page.field('Pairing code').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(ui.request).toHaveBeenCalledOnce());
    if (way === 'switch') page.click(scan);
    else if (way === 'pagehide') page.root.ownerDocument.defaultView!.dispatchEvent(new Event('pagehide'));
    else page.tab.close();
    answer({ status: 200, json: response().data });
    await settle();
    expect(page.saved.size).toBe(0);
    expect(page.root.querySelector('input')).toBeNull();
  });
  it('signs in from the chosen file and reports a wrong file', async () => {
    host.signIn.mockResolvedValue({ code: 'example-code', redirect: 'http://127.0.0.1:8101/', verifier: 'example' });
    ui.request.mockResolvedValue({ status: 200, json: { ...response().data, refresh_token: demo.refresh } });
    const page = open(false);
    choose(page, '{}');
    await vi.waitFor(() => expect(page.status().textContent).toContain('Desktop app client'));
    expect(page.status().classList.contains('div-auth-error')).toBe(true);
    await settle();
    choose(page, desktopFile);
    await vi.waitFor(() => expect(page.rows()[0].text).toBe('Connected on this device.'));
    expect(host.signIn).toHaveBeenCalledOnce();
  });
  it('cancels a pending sign-in from the same row', async () => {
    host.signIn.mockReturnValue(new Promise(() => {}));
    const page = open(false);
    choose(page, desktopFile);
    await vi.waitFor(() => expect(host.signIn).toHaveBeenCalledOnce());
    expect(page.status().textContent).toBe('Finish signing in to Google in your browser, then return here.');
    expect(page.rows()[3].buttons).toEqual(['Choose JSON and sign in', 'Cancel']);
    expect(page.find('Choose JSON and sign in')!.disabled).toBe(true);
    page.click('Cancel');
    expect((host.signIn.mock.calls[0][1] as AbortSignal).aborted).toBe(true);
    expect(page.rows()[3].buttons).toEqual(['Choose JSON and sign in']);
    expect(page.status().textContent).toBe('');
  });
  async function manualMac() {
    const page = open(true);
    page.click('Show QR code');
    await vi.waitFor(() => expect(page.find(manual)).toBeDefined());
    page.click(manual);
    return page;
  }
  it('shows a two-line key and copies usable encrypted data, without a fallback field', async () => {
    const page = await manualMac();
    expect(page.root.querySelector('textarea')).toBeNull();
    const panel = page.rows()[1].el;
    for (const text of ['Connect with a code', 'Copy the encrypted data, then paste it on your iPhone or iPad',
      'Type this code on your iPhone or iPad', 'Never share or screenshot it.', scan]) {
      expect(panel.textContent).toContain(text);
    }
    expect(panel.textContent).not.toContain('Scan to connect');
    page.click('Copy encrypted data');
    await settle();
    const packet = copied.mock.calls[0][0];
    const code = panel.querySelector('.div-auth-key')!.textContent!;
    expect(code.split('\n')).toHaveLength(2);
    for (const line of code.split('\n')) expect(line).toMatch(/^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/);
    expect(await unseal(packet, code)).toEqual(demo);
    expect(panel.textContent).toContain(copiedHint);
    expect(page.root.querySelector('textarea')).toBeNull();
    page.click('Done');
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(page.rows()[1].buttons).toEqual(['Show QR code']);
  });
  it.each(['Done', 'disconnect', 'close', 'switch', 'expired', 'pagehide'])('selects the data only on copy failure and clears it on %s', async way => {
    vi.useFakeTimers();
    const page = await manualMac();
    copied.mockRejectedValueOnce(new Error('clipboard unavailable'));
    expect(page.root.querySelector('textarea')).toBeNull();
    page.click('Copy encrypted data');
    await vi.waitFor(() => expect(page.root.querySelector('textarea')).not.toBeNull());
    const field = page.root.querySelector('textarea')!;
    const key = page.root.querySelector('.div-auth-key')!;
    expect(key.textContent).toBeTruthy();
    const packet = copied.mock.calls[0][0];
    expect(field.value).toBe(packet);
    expect(field.readOnly).toBe(true);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, packet.length]);
    expect(page.root.textContent).toContain('Could not copy. Select the text and copy it manually.');
    if (way === 'Done') page.click('Done');
    if (way === 'disconnect') { page.click('Disconnect'); page.click('Disconnect'); }
    if (way === 'close') page.tab.close();
    if (way === 'pagehide') page.root.ownerDocument.defaultView!.dispatchEvent(new Event('pagehide'));
    if (way === 'expired') await vi.advanceTimersByTimeAsync(PAIR_TTL);
    if (way === 'switch') {
      page.click(scan);
      await vi.waitFor(() => expect(page.root.querySelector('canvas')).not.toBeNull());
      page.click('Done');
    }
    expect(field.value).toBe('');
    expect(key.textContent).toBe('');
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    await vi.advanceTimersByTimeAsync(0); // jsdom queues a selectionchange event after focus().
    expect(vi.getTimerCount()).toBe(0);
  });
  it('clears the selected data after a successful retry', async () => {
    const page = await manualMac();
    copied.mockRejectedValueOnce(new Error('clipboard unavailable'));
    page.click('Copy encrypted data');
    await settle();
    const field = page.root.querySelector('textarea')!;
    expect(field.value).toBeTruthy();
    page.click('Copy encrypted data');
    await settle();
    expect(copied.mock.calls[1][0]).toBe(copied.mock.calls[0][0]);
    expect(field.value).toBe('');
    expect(page.root.querySelector('textarea')).toBeNull();
    expect(page.root.textContent).toContain(copiedHint);
  });
  it('ignores a late copy failure when the panel has closed', async () => {
    let reject!: (reason: Error) => void;
    copied.mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }));
    const page = await manualMac();
    page.click('Copy encrypted data');
    page.click('Done');
    reject(new Error('clipboard unavailable'));
    await settle();
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(page.root.textContent).not.toContain('Could not copy');
  });
  it('counts down the original ten minutes and creates fresh details on request after expiry', async () => {
    vi.useFakeTimers();
    const started = Date.now();
    const page = await manualMac();
    const key = () => page.root.querySelector('.div-auth-key')?.textContent;
    const original = key();
    expect(original).toBeTruthy();
    expect(page.root.textContent).toContain('Works for 10:00 more. Never share or screenshot it.');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.root.textContent).toContain('Works for 9:59 more. Never share or screenshot it.');
    await vi.advanceTimersByTimeAsync(started + PAIR_TTL - Date.now() - 1);
    expect(key()).toBe(original);
    await vi.advanceTimersByTimeAsync(1);
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(page.root.textContent).toContain('This code expired');
    expect(vi.getTimerCount()).toBe(0);
    page.click('Show new code');
    await vi.waitFor(() => expect(key()).toBeTruthy());
    expect(key()).not.toBe(original);
    expect(page.root.textContent).toContain('Works for 10:00 more.');
  });
  it.each([true, false])('confirms disconnect in the first row on desktop=%s', desktop => {
    const page = open(true, desktop);
    const stored = () => page.saved.get('drive-image-viewer-google-grant');
    expect(page.find('Disconnect')!.matches('.mod-warning, .mod-cta')).toBe(false);
    page.click('Disconnect');
    const first = page.rows()[0];
    const message = desktop
      ? 'You will need your JSON file to connect again. Other paired devices stay connected.'
      : 'You will need your Mac to connect again. Other devices stay connected.';
    expect(first.title).toBe(desktop ? 'Disconnect this Mac?' : 'Disconnect this device?');
    expect(first.text).toBe(message + ' To remove access on all devices, open your Google Account.');
    expect(first.el.querySelector('a')!.href).toBe('https://myaccount.google.com/connections');
    expect(first.buttons.sort()).toEqual(['Cancel', 'Disconnect']);
    expect(page.find('Disconnect')!.classList.contains('mod-warning')).toBe(true);
    expect(document.activeElement).toBe(page.find('Cancel'));
    expect(stored()).toBe(JSON.stringify(demo));
    expect(controller!.connected()).toBe(true);
    const discarded = page.find('Disconnect')!;
    discarded.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    expect(stored()).toBe(JSON.stringify(demo));
    const cancel = page.find('Cancel')!;
    page.click('Cancel');
    discarded.click();
    expect(page.rows()[0]).toMatchObject({ title: 'Google Drive', buttons: ['Disconnect'] });
    expect(stored()).toBe(JSON.stringify(demo));
    page.click('Disconnect');
    const closed = page.find('Disconnect')!;
    cancel.click();
    expect(page.find('Disconnect')).toBe(closed);
    page.tab.close();
    closed.click();
    expect(stored()).toBe(JSON.stringify(demo));
    page.tab.open();
    expect(page.rows()[0]).toMatchObject({ title: 'Google Drive', buttons: ['Disconnect'] });
    page.click('Disconnect');
    expect(stored()).toBe(JSON.stringify(demo));
    page.click('Disconnect');
    expect(stored()).toBe('');
    expect(controller!.connected()).toBe(false);
    expect(page.rows()[0].text).toBe(desktop ? 'Not connected on this device.' : 'Not connected');
  });
  it('offers the demo link as a row', async () => {
    const page = open(false);
    const row = page.rows().at(-1)!;
    expect(row.buttons).toEqual(['Copy demo link']);
    expect(row.el.querySelector('code')!.textContent).toBe('https://drive-preview.invalid/demo');
    page.click('Copy demo link');
    await settle();
    expect(copied).toHaveBeenCalledWith('https://drive-preview.invalid/demo');
    expect(page.root.textContent).toContain('Copied. Paste the link on a blank line in a note.');
  });
  it('leaves colours to the theme and avoids raw HTML and inline styles', () => {
    const css = read('src/auth.css');
    expect(css).toMatch(/\.div-auth-error\s*\{[^}]*color:\s*var\(--text-error\)/);
    expect(css).not.toMatch(/#[a-fA-F0-9]{3,8}\b|(?:rgba?|hsla?)\(/);
    for (const [, colour] of css.matchAll(/(?:^|[;{])\s*color:\s*([^;}]+)/gm)) {
      if (colour.startsWith('color-mix(')) {
        expect(colour.trim()).toBe('color-mix(in srgb, var(--text-accent) 65%, var(--text-normal))');
      } else expect(colour.trim()).toMatch(/^(var\(--[\w-]+\)|inherit|currentColor)$/);
    }
    for (const file of ['src/auth.ts', 'src/pair-qr.ts', 'src/pair-panel.ts']) expect(read(file)).not.toMatch(/innerHTML|\.style\b/);
  });
  it('names iPhone or iPad wherever the interface names the paired device', () => {
    for (const file of ['src/auth.ts', 'src/auth-core.ts', 'src/auth-state.ts', 'src/pair-qr.ts', 'src/pair-panel.ts']) {
      expect(read(file)).not.toMatch(/iPhone(?! or iPad)/);
    }
  });
  it('changes the image size from its row, and saves nothing else', async () => {
    const page = open(true);
    const list = page.root.querySelector<HTMLSelectElement>('select[aria-label="Image size in notes"]')!;
    expect([...list.options].map(el => el.textContent)).toEqual(['Small', 'Medium', 'Large']);
    expect(list.value).toBe('small');
    list.value = 'large';
    list.dispatchEvent(new Event('change'));
    expect(page.resized.mock.calls).toEqual([['large']]);
    await settle();
    expect(page.store.saveData.mock.calls).toEqual([[{ imageSize: 'large' }]]);
    page.store.saveData.mockRejectedValueOnce(new Error('read-only disk'));
    list.value = 'medium';
    list.dispatchEvent(new Event('change'));
    await settle();
    expect(page.status().textContent).toBe('Could not save the image size. Try again.');
  });
  it('leaves nothing behind when rows are drawn again', async () => {
    const page = open(true);
    const count = () => page.root.querySelectorAll('*').length;
    const before = count();
    for (let i = 0; i < 3; i++) {
      page.click('Show QR code');
      await vi.waitFor(() => expect(page.find('Done')).toBeDefined());
      page.click('Done');
    }
    expect(count()).toBe(before);
    page.tab.close();
    page.tab.open();
    expect(count()).toBe(before);
  });
});

describe('Settings search', () => {
  const plain = (text: string | DocumentFragment) => typeof text === 'string' ? text : text.textContent;
  function build(connected: boolean, desktop: boolean) {
    ui.platform.isDesktopApp = desktop;
    let tab!: Tab;
    const controller = new AuthController({
      app: { secretStorage: { getSecret: () => connected ? JSON.stringify(demo) : null, setSecret: vi.fn() } },
      addSettingTab: (value: unknown) => { tab = value as Tab; },
    } as unknown as Plugin, vi.fn(), new ImageSetting({ loadData: async () => null, saveData: async () => {} }, vi.fn()));
    controller.setup();
    return { controller, tab };
  }
  it.each([
    ['connected', true, true], ['connected phone or tablet', true, false],
    ['desktop', false, true], ['mobile', false, false],
  ])('finds the same titles and descriptions as the page: %s', (_state, connected, desktop) => {
    const { controller, tab } = build(connected, desktop);
    ui.version = '1.11.4';
    // On this version update() throws, as a missing method would.
    tab.open();
    const page = [...tab.containerEl.querySelectorAll('.setting-item')].map(el => [
      el.querySelector('.setting-item-name')!.textContent, el.querySelector('.setting-item-description')!.textContent]);
    expect(page.length).toBe(desktop ? (connected ? 4 : 6) : 3);
    const [group, ...more] = tab.getSettingDefinitions();
    expect(more).toEqual([]);
    expect(group.items.map(item => [item.name, plain(item.desc)])).toEqual(page);
    expect(group.items.every(item => item.searchable && item.name && item.desc)).toBe(true);
    controller.dispose();
    tab.containerEl.remove();
  });
});
