import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('manifest.json'));
const pkg = JSON.parse(await read('package.json'));
if (manifest.id !== pkg.name || manifest.version !== pkg.version || manifest.isDesktopOnly !== false) {
  throw new Error('Check plugin ID, version and mobile support before packaging.');
}
const css = await Promise.all(['editor', 'preview', 'bases', 'auth'].map(part => read('src/' + part + '.css')));
// Keep the host's Obsidian/CodeMirror singletons. Only the desktop sign-in gesture loads HTTP and Electron.
const bundle = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'cjs',
  target: ['es2020', 'safari15'],
  platform: 'browser',
  // Defer desktop-only modules through the host's CommonJS loader.
  supported: { 'dynamic-import': false },
  external: ['obsidian', '@codemirror/*', 'http', 'electron'],
  write: false,
  minify: true,
  legalComments: 'inline',
  charset: 'utf8'
});
await Promise.all([
  writeFile('main.js', bundle.outputFiles[0].contents),
  writeFile('styles.css', css.join('\n'))
]);
