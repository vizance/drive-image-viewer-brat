// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { EditorState, StateEffect } from '@codemirror/state';
import { EditorView, type WidgetType } from '@codemirror/view';
import { editorLivePreviewField, type MarkdownPostProcessorContext, type MarkdownRenderChild } from 'obsidian';
import './obsidian-dom';
import { createPreviewField, processReading, standaloneLink } from '../src/editor';
import { PreviewManager } from '../src/preview';

vi.mock('obsidian', async () => {
  const { StateField } = await import('@codemirror/state');
  return {
    editorLivePreviewField: StateField.define({
      create: () => true, update: (on, tr) => tr.effects.some(effect => effect.is(toggle)) ? !on : on
    }),
    MarkdownRenderChild: class {
      callbacks: (() => void)[] = [];
      register(fn: () => void) { this.callbacks.push(fn); }
      unload() { for (const fn of this.callbacks) fn(); }
    }
  };
});
const toggle = StateEffect.define<null>();
const first = 'https://drive.google.com/file/d/DemoDrive_id-1/view?usp=drivesdk';
const second = 'https://drive.google.com/open?id=SampleDrive_id-2&resourcekey=token_here';
const demo = 'https://drive-preview.invalid/demo';

interface Actions { ready(loaded: boolean): void; reveal(): void }
function manager() {
  const release = vi.fn();
  const mount = vi.fn((_el: HTMLElement, _url: string, _actions?: Actions) => release);
  return { mount, release, estimatedHeight: () => 212 };
}
function documentState(doc: string) {
  const previews = manager();
  const field = createPreviewField(previews);
  const state = EditorState.create({ doc, extensions: [editorLivePreviewField, field] });
  return { previews, field, state, count: (s: EditorState) => s.field(field)?.decorations.size ?? 0 };
}

