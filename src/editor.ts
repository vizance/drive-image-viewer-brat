import { Prec, StateEffect, StateField, type EditorState, type Text as NoteText, type Transaction } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { editorLivePreviewField, MarkdownRenderChild, type MarkdownPostProcessorContext } from 'obsidian';
import { offscreen, parseDriveLink, type PreviewManager } from './preview';

type Mounts = Pick<PreviewManager, 'mount'>;
type EditorMounts = Pick<PreviewManager, 'mount' | 'estimatedHeight'>;
type Release = () => void;
const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const propertySeparator = /^---[ \t]*$/;

export function standaloneLink(line: string): string | null {
  if (line.length > 4096 || /^ {4}/.test(line)) return null;
  for (let i = 0; i < line.length; i++) if (line.charCodeAt(i) < 32) return null;
  const s = line.trim();
  const link = /^\[[^[\]]*\]\((https:\/\/[^\s<>\\()]+)\)$/.exec(s)?.[1]
    ?? /^<(https:\/\/[^\s<>\\]+)>$/.exec(s)?.[1]
    ?? s;
  return link.startsWith('https://') && parseDriveLink(link) ? link : null;
}

// Keep readiness scoped to the mounted DOM. Repeated URLs in the same note are independent.
const readyByView = new WeakMap<EditorView, Map<HTMLElement, string>>();
const scheduled = new WeakSet<EditorView>();
const loaded = StateEffect.define<ReadonlyMap<number, string>>();
const reveal = StateEffect.define<number>();

function imageLine(view: EditorView, box: HTMLElement, url: string) {
  if (!view.contentDOM.contains(box)) return null;
  try {
    const line = view.state.doc.lineAt(view.posAtDOM(box));
    return standaloneLink(line.text) === url ? line : null;
  } catch {
    // A view can be detached during document replacement.
    return null;
  }
}

// Mounting and destruction can happen inside a CodeMirror update. Coalesce all
// reports from that update and resolve positions only after the DOM is stable.
function syncLoaded(view: EditorView) {
  if (scheduled.has(view)) return;
  scheduled.add(view);
  queueMicrotask(() => {
    scheduled.delete(view);
    if (!view.dom.isConnected || !view.state.field(editorLivePreviewField, false)) return;
    const sources = new Map<number, string>();
    readyByView.get(view)?.forEach((url, box) => {
      const line = imageLine(view, box, url);
      if (line) sources.set(line.from, url);
    });
    view.dispatch({ effects: loaded.of(sources) });
  });
}

// CodeMirror can reuse a DOM node for an equivalent widget instance.
const releases = new WeakMap<HTMLElement, Release>();
class ImageWidget extends WidgetType {
  // Width of the box in this pane, once it has been laid out.
  private width = 0;
  constructor(readonly url: string, readonly previews: EditorMounts) { super(); }
  eq(other: WidgetType): boolean {
    return other instanceof ImageWidget && this.url === other.url && this.previews === other.previews;
  }
  get estimatedHeight(): number { return this.previews.estimatedHeight(this.url, this.width); }
  toDOM(view: EditorView): HTMLElement {
    const box = offscreen(view.dom).createDiv({ cls: 'div-editor-preview' });
    let active = true;
    const ready = readyByView.get(view) ?? new Map<HTMLElement, string>();
    readyByView.set(view, ready);
    const release = this.previews.mount(box, this.url, {
      ready: (success: boolean) => {
        if (!active || ready.has(box) === success) return;
        if (success) ready.set(box, this.url);
        else ready.delete(box);
        syncLoaded(view);
      },
      reveal: () => {
        if (!active || !ready.has(box)) return;
        const line = imageLine(view, box, this.url);
        if (!line) return;
        // Keep focus synchronous with the gesture so iOS can show its keyboard.
        const anchor = line.from + line.text.lastIndexOf(this.url) + this.url.length;
        view.dispatch({ effects: reveal.of(line.from), selection: { anchor }, scrollIntoView: true });
        view.focus();
      }
    });
    const Observer = box.ownerDocument.defaultView?.ResizeObserver;
    const observer = Observer && new Observer(entries => {
      if (!box.isConnected) return;
      this.width = entries[entries.length - 1]?.contentRect.width ?? this.width;
      view.requestMeasure();
    });
    observer?.observe(box);
    releases.set(box, () => {
      active = false;
      if (ready.delete(box)) syncLoaded(view);
      observer?.disconnect();
      release();
    });
    return box;
  }
  destroy(dom: HTMLElement): void {
    releases.get(dom)?.();
    releases.delete(dom);
  }
}

interface LinkIndex {
  decorations: DecorationSet;
  // Only lines that leave a block open need an entry. An empty marker means regular Markdown.
  after: Map<number, string>;
}

function widget(url: string, pos: number, previews: EditorMounts) {
  return Decoration.widget({ widget: new ImageWidget(url, previews), block: true, side: 1 }).range(pos);
}

