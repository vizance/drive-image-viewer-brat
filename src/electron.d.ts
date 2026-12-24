// Obsidian supplies Electron at runtime on desktop only.
declare module 'electron' {
  export const shell: {
    openExternal(url: string): Promise<void>;
  };
}
