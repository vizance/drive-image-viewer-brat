import { describe, expect, it, vi } from 'vitest';
import {
  callback, consentUrl, desktopClient, exchange, newProof, PAIR_TTL, READ_SCOPE,
  seal, unseal, type Exchange, type Grant,
} from '../src/auth-core';
import { LocalSession } from '../src/auth-state';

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
