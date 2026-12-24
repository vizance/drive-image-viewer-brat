import { Plugin } from 'obsidian';
import { registerBases } from './bases';
import { AuthController } from './auth';
import { PreviewManager } from './preview';
import { createPreviewField, processReading } from './editor';

export default class DriveImageViewer extends Plugin {
  onload(): void {
    const auth = new AuthController(this, () => previews.refresh());
    const previews = new PreviewManager(rejected => auth.token(rejected), () => auth.connected());
    const reading = new Set<() => void>();
    const stopBases = registerBases(this, previews);
    this.register(() => {
      stopBases();
      for (const release of reading) release();
      previews.dispose();
      auth.dispose();
    });
    auth.setup();
    this.registerEditorExtension(createPreviewField(previews));
    this.registerMarkdownPostProcessor((root, ctx) => processReading(root, ctx, previews, reading));
    this.addCommand({
      id: 'refresh-previews',
      name: 'Refresh image previews',
      callback: () => previews.refresh()
    });
  }
}
