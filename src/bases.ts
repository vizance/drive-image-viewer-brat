import type { Plugin } from 'obsidian';
import { parseDriveLink, type PreviewManager } from './preview';

type Covers = Pick<PreviewManager, 'mountCover'>;
type Mount = { host: HTMLElement; url: string; release: () => void };
const coverClass = 'div.bases-cards-cover';
const overlay = '.div-bases-preview';

// Obsidian's native Cards renderer supplies a single inline background URL.
// Never read computed image URLs, arbitrary descendants or property text.
function source(cover: HTMLElement): { url: string; image?: HTMLElement } | null {
  const bg = cover.style.backgroundImage;
  if (bg && bg !== 'none') {
    if (bg.length > 4120) return null;
    const url = /^url\(\s*(["']?)(https:\/\/[^"'\\()\s]+)\1\s*\)$/.exec(bg)?.[2];
    return url && parseDriveLink(url) ? { url } : null;
  }
  const image = cover.querySelector<HTMLElement>(':scope > img[src]');
  const url = image?.getAttribute('src');
  return image && url && parseDriveLink(url) ? { url, image } : null;
}

function nativeCover(root: HTMLElement, cover: HTMLElement) {
  if (!root.contains(cover) || !cover.matches(coverClass) || cover.closest('.markdown-rendered, .markdown-source-view')) return false;
  const item = cover.parentElement;
  if (!item?.matches('.bases-cards-item')) return false;
  const parent = item.parentElement;
  const cards = parent?.matches('.bases-cards-group') ? parent.parentElement : parent;
  const view = cards?.parentElement;
  if (!cards?.matches('.bases-cards-container') || !view?.matches('.bases-view')) return false;
  // Reject imitation cards rendered in a property, an embed or other note HTML.
  return view === root || view.parentElement === root ||
    (view.parentElement?.matches('.view-content') && view.parentElement.parentElement === root);
}

function watchLeaf(root: HTMLElement, win: Window & typeof globalThis, previews: Covers) {
  const mounted = new Map<HTMLElement, Mount>();
  function detach(el: HTMLElement) {
    const old = mounted.get(el);
    if (!old) return;
    mounted.delete(el);
    old.release();
    old.host.remove();
  }

  function update(el: HTMLElement) {
    const src = nativeCover(root, el) ? source(el) : null;
    const existing = mounted.get(el);
    if (existing && (existing.host.parentElement !== el || existing.url !== src?.url)) detach(el);
    if (!src) return;
    const fit = src.image ? win.getComputedStyle(src.image).objectFit : win.getComputedStyle(el).backgroundSize;
    let host = mounted.get(el)?.host;
    if (!host) {
      host = el.ownerDocument.createElement('div');
      host.className = 'div-bases-preview';
      el.appendChild(host);
      mounted.set(el, { host, url: src.url, release: previews.mountCover(host, src.url) });
    }
    host.classList.toggle('div-bases-contain', fit === 'contain');
  }

  function collect(el: HTMLElement, dirty: Set<HTMLElement>) {
    if (el.matches(coverClass) || mounted.has(el)) dirty.add(el);
    el.querySelectorAll<HTMLElement>(coverClass).forEach(cover => dirty.add(cover));
  }

  // Observe native Bases leaves only. Limit reconciliation to the changed
  // subtrees, including rows recycled by the virtual scroller.
  const observer = new win.MutationObserver(records => {
    const dirty = new Set<HTMLElement>();
    for (const record of records) {
      const el = record.target as HTMLElement;
      if (el.closest(overlay)) continue;
      if (mounted.has(el) || el.matches(coverClass)) dirty.add(el);
      if (record.type === 'attributes') {
        if (el.matches('img') && el.parentElement?.matches(coverClass)) dirty.add(el.parentElement);
        if (record.attributeName === 'class' ||
            el.matches('.bases-view, .bases-cards-container')) collect(el, dirty);
      } else {
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (node.nodeType === 1) collect(node as HTMLElement, dirty);
        }
      }
    }
    for (const cover of dirty) update(cover);
  });
  observer.observe(root, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'src', 'class']
  });
  root.querySelectorAll<HTMLElement>(coverClass).forEach(update);
  return {
    win,
    fit: () => { for (const cover of mounted.keys()) update(cover); },
    close: () => {
      observer.disconnect();
      for (const cover of mounted.keys()) detach(cover);
    }
  };
}

/** Track the actual workspace leaves, including detached windows, never document.body. */
export function registerBases(plugin: Plugin, previews: Covers): () => void {
  const workspace = plugin.app.workspace;
  const leaves = new Map<HTMLElement, ReturnType<typeof watchLeaf>>();
  // A layout change can be queued before a popout is removed from the workspace.
  const closed = new WeakSet<Window>();
  let disposed = false;
  let queued = false;

  function sync() {
    queued = false;
    if (disposed) return;
    const roots = new Set(workspace.getLeavesOfType('bases').map(leaf => leaf.view.containerEl));
    for (const [root, leaf] of leaves) {
      if (roots.has(root) && root.ownerDocument.defaultView === leaf.win) continue;
      leaf.close();
      leaves.delete(root);
    }
    for (const root of roots) {
      const win = root.ownerDocument.defaultView;
      if (win && !closed.has(win) && !leaves.has(root)) leaves.set(root, watchLeaf(root, win, previews));
    }
  }
  const schedule = () => {
    if (disposed || queued) return;
    queued = true;
    queueMicrotask(sync);
  };

  workspace.onLayoutReady(() => {
    if (disposed) return;
    plugin.registerEvent(workspace.on('layout-change', schedule));
    plugin.registerEvent(workspace.on('active-leaf-change', schedule));
    plugin.registerEvent(workspace.on('file-open', schedule));
    plugin.registerEvent(workspace.on('window-open', schedule));
    plugin.registerEvent(workspace.on('window-close', (_container, win) => {
      if (win) closed.add(win);
      for (const [root, leaf] of leaves) {
        if (leaf.win !== win) continue;
        leaf.close();
        leaves.delete(root);
      }
    }));
    plugin.registerEvent(workspace.on('css-change', () => {
      for (const leaf of leaves.values()) leaf.fit();
    }));
    sync();
  });

  return () => {
    disposed = true;
    for (const leaf of leaves.values()) leaf.close();
    leaves.clear();
  };
}
