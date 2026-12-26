// Obsidian adds these helpers to every window it opens. Same semantics as the app:
// an element is created in the main document and adopted by the parent it is appended to.
type Info = { cls?: string | string[]; text?: string; attr?: Record<string, string | number | boolean | null> };

export function enhance(win: Window & typeof globalThis) {
  const node = win.Node.prototype;
  const setup = (el: Element, parent: Node, info: Info | string = {}) => {
    const options = typeof info === 'string' ? { cls: info } : info;
    if (options.cls) el.setAttribute('class', [options.cls].flat().join(' '));
    if (options.text) el.textContent = options.text;
    for (const [key, value] of Object.entries(options.attr ?? {})) {
      if (value !== null) el.setAttribute(key, String(value));
    }
    parent.appendChild(el);
    return el;
  };
  Object.assign(node, {
    createEl(this: Node, tag: string, info?: Info | string) { return setup(document.createElement(tag), this, info); },
    createDiv(this: Node, info?: Info | string) { return setup(document.createElement('div'), this, info); },
    createSpan(this: Node, info?: Info | string) { return setup(document.createElement('span'), this, info); },
    createSvg(this: Node, tag: string, info?: Info | string) {
      return setup(document.createElementNS('http://www.w3.org/2000/svg', tag), this, info);
    },
    instanceOf(this: Node, type: { name: string }) {
      const local = (this.ownerDocument?.defaultView ?? win) as unknown as Record<string, new () => unknown>;
      return this instanceof local[type.name];
    },
  });
  win.HTMLElement.prototype.setCssProps = function (props) {
    for (const [key, value] of Object.entries(props)) this.style.setProperty(key, value);
  };
  Object.assign(win, {
    createFragment(build?: (el: DocumentFragment) => void) {
      const el = document.createDocumentFragment();
      build?.(el);
      return el;
    },
  });
}
enhance(window as Window & typeof globalThis);
