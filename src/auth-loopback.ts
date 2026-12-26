import { Platform } from 'obsidian';
import { AuthError, callback, consentUrl, newProof, type Client } from './auth-core';

const later = 'Could not start sign-in. Close other sign-in windows and try again.';
const stopped = 'Sign-in canceled.';

/** Invoked from the desktop file chooser only. No Node imports on startup or mobile. */
export async function signIn(client: Client, signal: AbortSignal, open: (url: string) => void | Promise<void>) {
  if (!Platform.isDesktop) throw new AuthError(later);
  const proof = await newProof();
  if (signal.aborted) throw new AuthError(stopped);
  const http = await import('http');
  if (signal.aborted) throw new AuthError(stopped);
  return new Promise<{ code: string; redirect: string; verifier: string }>((resolve, reject) => {
    let redirect = '';
    let done = false;
    let host = '';
    const server = http.createServer((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
      res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
      res.setHeader('Connection', 'close');
      try {
        const code = !done && req.method === 'GET' && host && req.headers.host === host
          ? callback(req.url ?? '', redirect, proof.state) : null;
        if (!code) {
          res.statusCode = 400;
          res.end('This request does not match the current sign-in. Return to Obsidian.');
          return;
        }
        res.end('Google has responded. Close this tab and return to Obsidian to check your connection.');
        finish();
        resolve({ code, redirect, verifier: proof.verifier });
      } catch (e) {
        res.statusCode = 400;
        res.end('Sign-in failed. Return to Obsidian and try again.');
        finish(e instanceof AuthError ? e : new AuthError(later));
      }
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 8000;
    server.setTimeout(10000, socket => socket.destroy());
    const timer = window.setTimeout(() => finish(new AuthError('Sign-in timed out after 5 minutes. Please try again.')), 300000);
    const cancel = () => finish(new AuthError(stopped));
    function finish(error?: AuthError) {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      server.close();
      if (error) reject(error);
    }
    signal.addEventListener('abort', cancel, { once: true });
    server.on('error', () => finish(new AuthError(later)));
    server.listen(0, '127.0.0.1', () => {
      if (done) { server.close(); return; }
      const addr = server.address();
      if (!addr || typeof addr === 'string') { finish(new AuthError(later)); return; }
      host = '127.0.0.1:' + addr.port;
      redirect = 'http://' + host + '/';
      try {
        void Promise.resolve(open(consentUrl(client, redirect, proof))).catch(() => finish(new AuthError(later)));
      }
      catch { finish(new AuthError(later)); }
    });
  });
}