function commentAfter(line: string, marker: string): string {
  if (!line.includes('%%') && !line.includes('<!--') && !line.includes('-->')) return marker;
  // A backtick run opens an inline span only if an equal run follows. Index the
  // last of each length once so unmatched runs never cause repeated searches.
  const last = new Map<number, number>();
  for (const run of line.matchAll(/`+/g)) last.set(run[0].length, run.index);
  let code = 0;
  for (let i = 0; i < line.length;) {
    if (!code && line[i] === '\\') { i += 2; continue; }
    if (line[i] === '`') {
      const start = i;
      while (line[i] === '`') i++;
      const length = i - start;
      if (code === length) code = 0;
      else if (!code && (last.get(length) ?? -1) > start) code = length;
      continue;
    }
    if (!code && marker && line.startsWith(marker, i)) {
      i += marker.length;
      marker = '';
    } else if (!code && !marker && line.startsWith('%%', i)) {
      marker = '%%';
      i += 2;
    } else if (!code && !marker && line.startsWith('<!--', i)) {
      marker = '-->';
      i += 4;
    } else i++;
  }
  return marker;
}

function blockAfter(line: string, number: number, marker: string): string {
  if (marker === '---') return propertySeparator.test(line) ? '' : marker;
  if (number === 1 && propertySeparator.test(line)) return '---';
  if (marker === '%%' || marker === '-->') return commentAfter(line, marker);
  const match = fence.exec(line);
  if (marker) {
    return match && match[1][0] === marker[0] && match[1].length >= marker.length && !match[2].trim()
      ? '' : marker;
  }
  if (match && (match[1][0] !== '`' || !match[2].includes('`'))) return match[1];
  return commentAfter(line, '');
}

// Only the currently open document is inspected. No vault lookup or disk reads.
function scan(doc: NoteText, previews: EditorMounts): LinkIndex {
  const ranges = [];
  const after = new Map<number, string>();
  let marker = '', end = -1, number = 0;
  for (const line of doc.iterLines()) {
    number++;
    end += 1 + line.length;
    const before = marker;
    marker = blockAfter(line, number, before);
    if (marker) after.set(number, marker);
    const url = !before && !marker && standaloneLink(line);
    if (url) ranges.push(widget(url, end, previews));
  }
  return { decorations: Decoration.set(ranges), after };
}

// For ordinary typing, remap positions and inspect just the edited line.
// Structural edits can change the interpretation of every line after the edit.
function updateNote(previous: LinkIndex, tr: Transaction, previews: EditorMounts): LinkIndex {
  const oldDoc = tr.startState.doc, doc = tr.newDoc;
  let start = doc.length, end = 0;
  tr.changes.iterChangedRanges((_a, _b, from, to) => {
    start = Math.min(start, from);
    end = Math.max(end, to);
  });
  const current = doc.lineAt(start);
  if (oldDoc.lines !== doc.lines || end > current.to) return scan(doc, previews);
  // Most edits finish after one line. A boundary edit propagates only until
  // the outgoing block marker agrees with the old state again.
  let after = previous.after;
  let number = current.number, marker = after.get(number - 1) ?? '';
  const add = [];
  end = current.from - 1;
  for (const line of doc.iterLines(number)) {
    end += 1 + line.length;
    const before = marker;
    marker = blockAfter(line, number, before);
    const url = !before && !marker && standaloneLink(line);
    if (url) add.push(widget(url, end, previews));
    if (marker === (previous.after.get(number) ?? '')) break;
    if (after === previous.after) after = new Map(previous.after);
    if (marker) after.set(number, marker);
    else after.delete(number);
    number++;
  }
  return {
    after,
    decorations: previous.decorations.map(tr.changes).update({
      filterFrom: current.from, filterTo: end,
      filter: pos => pos < current.from || pos > end,
      add
    })
  };
}

interface NoteState extends LinkIndex {
  loaded: ReadonlyMap<number, string>;
  editing: number | null;
  concealed: DecorationSet;
}

function initial(doc: NoteText, previews: EditorMounts): NoteState {
  return { ...scan(doc, previews), loaded: new Map(), editing: null, concealed: Decoration.none };
}

function moveSources(previous: NoteState, tr: Transaction): ReadonlyMap<number, string> {
  if (!tr.docChanged || !previous.loaded.size) return previous.loaded;
  const next = new Map<number, string>();
  for (const [start, url] of previous.loaded) {
    const line = tr.newDoc.lineAt(tr.changes.mapPos(start, 1));
    if (standaloneLink(line.text) === url) next.set(line.from, url);
  }
  return next;
}

