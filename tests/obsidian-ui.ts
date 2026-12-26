// A small stand-in for Obsidian's settings, dialogs and notices. Import it from vi.mock('obsidian').
import { vi } from 'vitest';
import './obsidian-dom';

export const ui = {
  /** 1.11.4 calls display(). 1.13.0 and later build the page from getSettingDefinitions(). */
  version: '1.11.4',
  platform: { isDesktopApp: true, isDesktop: true },
  notices: [] as string[],
  request: vi.fn(),
};
type Text = string | DocumentFragment;
interface Definition { name: string; desc: Text; searchable: boolean; render(row: Setting): () => void }
interface Group { type: string; cls: string; items: Definition[] }

function fill(el: HTMLElement, text: Text) {
  el.replaceChildren(typeof text === 'string' ? text : text.cloneNode(true));
}

export class Setting {
  settingEl: HTMLElement; infoEl: HTMLElement; nameEl: HTMLElement; descEl: HTMLElement; controlEl: HTMLElement;
  constructor(parent: HTMLElement) {
    this.settingEl = parent.createDiv({ cls: 'setting-item' });
    this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
    this.nameEl = this.infoEl.createDiv({ cls: 'setting-item-name' });
    this.descEl = this.infoEl.createDiv({ cls: 'setting-item-description' });
    this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
  }
  setName(text: string) { fill(this.nameEl, text); return this; }
  setDesc(text: Text) { fill(this.descEl, text); return this; }
  setHeading() { return this.setClass('setting-item-heading'); }
  setClass(name: string) { this.settingEl.classList.add(name); return this; }
  addText(build: (text: { inputEl: HTMLInputElement }) => void) {
    build({ inputEl: this.controlEl.createEl('input', { attr: { type: 'text' } }) });
    return this;
  }
  addDropdown(build: (list: unknown) => void) {
    const selectEl = this.controlEl.createEl('select');
    const list = {
      selectEl,
      addOptions(options: Record<string, string>) {
        for (const [value, text] of Object.entries(options)) selectEl.createEl('option', { text, attr: { value } });
        return list;
      },
      setValue(value: string) { selectEl.value = value; return list; },
      onChange(run: (value: string) => void) { selectEl.addEventListener('change', () => run(selectEl.value)); return list; },
    };
    build(list);
    return this;
  }
  addButton(build: (button: unknown) => void) {
    const buttonEl = this.controlEl.createEl('button');
    const button = {
      buttonEl,
      setButtonText(text: string) { buttonEl.textContent = text; return button; },
      setCta() { buttonEl.classList.add('mod-cta'); return button; },
      onClick(run: () => void) { buttonEl.addEventListener('click', run); return button; },
    };
    build(button);
    return this;
  }
}

export class PluginSettingTab {
  containerEl = document.body.appendChild(document.createElement('div'));
  private items = new Map<string, { row: Setting; clear: () => void }>();
  declare display: () => void;
  declare hide: () => void;
  declare getSettingDefinitions: () => Group[];

  /** What Obsidian does when the user opens this page. */
  open() {
    if (ui.version === '1.11.4') this.display();
    else this.render();
  }
  close() {
    for (const { clear } of this.items.values()) clear();
    this.items.clear();
    this.hide();
  }
  update() {
    if (ui.version === '1.11.4') throw new TypeError('this.update is not a function');
    if (this.items.size) this.render();
  }
  // Same order as the app: clean up, reuse the row with the same name, then render it again.
  // Only the control area is emptied. Classes and other children stay unless the plugin removes them.
  private render() {
    const [group] = this.getSettingDefinitions();
    const panel = this.containerEl.querySelector<HTMLElement>(':scope > .setting-group') ??
      this.containerEl.createDiv({ cls: 'setting-group ' + group.cls });
    const kept = this.items;
    for (const { clear } of kept.values()) clear();
    this.items = new Map();
    for (const { name, desc, render } of group.items) {
      const row = kept.get(name)?.row ?? new Setting(panel);
      kept.delete(name);
      row.controlEl.replaceChildren();
      row.setName(name).setDesc(desc);
      panel.append(row.settingEl);
      this.items.set(name, { row, clear: render(row) });
    }
    for (const { row } of kept.values()) row.settingEl.remove();
  }
}

export class Modal {
  modalEl: HTMLElement; titleEl: HTMLElement; contentEl: HTMLElement;
  declare onOpen: () => void;
  declare onClose: () => void;
  constructor() {
    this.modalEl = document.createElement('div');
    this.modalEl.className = 'modal';
    this.titleEl = this.modalEl.createDiv({ cls: 'modal-title' });
    this.contentEl = this.modalEl.createDiv({ cls: 'modal-content' });
  }
  setTitle(text: string) { this.titleEl.textContent = text; return this; }
  open() { document.body.append(this.modalEl); this.onOpen(); }
  close() { this.modalEl.remove(); this.onClose(); }
}
export class Notice { constructor(text: string) { ui.notices.push(text); } }
export function setIcon(el: HTMLElement, icon: string) {
  el.replaceChildren();
  el.createSvg('svg', { attr: { 'data-icon': icon } });
}
export const Platform = ui.platform;
export const requestUrl = ui.request;
export function requireApiVersion(wanted: string) {
  const [a, b] = [ui.version, wanted].map(v => v.split('.').map(Number));
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0;
}
