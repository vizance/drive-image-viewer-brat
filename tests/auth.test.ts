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
    const find = (label: string) => [...root.querySelectorAll('button')].find(el => el.textContent === label);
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
    [false, true, 'Not connected on this device.'], [false, false, 'Not connected on this device.'],
  ])('shows the connection first (connected %s, desktop %s)', (connected, desktop, text) => {
    expect(open(connected, desktop).rows()[0]).toMatchObject({ title: 'Google Drive', text, buttons: [] });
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
  it('lists connected desktop actions as rows', () => {
    const page = open(true);
    expect(titles(page)).toEqual(['Google Drive', 'Pair an iPhone or iPad', 'Disconnect this device', 'Image size in notes', 'Try the demo']);
    const [, pair, local] = page.rows();
    expect(pair.buttons).toEqual(['Start pairing']);
    expect(pair.text).not.toBe('');
    expect(local.buttons).toEqual(['Disconnect']);
    expect(local.text).toBe('Removes access on this device only. To revoke access on all devices, open your Google Account.');
    expect(local.el.querySelector('a')!.href).toBe('https://myaccount.google.com/connections');
    expect(page.find('Disconnect')!.classList.contains('mod-warning')).toBe(true);
  });
  it('does not offer pairing from a connected phone or tablet', () => {
    expect(titles(open(true, false))).toEqual(['Google Drive', 'Disconnect this device', 'Image size in notes', 'Try the demo']);
  });
  it('labels both mobile pairing fields and says where each value comes from', () => {
    const page = open(false, false);
    expect(titles(page)).toEqual(['Google Drive', 'Pair with your Mac', 'Encrypted data', 'Pairing code', 'Image size in notes', 'Try the demo']);
    const [, heading, data, code] = page.rows();
    expect(heading.el.classList.contains('setting-item-heading')).toBe(true);
    expect(heading.text).toContain('view and download all files in your Google Drive');
    expect(data.text).toContain('On your Mac');
    expect(data.text).toContain('Start pairing');
    expect(code.text).toContain('shown on your Mac');
    expect(code.buttons).toEqual(['Show code', 'Finish pairing']);
    for (const [label, limit] of [['Encrypted data', '12000'], ['Pairing code', '128']]) {
      const field = page.field(label);
      expect(field.closest('.div-auth-field')).not.toBeNull();
      expect(field.type).toBe('password');
      expect(Object.fromEntries(['autocomplete', 'autocorrect', 'autocapitalize', 'spellcheck', 'maxlength']
        .map(name => [name, field.getAttribute(name)]))).toEqual({
        autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: limit });
    }
  });
  it('shows and hides the code, and asks for both values', () => {
    const page = open(false, false);
    page.click('Show code');
    expect(page.field('Pairing code').type).toBe('text');
    expect(page.find('Hide code')!.getAttribute('aria-pressed')).toBe('true');
    page.click('Hide code');
    expect(page.field('Pairing code').type).toBe('password');
    page.click('Finish pairing');
    expect(page.status().textContent).toBe('Enter both the encrypted data and the pairing code.');
    expect(page.status().classList.contains('div-auth-error')).toBe(true);
  });
  it('clears both values on submit, then connects the device', async () => {
    const page = open(false, false);
    const transfer = await seal(demo);
    const [data, code] = [page.field('Encrypted data'), page.field('Pairing code')];
    data.value = transfer.packet;
    code.value = transfer.code;
    page.click('Finish pairing');
    expect([data.value, code.value]).toEqual(['', '']);
    expect(page.status().textContent).toBe('Checking access with Google…');
    await vi.waitFor(() => expect(page.rows()[0].text).toBe('Connected on this device.'));
    expect(page.saved.get('drive-image-viewer-google-grant')).toBe(JSON.stringify(demo));
  });
  it('clears typed values when the page closes', () => {
    const page = open(false, false);
    const field = page.field('Encrypted data');
    field.value = 'typed';
    page.tab.close();
    expect(field.value).toBe('');
    expect(page.root.childElementCount).toBe(0);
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
  it('shows pairing details under the pairing row until they are hidden', async () => {
    const page = open(true);
    page.click('Start pairing');
    await vi.waitFor(() => expect(page.find('Copy encrypted data')).toBeDefined());
    await settle();
    expect(titles(page)).toEqual(['Google Drive', 'Pair an iPhone or iPad', 'Scan with your iPhone or iPad',
      'Pair without scanning', 'Encrypted data', 'Pairing code',
      'Disconnect this device', 'Image size in notes', 'Try the demo']);
    expect(page.rows()[1].buttons).toEqual(['Hide pairing details']);
    page.click('Copy encrypted data');
    await settle();
    const packet = copied.mock.calls[0][0];
    const code = page.root.querySelector('.div-auth-key')!.textContent!;
    expect(await unseal(packet, code)).toEqual(demo);
    expect(page.root.textContent).toContain('Copied. Paste it into Encrypted data on your iPhone or iPad.');
    expect(page.root.querySelector('textarea')!.value).toBe(packet);
    page.click('Hide pairing details');
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(page.rows()[1].buttons).toEqual(['Start pairing']);
  });
  it('removes expired pairing details and says how to start again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const page = open(true);
    page.click('Start pairing');
    await vi.waitFor(() => expect(page.root.querySelector('.div-auth-key')).not.toBeNull());
    await vi.advanceTimersByTimeAsync(PAIR_TTL);
    expect(page.root.querySelector('.div-auth-key, textarea')).toBeNull();
    expect(page.status().textContent).toBe('Pairing details expired. Select Start pairing to try again.');
  });
  it('disconnects this device', () => {
    const page = open(true);
    page.click('Disconnect');
    expect(page.saved.get('drive-image-viewer-google-grant')).toBe('');
    expect(page.rows()[0].text).toBe('Not connected on this device.');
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
    expect(read('src/auth.css').match(/^.*color:.*$/gm)).toEqual([
      '.div-auth .div-auth-status.div-auth-error { color: var(--text-error); }']);
    for (const file of ['src/auth.ts', 'src/pair-qr.ts']) expect(read(file)).not.toMatch(/innerHTML|\.style\b/);
  });
  it('names iPhone or iPad wherever the interface names the paired device', () => {
    for (const file of ['src/auth.ts', 'src/auth-core.ts', 'src/auth-state.ts', 'src/pair-qr.ts']) {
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
      page.click('Start pairing');
      await vi.waitFor(() => expect(page.find('Hide pairing details')).toBeDefined());
      page.click('Hide pairing details');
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
    expect(page.length).toBeGreaterThan(3);
    const [group, ...more] = tab.getSettingDefinitions();
    expect(more).toEqual([]);
    expect(group.items.map(item => [item.name, plain(item.desc)])).toEqual(page);
    expect(group.items.every(item => item.searchable && item.name && item.desc)).toBe(true);
    controller.dispose();
    tab.containerEl.remove();
  });
});
