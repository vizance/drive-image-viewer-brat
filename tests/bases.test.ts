// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { enhance } from './obsidian-dom';
import { registerBases } from '../src/bases';

vi.mock('obsidian', () => ({ requestUrl: vi.fn() }));

const sample = 'https://drive.google.com/file/d/Example_FileId01/view?usp=sharing';
const other = 'https://drive.google.com/open?id=Example_FileId02&resourcekey=0-test';
const demo = 'https://drive-preview.invalid/demo';
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

function add(parent: Element, cls: string) {
  const el = parent.ownerDocument.createElement('div');
  el.className = cls;
  parent.append(el);
  return el;
}

function cards(owner = document) {
  const root = add(owner.body, 'workspace-leaf-content');
  root.setAttribute('data-type', 'bases');
  const container = add(add(root, 'bases-view'), 'bases-cards-container');
  const card = (url?: string) => {
    const item = add(container, 'bases-cards-item');
    const cover = add(item, 'bases-cards-cover');
    if (url) cover.style.backgroundImage = 'url("' + url + '")';
    return cover;
  };
  return { root, container, card };
}

const cleanups: Array<() => void> = [];
function fixture(...roots: HTMLElement[]) {
  const events = new Map<string, (...args: unknown[]) => void>();
  const release = vi.fn();
  const mountCover = vi.fn((host: HTMLElement, _url: string) => {
    host.append(host.ownerDocument.createElement('img'));
    return release;
  });
  let ready = () => {};
  const workspace = {
    getLeavesOfType: (kind: string) => kind === 'bases'
      ? roots.map(containerEl => ({ view: { containerEl, getViewType: () => 'bases' } })) : [],
    onLayoutReady: (fn: () => void) => { ready = fn; },
    on: (event: string, fn: (...args: unknown[]) => void) => events.set(event, fn)
  };
  const plugin = { app: { workspace }, registerEvent: vi.fn() } as unknown as Plugin;
  const dispose = registerBases(plugin, { mountCover });
  cleanups.push(dispose);
  const emit = (event: string, ...args: unknown[]) => events.get(event)?.(...args);
  return { roots, emit, dispose, ready: () => ready(), mountCover, release };
}
afterEach(() => {
  for (const stop of cleanups.splice(0)) stop();
  document.body.replaceChildren();
});