// Replacing only inline source independently from the block widget keeps the
// mounted image (including its decoded bytes) alive when the line is revealed.
function updateDisclosure(previous: NoteState, tr: Transaction, previews: EditorMounts): NoteState {
  let sources = moveSources(previous, tr);
  const cursor = tr.newSelection.main.head;
  const line = tr.newDoc.lineAt(cursor);
  let editing = previous.editing === null ? null :
    tr.newDoc.lineAt(tr.changes.mapPos(previous.editing, 1)).from;
  if (editing !== line.from) editing = null;
  for (const effect of tr.effects) {
    if (effect.is(loaded)) sources = effect.value;
    if (effect.is(reveal)) editing = effect.value;
  }
  // A paste often leaves the caret at the line end. Reveal only when the
  // user deliberately enters the hidden text or starts editing an existing link.
  if (tr.selection && !tr.docChanged && cursor > line.from && cursor < line.to &&
      standaloneLink(line.text)) editing = line.from;
  if (tr.docChanged && (tr.isUserEvent('input.type') || tr.isUserEvent('delete'))) {
    const before = tr.startState.doc.lineAt(tr.startState.selection.main.head);
    if (standaloneLink(before.text) && tr.changes.mapPos(before.from, -1) === line.from) editing = line.from;
  }
  if (tr.isUserEvent('input.paste')) editing = null;
  if (!tr.docChanged && sources === previous.loaded && editing === previous.editing) return previous;
  const index = tr.docChanged ? updateNote(previous, tr, previews) : previous;
  const ranges = [];
  for (const start of sources.keys()) {
    if (start !== editing) ranges.push(Decoration.replace({ inclusive: false }).range(start, tr.newDoc.lineAt(start).to));
  }
  return { ...index, loaded: sources, editing, concealed: Decoration.set(ranges, true) };
}

export function createPreviewField(previews: EditorMounts) {
  const live = (state: EditorState) => state.field(editorLivePreviewField, false) === true;
  return StateField.define<NoteState | null>({
    create: state => live(state) ? initial(state.doc, previews) : null,
    update(previous, tr) {
      if (!live(tr.state)) return null;
      if (!previous) return initial(tr.newDoc, previews);
      return updateDisclosure(previous, tr, previews);
    },
    provide: field => [
      EditorView.decorations.from(field, value => value?.decorations ?? Decoration.none),
      Prec.highest(EditorView.decorations.from(field, value => value?.concealed ?? Decoration.none)),
      EditorView.updateListener.of(update => {
        if (update.docChanged && readyByView.get(update.view)?.size) syncLoaded(update.view);
      })
    ]
  });
}

interface ReadingLink {
  node: ChildNode;
  url: string;
  // Only bare text needs a manually built anchor in Reading mode.
  offset?: number;
}

// Obsidian can put adjacent URLs in a single paragraph with BR or text newlines.
// Accept only one link per rendered line. Skip code, inline HTML and prose.
function readingLinks(block: HTMLElement): ReadingLink[] {
  const links: ReadingLink[] = [];
  let candidate: ReadingLink | null = null, blocked = false;
  const endLine = () => {
    if (!blocked && candidate) links.push(candidate);
    candidate = null;
    blocked = false;
  };
  const visit = (node: ChildNode, url: string, offset?: number) => {
    if (!candidate && parseDriveLink(url)) candidate = { node, url, offset };
    else blocked = true;
  };
  for (const node of Array.from(block.childNodes)) {
    if (node.nodeType === 3) {
      let pos = 0;
      for (const segment of (node.textContent ?? '').split('\n')) {
        if (pos > 0) endLine();
        const text = segment.trim();
        if (text) visit(node, text, pos + segment.indexOf(text));
        pos += segment.length + 1;
      }
    } else if (node.nodeName === 'BR') endLine();
    else if (node.nodeName === 'A' && !(node as Element).querySelector('img, code')) {
      const anchor = node as HTMLAnchorElement;
      const href = anchor.getAttribute('href');
      visit(node, href && href !== '#' ? href : anchor.getAttribute('data-href') || '');
    } else if (node.nodeType !== 8) blocked = true;
  }
  endLine();
  return links;
}

export function processReading(
  root: HTMLElement, ctx: MarkdownPostProcessorContext, previews: Mounts, readers?: Set<Release>
): void {
  const blocks = root.matches('p') ? [root] : Array.from(root.querySelectorAll('p'));
  for (const block of blocks) {
    if (block.closest('pre,code,.div-reading-preview,.div-editor-preview') ||
        block.querySelector(':scope > .div-reading-preview')) continue;
    // Backwards so splitting a bare text node never invalidates the next offset.
    for (const { node, url, offset } of readingLinks(block).reverse()) {
      let anchor = node;
      if (offset !== undefined) {
        const link = block.createEl('a', {
          cls: 'external-link', text: url, attr: { href: url, target: '_blank', rel: 'noopener noreferrer' },
        });
        const bare = (node as Text).splitText(offset);
        bare.splitText(url.length);
        bare.replaceWith(link);
        anchor = link;
      }
      const host = block.createSpan({ cls: 'div-reading-preview' });
      anchor.after(host);
      const release = previews.mount(host, url);
      const child = new MarkdownRenderChild(host);
      let active = true;
      const stop = () => {
        if (!active) return;
        active = false;
        readers?.delete(stop);
        release();
        host.remove();
      };
      readers?.add(stop);
      child.register(stop);
      ctx.addChild(child);
    }
  }
}