describe('Drive image lines', () => {
  it('accepts a bare link, labeled Markdown link and autolink', () => {
    expect(standaloneLink(first)).toBe(first);
    expect(standaloneLink('  [活動收據](' + second + ')  ')).toBe(second);
    expect(standaloneLink('<' + demo + '>')).toBe(demo);
  });
  it('rejects every ASCII control character in link labels and nested brackets', () => {
    for (let i = 0; i < 32; i++) {
      expect(standaloneLink('[x' + String.fromCharCode(i) + '](' + first + ')')).toBeNull();
    }
    expect(standaloneLink('[[nested]](' + first + ')')).toBeNull();
  });
  it.each([
    '    ' + first, '\t' + first, '`' + first + '`', '說明 ' + first, first + ' 文字', '',
    '![](' + first + ')', '[](' + first + ')!','https://drive.google.com.evil.invalid/file/d/long_fake_example/view',
    'https://drive.google.com/drive/folders/FolderDemo12345', 'x'.repeat(4097),
  ])('skips prose, code and unsupported destinations %#', text => {
    expect(standaloneLink(text)).toBeNull();
  });
  it('excludes front matter, backticks and tilde fences until a matching close', () => {
    const source = ['---',first,'---','````ts',first,'~~~',first,'```',first,'````','~~~md',first,'~~~',demo].join('\n');
    const { state, count, previews } = documentState(source);
    expect(count(state)).toBe(1);
    expect(previews.mount).not.toHaveBeenCalled();
  });
  it.each([['%%', '%%'], ['<!--', '-->']])('never mounts links in %s comments', (open, close) => {
    const source = [open, first, close, 'before ' + open, '[' + first + '](' + first + ')',
      '<' + first + '>', close + ' after', second].join('\n');
    const { state, previews } = documentState(source);
    const view = new EditorView({ state, parent: document.body });
    try {
      expect(previews.mount.mock.calls.map(([, url]) => url)).toEqual([second]);
      expect(view.state.doc.toString()).toBe(source);
    } finally { view.destroy(); }
  });
  it.each([['%%', '%%'], ['<!--', '-->']])('rechecks links when editing %s boundaries', (open, close) => {
    const { state, count } = documentState(['prefix ', first, ' suffix', second].join('\n'));
    const edit = (s: EditorState, n: number, insert: string) => {
      const { from, to } = s.doc.line(n);
      return s.update({changes: { from, to, insert }}).state;
    };
    expect(count(state)).toBe(2);
    const hidden = edit(state, 1, 'prefix ' + open);
    expect(count(hidden)).toBe(0);
    const partial = edit(hidden, 3, close + ' suffix');
    expect(count(partial)).toBe(1);
    expect(count(edit(partial, 2, demo))).toBe(1);
    const unclosed = edit(partial, 3, ' suffix');
    expect(count(unclosed)).toBe(0);
    const visible = edit(unclosed, 1, 'prefix ');
    expect(count(visible)).toBe(2);
    expect(visible.doc.toString()).toBe(state.doc.toString());
  });
  it.each(['%%', '<!--'])('ignores literal %s markers in code, escapes and front matter', marker => {
    const { state, count } = documentState(['---', 'caption: ' + marker, '---',
      '~~~', marker, '~~~', '```js', marker, '```',
      'literal `' + marker + '`', 'literal ``x`' + marker + '``', '\\' + marker, first].join('\n'));
    expect(count(state)).toBe(1);
    const escaped = state.doc.line(state.doc.lines - 1);
    const changed = state.update({changes: { from: escaped.from, to: escaped.from + 1 }}).state;
    expect(count(changed)).toBe(0);
  });
  it('ends the affected range once the old and new comment states agree', () => {
    const { state, count, field } = documentState(['begin', first, '-->', second].join('\n'));
    const suffix = state.field(field)!.decorations.iter(state.doc.line(4).from).value;
    const changed = state.update({changes:{from:0, insert:'<!--'}}).state;
    expect(count(changed)).toBe(1);
    expect(changed.field(field)!.decorations.iter().value).toBe(suffix);
  });
  it('resumes parsing after a close on the same line and ignores unmatched backticks', () => {
    const source = ['%% inline %% <!-- inline -->', first, 'x ` %%', second,
      '%% then <!--', second, '--> done', first].join('\n');
    const { state, previews } = documentState(source);
    const view = new EditorView({ state, parent: document.body });
    try {
      expect(previews.mount.mock.calls.map(([, url]) => url)).toEqual([first, first]);
    } finally { view.destroy(); }
  });
  it('updates edited lines and moves other previews without altering the source', () => {
    const source = [first,'abc',first,'~~~',first,'~~~',demo].join('\n');
    const { state, count } = documentState(source);
    const replacement = state.doc.line(2);
    const changed = state.update({changes:{from:replacement.from,to:replacement.to,insert:second}}).state;
    expect(count(changed)).toBe(4);
    expect(changed.doc.toString()).toBe(source.replace('abc',second));
    const firstEdited = changed.update({changes:{from:0,insert:'text '}}).state;
    expect(count(firstEdited)).toBe(3);
    const fenced = firstEdited.doc.line(5);
    const changeCode = firstEdited.update({changes:{from:fenced.from,to:fenced.to,insert:second}}).state;
    expect(count(changeCode)).toBe(3);
    const openFence = changeCode.doc.line(4);
    const broken = changeCode.update({changes:{from:openFence.from,to:openFence.to,insert:'text'}}).state;
    expect(count(broken)).toBe(3);
  });
  it('switches out of Live Preview and tolerates a missing host field', () => {
    const { state, count, field } = documentState(first);
    const off = state.update({ effects: toggle.of(null) }).state;
    expect(count(off)).toBe(0);
    expect(count(off.update({ effects: toggle.of(null) }).state)).toBe(1);
    const unconfigured = EditorState.create({ doc: first, extensions:[field] });
    expect(count(unconfigured)).toBe(0);
  });
  it('creates a preview when pasted and releases it on toggle, edits and destroy', () => {
    const { state, previews } = documentState('');
    const view = new EditorView({ state, parent: document.body });
    try {
      view.dispatch({ changes: { from: 0, insert: first }, userEvent:'input.paste' });
      expect(view.state.doc.toString()).toBe(first);
      expect(previews.mount).toHaveBeenCalledTimes(1);
      view.dispatch({ effects: toggle.of(null) });
      expect(previews.release).toHaveBeenCalledTimes(1);
      view.dispatch({ effects: toggle.of(null) });
      view.dispatch({ changes: { from: 0, to: first.length, insert: demo } });
      expect(previews.release).toHaveBeenCalledTimes(2);
      expect(previews.mount).toHaveBeenCalledTimes(3);
    } finally { view.destroy(); }
    expect(previews.release).toHaveBeenCalledTimes(3);
  });
  it('allows an equivalent replacement widget to destroy a reused DOM node once', () => {
    const { state, previews, field } = documentState(first);
    const view = new EditorView({ state, parent: document.body });
    try {
      const previous = state.field(field)!.decorations.iter().value!.spec.widget as WidgetType;
      const replacement = state.update({changes:{from:0,insert:'\n'}}).state;
      const next = replacement.field(field)!.decorations.iter().value!.spec.widget as WidgetType;
      expect(next).not.toBe(previous);
      expect(next.eq(previous)).toBe(true);
      const dom = view.dom.querySelector<HTMLElement>('.div-editor-preview')!;
      next.destroy(dom);
      expect(previews.release).toHaveBeenCalledTimes(1);
    } finally { view.destroy(); }
    expect(previews.release).toHaveBeenCalledTimes(1);
  });
  it('lets a full document be indexed without mounting any offscreen image', () => {
    const { state, count, previews } = documentState(Array.from({length:4510},()=>demo).join('\n'));
    expect(count(state)).toBe(4510);
    expect(previews.mount).not.toHaveBeenCalled();
    const after = state.update({changes:{from:0,insert:'abc'}}).state;
    expect(count(after)).toBe(4509);
    expect(previews.mount).not.toHaveBeenCalled();
  });
});

