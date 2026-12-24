import { AuthError, InvalidGrant, exchange, readStored, seal, unseal, type Exchange, type Session } from './auth-core';

const SECRET_ID = 'drive-image-viewer-google-grant';
const removed = 'Google Drive is disconnected. Open the plugin settings to sign in or pair this device.';
type SecretStore = {
  getSecret(id: string): string | null;
  setSecret(id: string, value: string): void;
};

/** One local session. Generation checks prevent a late network response reviving a disconnected account. */
export class LocalSession {
  private cached?: Session;
  private active?: Promise<string>;
  private epoch = 0;
  private disposed = false;
  private grant: Session['grant'] | null;
  constructor(private store: SecretStore, private post: Exchange, private changed: () => void) {
    this.grant = readStored(this.store.getSecret(SECRET_ID));
  }

  connected = () => !this.disposed && !!this.grant;

  token = async (rejected?: string): Promise<string> => {
    if (this.disposed || !this.grant) throw new AuthError(removed);
    if (this.active) return this.active;
    if (this.cached && this.cached.expires > Date.now() + 60000 && this.cached.access !== rejected) {
      return this.cached.access;
    }
    this.cached = undefined;
    const epoch = this.epoch;
    const pending = exchange(this.post, this.grant).then(result => {
      if (epoch !== this.epoch) throw new AuthError(removed);
      if (result.grant.refresh !== this.grant?.refresh) this.save(result.grant);
      this.cached = result;
      return result.access;
    }).catch((e: unknown) => {
      if (epoch === this.epoch && e instanceof InvalidGrant) this.disconnect();
      throw e;
    }).finally(() => {
      if (epoch === this.epoch) this.active = undefined;
    });
    this.active = pending;
    return pending;
  };

  async link(packet: string, code: string, signal: AbortSignal) {
    const epoch = this.epoch;
    const grant = await unseal(packet, code);
    if (signal.aborted || epoch !== this.epoch || this.disposed) return;
    const verified = await exchange(this.post, grant);
    if (!signal.aborted && epoch === this.epoch) this.accept(verified);
  }

  async pairing() {
    if (!this.grant || this.disposed) throw new AuthError(removed);
    return seal(this.grant);
  }
  accept(session: Session) {
    if (this.disposed) return;
    this.save(session.grant);
    this.epoch++;
    this.active = undefined;
    this.cached = session;
    this.changed();
  }
  disconnect() {
    if (this.disposed) return;
    this.save(null);
    this.reset();
    this.changed();
  }
  dispose() {
    this.disposed = true;
    this.reset();
  }
  private reset() {
    this.epoch++;
    this.cached = undefined;
    this.active = undefined;
    this.grant = null;
  }
  private save(grant: Session['grant'] | null) {
    try {
      // 1.11.4 exposes setSecret/getSecret without a delete method. Overwrite our own slot only.
      this.store.setSecret(SECRET_ID, grant ? JSON.stringify(grant) : '');
    } catch {
      throw new AuthError('Could not save the connection. Check your Obsidian version and available storage.');
    }
    this.grant = grant;
  }
}
