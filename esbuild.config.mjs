import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('manifest.json'));
const pkg = JSON.parse(await read('package.json'));
if (manifest.id !== pkg.name || manifest.version !== pkg.version || manifest.isDesktopOnly !== false) {
  throw new Error('Check plugin ID, version and mobile support before packaging.');
}
const css = await Promise.all(['editor', 'preview', 'bases', 'auth'].map(part => read('src/' + part + '.css')));
// The only third-party code in main.js. Its licence asks for this notice in every copy.
const credit = `/*!
Google Drive Image Viewer includes qrcode-generator ${pkg.dependencies['qrcode-generator']}
https://github.com/kazuhikoarase/qrcode-generator

MIT License
Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/`;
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
  banner: { js: credit },
  charset: 'utf8'
});
// qrcode-generator tests its Kanji mode with one character, written as an escape in its source.
// Restore the escape, so any other Han character in main.js means Chinese text in the interface.
const code = bundle.outputFiles[0].text.replace('"\u53cb"', '"\\u53cb"');
await Promise.all([
  writeFile('main.js', code),
  writeFile('styles.css', css.join('\n'))
]);