describe('Reading view links', () => {
  function read(markup:string) {
    const el = document.createElement('div');
    el.innerHTML = markup;
    const children: MarkdownRenderChild[] = [];
    const ctx = { addChild: (child: MarkdownRenderChild) => children.push(child) } as MarkdownPostProcessorContext;
    const previews = manager();
    const readers = new Set<() => void>();
    const rerender = () => processReading(el,ctx,previews,readers);
    rerender();
    return { previews, el, children, readers, rerender };
  }
  it('displays adjacent link previews once and releases them when closed', () => {
    const { previews, el, children, readers, rerender } = read(
      '<p><a href="'+first+'">活動</a><br>\n<a href="'+second+'">照片</a>\n'+demo+'</p>'
    );
    rerender();
    expect(previews.mount).toHaveBeenCalledTimes(3);
    expect([...el.querySelectorAll('a')].map(a=>a.href)).toEqual([first,second,demo]);
    expect(el.querySelectorAll('a + .div-reading-preview')).toHaveLength(3);
    children[0].unload();
    expect(readers.size).toBe(2);
    for (const release of readers) release();
    for (const child of children) child.unload();
    expect(previews.release).toHaveBeenCalledTimes(3);
    expect(el.querySelectorAll('.div-reading-preview')).toHaveLength(0);
  });
  it('supports Obsidian anchors, preferring any real href over conflicting data-href', () => {
    const { previews, el } = read(
      '<p><a class="external-link" href="'+first+'">one</a><br>'+
      '<a data-href="'+second+'">two</a><br>'+
      '<a href="#" data-href="'+demo+'">three</a><br>'+
      '<a href="https://unrelated.invalid/" data-href="'+first+'">skip</a></p>'
    );
    expect(previews.mount).toHaveBeenCalledTimes(3);
    expect(previews.mount.mock.calls.map(([,url]) => url).sort()).toEqual([first,second,demo].sort());
    expect(el.querySelectorAll('a + .div-reading-preview')).toHaveLength(3);
  });
  it('preserves mixed paragraphs and ignores code and invalid anchors', () => {
    const { previews, el } = read(
      '<p>see <a href="'+first+'">here</a>\n<code>'+first+'</code>\n'+demo+'\n'+first+' words</p>'+
      '<p><a href="https://unrelated.invalid">'+demo+'</a></p><pre><code>'+demo+'</code></pre>'
    );
    expect(previews.mount).toHaveBeenCalledTimes(1);
    expect(previews.mount.mock.calls[0][1]).toBe(demo);
    expect(el.querySelector('code')?.textContent).toBe(first);
  });
});