describe('Native Bases covers', () => {
  it('only handles valid native card backgrounds, keeps the source and lets card clicks bubble', async () => {
    const { root, card } = cards();
    const valid = card(sample);
    const original = valid.style.backgroundImage;
    const open = vi.fn();
    valid.parentElement!.addEventListener('click', open);
    const plain = card('https://example.invalid/photo.png');
    const empty = card();
    empty.textContent = sample;
    const attack = card('https://drive.google.com.example.invalid/file/d/Example_FileId01/view');
    const outside = cards().card(sample);
    const rich = add(add(add(add(root,'markdown-rendered'),'bases-cards-container'),'bases-cards-item'),'bases-cards-cover');
    rich.style.backgroundImage = 'url("' + sample + '")';
    const f = fixture(root);
    expect(f.mountCover).not.toHaveBeenCalled();
    f.ready();
    await settle();
    const host = valid.querySelector('.div-bases-preview')!;
    expect(f.mountCover).toHaveBeenCalledExactlyOnceWith(host,sample);
    expect(host.querySelector('button,a')).toBeNull();
    host.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(open).toHaveBeenCalledOnce();
    for (const el of [plain, empty, attack, outside, rich]) expect(el.querySelector('.div-bases-preview')).toBeNull();
    expect(valid.style.backgroundImage).toBe(original);
    f.dispose();
    expect(valid.childElementCount).toBe(0);
    expect(valid.style.backgroundImage).toBe(original);
    expect(f.release).toHaveBeenCalledOnce();
  });

  it('observes native grouped cards, ignoring HTML pretending to be cards in a field', async () => {
    const root = add(document.body, 'workspace-leaf-content');
    const view = add(add(root, 'view-content'), 'bases-view');
    const container = add(view, 'bases-cards-container');
    const group = add(container, 'bases-cards-group');
    const item = add(group, 'bases-cards-item');
    const cover = add(item, 'bases-cards-cover');
    cover.style.backgroundImage = 'url("' + sample + '")';
    const slot = add(item, 'bases-cards-property');
    const imposter = add(add(add(add(slot,'bases-view'),'bases-cards-container'),'bases-cards-item'),'bases-cards-cover');
    imposter.style.backgroundImage = 'url("' + other + '")';
    const f = fixture(root);
    f.ready();
    await settle();
    expect(cover.querySelector('.div-bases-preview')).toBeTruthy();
    expect(imposter.querySelector('.div-bases-preview')).toBeNull();
    expect(f.mountCover).toHaveBeenCalledOnce();
    group.remove();
    await settle();
    expect(f.release).toHaveBeenCalledOnce();
    container.append(group);
    await settle();
    expect(f.mountCover).toHaveBeenCalledTimes(2);
  });

  it('ignores ordinary HTTPS images, malformed requests and multiple CSS backgrounds', async () => {
    const { root, card } = cards();
    card('http://drive.google.com/file/d/Example_FileId01/view');
    card('https://drive.google.com/drive/folders/Example_FileId01');
    card('https://drive.google.com/open?id=Example_FileId01&id=Example_FileId02');
    const cover = card();
    cover.style.backgroundImage = 'url("' + other + '"), url("' + demo + '")';
    const f = fixture(root);
    f.ready();
    await settle();
    expect(f.mountCover).not.toHaveBeenCalled();
  });

  it('reuses stable previews, switches URLs and cancels forgotten cards', async () => {
    const { root, card } = cards();
    const f = fixture(root);
    f.ready();
    const cover = card(sample);
    await settle();
    expect(f.mountCover).toHaveBeenCalledOnce();
    const first = cover.querySelector('.div-bases-preview')!;
    cover.style.backgroundSize = 'contain';
    f.emit('layout-change');
    await settle();
    expect(cover.querySelector('.div-bases-preview')).toBe(first);
    expect(first.classList.contains('div-bases-contain')).toBe(true);
    cover.style.backgroundSize = 'cover';
    await settle();
    expect(first.classList.contains('div-bases-contain')).toBe(false);
    expect(f.mountCover).toHaveBeenCalledOnce();
    cover.style.backgroundImage = 'url("' + other + '")';
    await settle();
    expect(f.mountCover).toHaveBeenLastCalledWith(cover.querySelector('.div-bases-preview'),other);
    expect(f.release).toHaveBeenCalledOnce();
    expect(first.isConnected).toBe(false);
    cover.style.backgroundImage = 'none';
    await settle();
    expect(f.release).toHaveBeenCalledTimes(2);
    expect(cover.childElementCount).toBe(0);
    cover.style.backgroundImage = 'url("' + demo + '")';
    await settle();
    expect(f.mountCover).toHaveBeenCalledTimes(3);
    cover.parentElement!.remove();
    await settle();
    expect(f.release).toHaveBeenCalledTimes(3);
  });

  it('tracks a direct native img and ignores its own rendering', async () => {
    const { root, card } = cards();
    const cover = card();
    const img = document.createElement('img');
    img.src = sample;
    img.style.objectFit = 'contain';
    cover.appendChild(img);
    const f = fixture(root);
    f.ready();
    await settle();
    expect(f.mountCover).toHaveBeenCalledOnce();
    expect(cover.querySelector('.div-bases-contain')).toBeTruthy();
    expect(img.src).toBe(sample);
    img.src = other;
    await settle();
    expect(f.mountCover).toHaveBeenCalledTimes(2);
    img.remove();
    await settle();
    expect(f.release).toHaveBeenCalledTimes(2);
    expect(cover.childElementCount).toBe(0);
  });

  it('recovers when virtualized cards replace their DOM or cease to be covers', async () => {
    const { root, card } = cards();
    const cover = card(sample);
    const f = fixture(root);
    f.ready();
    await settle();
    cover.replaceChildren();
    await settle();
    expect(f.mountCover).toHaveBeenCalledTimes(2);
    expect(cover.querySelectorAll('.div-bases-preview')).toHaveLength(1);
    cover.className = 'no-cover';
    await settle();
    expect(f.release).toHaveBeenCalledTimes(2);
    expect(cover.childElementCount).toBe(0);
    cover.className = 'bases-cards-cover';
    await settle();
    expect(f.mountCover).toHaveBeenCalledTimes(3);
    f.roots.length = 0;
    f.emit('layout-change');
    await settle();
    expect(f.release).toHaveBeenCalledTimes(3);
    expect(cover.childElementCount).toBe(0);
  });

  it('handles popouts with their own document and prevents later work after unload', async () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    enhance(frame.contentWindow as Window & typeof globalThis);
    const pop = cards(frame.contentDocument!);
    const cover = pop.card(demo);
    const f = fixture();
    f.ready();
    f.roots.push(pop.root);
    f.emit('window-open', {}, frame.contentWindow);
    await settle();
    expect(f.mountCover).toHaveBeenCalledOnce();
    expect(cover.querySelector('.div-bases-preview')?.ownerDocument).toBe(frame.contentDocument);
    // A pending layout update can briefly return the stale leaf after window-close.
    f.emit('layout-change');
    f.emit('window-close',{},frame.contentWindow);
    await settle();
    expect(f.release).toHaveBeenCalledOnce();
    expect(cover.childElementCount).toBe(0);
    f.dispose();
    f.emit('layout-change');
    await settle();
    expect(f.mountCover).toHaveBeenCalledOnce();
  });

  it('ignores a delayed layout callback after unload', async () => {
    const { root, card } = cards();
    card(sample);
    const f = fixture(root);
    f.dispose();
    f.ready();
    await settle();
    expect(f.mountCover).not.toHaveBeenCalled();
  });
});
