import { Plugin } from 'obsidian';
import { registerBases } from './bases';
import { AuthController } from './auth';
import { PreviewManager } from './preview';
import { createPreviewField, processReading } from './editor';
import { PAIR_ACTION } from './pair-qr';
import { ImageSetting } from './settings-data';

export default class DriveImageViewer extends Plugin {
  private images?: ImageSetting;

  async onload(): Promise<void> {
    const images = this.images = new ImageSetting(this, size => previews.setSize(size));
    const auth = new AuthController(this, () => previews.refresh(), images);
    const previews = new PreviewManager(rejected => auth.token(rejected), () => auth.connected());
    const reading = new Set<() => void>();
    let stopBases: (() => void) | undefined;
    let unloaded = false;
    this.register(() => {
      unloaded = true;
      stopBases?.();
      for (const release of reading) release();
      previews.dispose();
      auth.dispose();
    });
    auth.setup();
    // Before the first await, so a scanned link that starts Obsidian finds its handler.
    this.registerObsidianProtocolHandler(PAIR_ACTION, params => auth.receive(params));
    this.addCommand({
      id: 'refresh-previews',
      name: 'Refresh image previews',
      callback: () => previews.refresh()
    });
    // Know the image size before the first preview, so notes do not change height while opening.
    await images.load();
    if (unloaded) return;
    stopBases = registerBases(this, previews);
    this.registerEditorExtension(createPreviewField(previews));
    this.registerMarkdownPostProcessor((root, ctx) => processReading(root, ctx, previews, reading));
  }

  /** Another device or app changed the file. */
  override async onExternalSettingsChange(): Promise<void> {
    await this.images?.load();
  }
}
