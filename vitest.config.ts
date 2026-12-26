// Electron is only present inside the desktop app.
// Obsidian ships declarations on npm, and injects its runtime in the app.
// Host-bound tests supply explicit mocks in place of that runtime.
module.exports = {
  plugins: [{
    name: 'obsidian-test-host',
    enforce: 'pre',
    resolveId(id: string) { return id === 'obsidian' || id === 'electron' ? '\0obsidian-test-host' : null; },
    load(id: string) { return id === '\0obsidian-test-host' ? 'export {}' : null; }
  }],
  test: { include: ['tests/**/*.test.ts'] }
};
