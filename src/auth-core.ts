/** No endpoint from a credentials file or a note is ever used for network traffic. */
export const READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const PAIR_TTL = 10 * 60 * 1000;
export interface Client { clientId: string; clientSecret: string }
export interface Grant extends Client { refresh: string }
export interface Session { access: string; expires: number; grant: Grant }
export type Exchange = (body: URLSearchParams) => Promise<{ status: number; data: unknown }>;

export class AuthError extends Error {}
export class InvalidGrant extends AuthError {}
/** Fixed text for the interface. Other errors can hold request details. */
export function explain(error: unknown, method?: 'manual'): string {
  if (method === 'manual' && error instanceof AuthError && error.message === expired) {
    return expiryReason + ' On your Mac, select Show new code. Copy the new encrypted data and enter the new code.';
  }
  return error instanceof AuthError ? error.message : 'Could not connect. Check your internet connection and try again.';
}
const badConfig = 'Choose the JSON file for a Desktop app client from Google Cloud.';
const authFailed = 'Sign-in failed. Check your internet connection and Google settings, then try again.';
const badPair = 'The encrypted data or pairing code is incorrect. Copy the data again and check the code.';
const expiryReason = 'The pairing details expired or the device clocks differ.';
const expired = expiryReason + ' Show a new QR code on your Mac.';
const missingCrypto = 'Encryption is unavailable. Update Obsidian and your operating system.';

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function field(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 4096 && /^[!-~]+$/.test(v);
}
function client(id: unknown, secret: unknown): Client {
  if (!field(id) || !/^[a-zA-Z0-9_-]{5,240}\.apps\.googleusercontent\.com$/.test(id)
    || !field(secret) || secret.length > 512) throw new AuthError(badConfig);
  return { clientId: id, clientSecret: secret };
}
export function desktopClient(raw: string): Client {
  try {
    const value: unknown = raw.length <= 32768 ? JSON.parse(raw) : null;
    if (record(value) && record(value.installed)) {
      return client(value.installed.client_id, value.installed.client_secret);
    }
  } catch { /* Show a fixed message, never a JSON parser excerpt. */ }
  throw new AuthError(badConfig);
}
export function parseGrant(value: unknown): Grant {
  if (!record(value) || !field(value.refresh)) throw new AuthError(badPair);
  return { ...client(value.clientId, value.clientSecret), refresh: value.refresh };
}
export function readStored(raw: string | null): Grant | null {
  try { if (raw && raw.length <= 8192) return parseGrant(JSON.parse(raw)); }
  catch { /* Invalid or removed local credential. */ }
  return null;
}
function random(size: number): Uint8Array<ArrayBuffer> {
  if (!crypto.subtle) throw new AuthError(missingCrypto);
  return crypto.getRandomValues(new Uint8Array(size));
}
function encode(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new AuthError(badPair);
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
  if (encode(bytes) !== value) throw new AuthError(badPair);
  return bytes;
}

export async function newProof() {
  const verifier = encode(random(48));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: encode(new Uint8Array(digest)), state: encode(random(32)) };
}
export function consentUrl(c: Client, redirect: string, proof: Awaited<ReturnType<typeof newProof>>): string {
  const params = new URLSearchParams({
    client_id: c.clientId, redirect_uri: redirect, response_type: 'code', scope: READ_SCOPE,
    access_type: 'offline', prompt: 'consent select_account', state: proof.state,
    code_challenge_method: 'S256', code_challenge: proof.challenge,
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
}
export function callback(raw: string, redirect: string, expected: string): string | null {
  if (raw.length > 8192 || !raw.startsWith('/?')) return null;
  const url = new URL(raw, redirect);
  const params = url.searchParams;
  if (url.origin !== new URL(redirect).origin || url.pathname !== '/' || url.hash ||
    params.getAll('state').length !== 1 || !expected || params.get('state') !== expected) return null;
  if (params.has('error')) throw new AuthError('Google did not grant access. Choose the JSON file again to retry.');
  const code = params.get('code');
  return params.getAll('code').length === 1 && field(code) ? code : null;
}

type CodeFlow = { code: string; redirect: string; verifier: string };
export async function exchange(
  send: Exchange, credentials: Client | Grant, flow?: CodeFlow,
): Promise<Session> {
  const params = new URLSearchParams({
    client_id: credentials.clientId, client_secret: credentials.clientSecret,
  });
  if (flow) {
    params.set('grant_type', 'authorization_code');
    params.set('code', flow.code);
    params.set('redirect_uri', flow.redirect);
    params.set('code_verifier', flow.verifier);
  } else if ('refresh' in credentials) {
    params.set('grant_type', 'refresh_token');
    params.set('refresh_token', credentials.refresh);
  } else throw new AuthError(authFailed);
  const { status, data } = await send(params).catch(() => { throw new AuthError(authFailed); });
  if (record(data) && data.error === 'invalid_grant') {
    throw new InvalidGrant('Google access has expired or been revoked. Sign in again on your Mac, then pair your iPhone or iPad.');
  }
  if (status !== 200 || !record(data) || !field(data.access_token) ||
    typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer' ||
    typeof data.expires_in !== 'number' || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
    throw new AuthError(authFailed);
  }
  if (typeof data.scope !== 'string' || data.scope.trim() !== READ_SCOPE) {
    throw new InvalidGrant('This plugin requires read-only access to Google Drive. Sign in with a dedicated Desktop app client.');
  }
  const refresh = data.refresh_token ?? ('refresh' in credentials ? credentials.refresh : undefined);
  if (!field(refresh)) throw new AuthError('Google did not grant ongoing access. Sign in again and allow read-only access.');
  return {
    grant: { clientId: credentials.clientId, clientSecret: credentials.clientSecret, refresh },
    access: data.access_token, expires: Date.now() + 1000 * Math.min(3600, data.expires_in),
  };
}

// The code is a random AES key, never a short PIN. The envelope does not contain it.
export async function seal(grant: Grant, now = Date.now()) {
  const raw = random(16);
  const iv = random(12);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const payload = new TextEncoder().encode(JSON.stringify({ v: 1, issued: now, grant: parseGrant(grant) }));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
  const code = Array.from(raw, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { packet: 'DIV1.' + encode(iv) + '.' + encode(new Uint8Array(encrypted)),
    code: code.match(/.{4}/g)!.join('-'), expires: now + PAIR_TTL };
}
export async function unseal(packet: string, code: string, now = Date.now()): Promise<Grant> {
  if (!crypto.subtle) throw new AuthError(missingCrypto);
  try {
    if (packet.length > 12000 || code.length > 128) throw new AuthError(badPair);
    const fields = packet.trim().split('.');
    const hex = code.replace(/[\s-]/g, '');
    if (!/^[a-fA-F0-9]{32}$/.test(hex) || fields.length !== 3 || fields[0] !== 'DIV1') throw new AuthError(badPair);
    const iv = decode(fields[1]);
    if (iv.length !== 12) throw new AuthError(badPair);
    const raw = Uint8Array.from(hex.match(/../g)!, x => parseInt(x, 16));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, decode(fields[2]));
    const data: unknown = JSON.parse(new TextDecoder().decode(clear));
    if (!record(data) || data.v !== 1 || typeof data.issued !== 'number' || !Number.isSafeInteger(data.issued)) {
      throw new AuthError(badPair);
    }
    if (data.issued > now + 30000 || now - data.issued >= PAIR_TTL) throw new AuthError(expired);
    return parseGrant(data.grant);
  } catch (e) {
    if (e instanceof AuthError && e.message === expired) throw e;
    throw new AuthError(badPair);
  }
}
