export type ImageSize = 'small' | 'medium' | 'large';

/** Tallest image shown in a note, in CSS pixels. */
export const IMAGE_HEIGHT: Record<ImageSize, number> = { small: 196, medium: 400, large: 720 };

export function readImageSize(data: unknown): ImageSize {
  const value = data && typeof data === 'object' ? (data as { imageSize?: unknown }).imageSize : null;
  return value === 'medium' || value === 'large' ? value : 'small';
}

interface DataStore {
  loadData(): Promise<unknown>;
  saveData(data: { imageSize: ImageSize }): Promise<void>;
}

/** The only value in plugin data. Credentials stay in Obsidian's secret storage. */
export class ImageSetting {
  size: ImageSize = 'small';
  constructor(private store: DataStore, private apply: (size: ImageSize) => void) {}

  async load() {
    // A missing or damaged file means the default size, never a plugin that fails to start.
    this.use(readImageSize(await this.store.loadData().catch(() => null)));
  }
  async set(size: ImageSize) {
    this.use(size);
    await this.store.saveData({ imageSize: size });
  }
  private use(size: ImageSize) {
    if (size === this.size) return;
    this.size = size;
    this.apply(size);
  }
}