describe('Live Preview link disclosure', () => {
  function note(text: string) {
    const { state, previews } = documentState(text);
    const view = new EditorView({ state, parent: document.body });
    const controls = (n: number) => previews.mount.mock.calls[n][2]!;
    const textLines = () => Array.from(view.contentDOM.querySelectorAll('.cm-line'), el => el.textContent);
    return { view, controls, textLines, previews };
  }
  it.each([first, '[照片](' + first + ')', '<' + first + '>'])(
    'hides only on success, preserves paste source and reveals editable link %#', async line => {
      const { view, controls, textLines, previews } = note('');
      try {
        const source = line + '\n文字';
        view.dispatch({changes:{from:0,insert:source},selection:{anchor:line.length},userEvent:'input.paste'});
        expect(textLines()[0]).toBe(line);
        controls(0).ready(true);
        await Promise.resolve();
        expect(textLines()[0]).toBe('');
        expect(view.state.doc.toString()).toBe(source);
        controls(0).reveal();
        expect(textLines()[0]).toBe(line);
        expect(view.hasFocus).toBe(true);
        expect(view.state.selection.main.head).toBe(line.indexOf(first)+first.length);
        view.dispatch({selection:{anchor:1}});
        expect(textLines()[0]).toBe(line);
        view.dispatch({selection:{anchor:source.length}});
        expect(textLines()[0]).toBe('');
        expect(view.state.doc.toString()).toBe(source);
        expect(previews.mount).toHaveBeenCalledTimes(1);
        expect(previews.release).not.toHaveBeenCalled();
      } finally { view.destroy(); }
    }
  );
  it('targets the active DOM instance for identical adjacent links and handles failed reloads', async () => {
    const { view, controls, textLines, previews } = note([first,first,first].join('\n'));
    try {
      controls(0).ready(true);
      controls(1).ready(true);
      controls(2).ready(false);
      await Promise.resolve();
      expect(textLines()).toEqual(['','',first]);
      controls(1).reveal();
      expect(textLines()).toEqual(['',first,first]);
      controls(0).reveal();
      expect(textLines()).toEqual([first,'',first]);
      controls(1).ready(false);
      await Promise.resolve();
      expect(textLines()).toEqual([first,first,first]);
      expect(previews.mount).toHaveBeenCalledTimes(3);
      expect(previews.release).not.toHaveBeenCalled();
    } finally { view.destroy(); }
  });
  it('ignores stale results and button callbacks after replacing the line or switching mode', async () => {
    const { view, controls, textLines } = note(first);
    try {
      controls(0).ready(true);
      view.dispatch({changes:{from:0,to:first.length,insert:second}});
      controls(0).reveal();
      controls(0).ready(true);
      await Promise.resolve();
      expect(textLines()).toEqual([second]);
      controls(1).ready(true);
      await Promise.resolve();
      expect(textLines()).toEqual(['']);
      view.dispatch({effects:toggle.of(null)});
      controls(1).ready(true);
      controls(1).reveal();
      await Promise.resolve();
      expect(textLines()).toEqual([second]);
      expect(view.contentDOM.querySelector('.div-editor-preview')).toBeNull();
    } finally { view.destroy(); }
  });
  it('follows insertion before the image and never conceals unrelated text', async () => {
    const { view, controls, textLines } = note('alpha\n'+demo);
    try {
      controls(0).ready(true);
      await Promise.resolve();
      view.dispatch({changes:{from:0,insert:'a longer title'}});
      expect(textLines()).toEqual(['a longer titlealpha','']);
      controls(0).reveal();
      expect(textLines()).toEqual(['a longer titlealpha',demo]);
      expect(view.state.selection.main.head).toBe(view.state.doc.length);
      view.dispatch({changes:{from:view.state.doc.length,insert:' is an example'}});
      await Promise.resolve();
      expect(textLines()[1]).toBe(demo+' is an example');
    } finally { view.destroy(); }
  });
  it('does not hide an in-progress URL edit if the image finishes loading late', async () => {
    const { view, controls, textLines } = note(first);
    try {
      view.dispatch({selection:{anchor:first.length - 1}, userEvent:'select.pointer'});
      controls(0).ready(true);
      await Promise.resolve();
      expect(textLines()[0]).toBe(first);
    } finally { view.destroy(); }
  });
  it('reveals after a keyboard deletion at a hidden line end, even if its edited URL still loads', async () => {
    const { view, controls, textLines } = note(first);
    try {
      view.dispatch({selection:{anchor:first.length}});
      controls(0).ready(true);
      await Promise.resolve();
      expect(textLines()[0]).toBe('');
      view.dispatch({
        changes:{from:first.length-1,to:first.length}, selection:{anchor:first.length-1},
        userEvent:'delete.backward'
      });
      controls(1).ready(true);
      await Promise.resolve();
      expect(textLines()[0]).toBe(first.slice(0,-1));
    } finally { view.destroy(); }
  });
  it('keeps split views and late callbacks independent', async () => {
    const a = note(first), b = note(first);
    try {
      a.controls(0).ready(true);
      b.controls(0).ready(true);
      b.controls(0).ready(false);
      await Promise.resolve();
      expect(a.textLines()).toEqual(['']);
      expect(b.textLines()).toEqual([first]);
      b.controls(0).ready(true);
      await Promise.resolve();
      a.controls(0).reveal();
      expect(a.textLines()).toEqual([first]);
      expect(b.textLines()).toEqual(['']);
    } finally { a.view.destroy(); b.view.destroy(); }
  });
  it('reveals hidden source on explicit cursor movement inside the URL', async () => {
    const { view, controls, textLines } = note(demo);
    try {
      controls(0).ready(true);
      await Promise.resolve();
      view.dispatch({selection:{anchor:5}, userEvent:'select'});
      expect(textLines()[0]).toBe(demo);
    } finally { view.destroy(); }
  });
});

