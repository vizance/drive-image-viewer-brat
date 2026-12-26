import { expect, it, vi } from 'vitest';
import { signIn } from '../src/auth-loopback';

vi.mock('obsidian', () => ({ Platform: { isDesktop: true } }));
vi.stubGlobal('window', globalThis);

it('accepts a valid callback after bad state on a loopback listener, with no browser or external traffic', async () => {
  const stop = new AbortController();
  let run!: (link: string) => void;
  const opened = new Promise<string>(resolve => { run = resolve; });
  const pending = signIn({ clientId: 'desktop-demo.apps.googleusercontent.com', clientSecret: 'sample' }, stop.signal, run);
  try {
    const oauth = new URL(await Promise.race([opened, pending.then(() => '')]));
    const redirect = oauth.searchParams.get('redirect_uri')!;
    expect(redirect).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    const wrong = await fetch(redirect + '?state=wrong&code=demo', { redirect: 'error' });
    expect(wrong.status).toBe(400);
    expect(await wrong.text()).toBe('This request does not match the current sign-in. Return to Obsidian.');
    const right = await fetch(redirect + '?state=' + oauth.searchParams.get('state') + '&code=local-demo', { redirect: 'error' });
    expect(right.status).toBe(200);
    expect(await right.text()).toBe('Google has responded. Close this tab and return to Obsidian to check your connection.');
    expect(right.headers.get('cache-control')).toBe('no-store');
    expect((await pending).code).toBe('local-demo');
  } finally {
    stop.abort();
    await pending.catch(() => undefined);
  }
});