describe('Image size in open notes', () => {
  it('changes Live Preview and Reading view at once and leaves the Markdown source alone', async () => {
    const previews = new PreviewManager(async () => '', () => false);
    const source = 'Trip\n' + first + '\n\n' + second;
    const view = new EditorView({
      state: EditorState.create({ doc: source, extensions: [editorLivePreviewField, createPreviewField(previews)] }),
      parent: document.body,
    });
    const reading = document.body.appendChild(document.createElement('div'));
    reading.append(Object.assign(document.createElement('p'), { textContent: first }));
    processReading(reading, { addChild: vi.fn() } as unknown as MarkdownPostProcessorContext, previews);
    try {
      const heights = () => [...document.querySelectorAll<HTMLElement>('.div-preview')]
        .map(el => el.style.getPropertyValue('--div-preview-max'));
      expect(heights()).toEqual(['196px', '196px', '196px']);
      const boxes = [...document.querySelectorAll('.div-preview')];
      for (const [size, height] of [['medium', 400], ['large', 720], ['small', 196]] as const) {
        previews.setSize(size);
        expect(heights()).toEqual([height, height, height].map(px => px + 'px'));
        expect(previews.estimatedHeight(first, 700)).toBe(height + 16);
      }
      expect([...document.querySelectorAll('.div-preview')]).toEqual(boxes);
      expect(view.state.doc.toString()).toBe(source);
      expect(reading.textContent).toBe(first);
    } finally {
      view.destroy();
      previews.dispose();
      reading.remove();
    }
  });
  it('tells the editor the last known height of an image outside the view', () => {
    const previews = { ...manager(), estimatedHeight: vi.fn((url: string) => url === first ? 389 : 416) };
    const field = createPreviewField(previews);
    const state = EditorState.create({ doc: first + '\n' + second, extensions: [editorLivePreviewField, field] });
    const heights: number[] = [];
    state.field(field)!.decorations.between(0, state.doc.length, (_from, _to, value) => {
      heights.push((value.spec as { widget: WidgetType }).widget.estimatedHeight);
    });
    expect(heights).toEqual([389, 416]);
  });
  it('asks for the height at the width of its own pane', () => {
    const resized: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { resized.push(callback); }
      observe() {}
      disconnect() {}
    });
    const previews = { ...manager(), estimatedHeight: vi.fn((_url: string, _width: number) => 212) };
    const field = createPreviewField(previews);
    const open = () => new EditorView({
      state: EditorState.create({ doc: first, extensions: [editorLivePreviewField, field] }), parent: document.body,
    });
    const estimate = (view: EditorView) => {
      view.state.field(field)!.decorations.between(0, view.state.doc.length, (_from, _to, value) => {
        void (value.spec as { widget: WidgetType }).widget.estimatedHeight;
      });
      return previews.estimatedHeight.mock.calls.at(-1);
    };
    const views: EditorView[] = [];
    const callbacks: ResizeObserverCallback[] = [];
    try {
      for (let n = 0; n < 2; n++) {
        const before = resized.length;
        views.push(open());
        callbacks.push(resized[resized.length - 1]);
        expect(resized.length).toBeGreaterThan(before);
      }
      callbacks.forEach((callback, n) => callback(
        [{ contentRect: { width: [960, 334][n] } } as ResizeObserverEntry], {} as ResizeObserver));
      expect(views.map(estimate)).toEqual([[first, 960], [first, 334]]);
    } finally {
      for (const view of views) view.destroy();
      vi.unstubAllGlobals();
    }
  });
});
