import { fetchPreview, parseDriveLink, PreviewError, type DriveReference } from "./preview-drive";
import { demoCard } from "./preview-demo";
import { bindZoom, magnifier } from "./zoom";

export { parseDriveLink };

interface PreviewActions {
  ready(loaded: boolean): void;
  reveal(): void;
}

interface Slot {
  actions: PreviewActions | undefined;
  cover: boolean;
  releaseZoom?: () => void;
  loaded?: boolean;
  el: HTMLElement;
  ref: DriveReference;
  near: boolean;
  generation: number;
  release?: () => void;
  disconnect: () => void;
}

function status(el: HTMLElement, message: string, retry?: () => void): void {
  const label = el.ownerDocument.createElement("span");
  label.className = "div-preview-status";
  label.textContent = message;
  if (retry) {
    const button = el.ownerDocument.createElement("button");
    button.type = "button";
    button.textContent = "Retry";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      retry();
    }, { once: true });
    label.append(button);
  }
  el.replaceChildren(label);
}

// Live Preview uses a native button so mouse, touch, Enter and Space all
// produce exactly one click. Keyboard events must not also edit the note.
function revealButton(slot: Slot, content: HTMLElement): HTMLButtonElement {
  const button = slot.el.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "div-preview-reveal";
  button.title = "Show image link";
  button.setAttribute("aria-label", button.title);
  button.append(content);
  const stopEditing = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
  };
  button.addEventListener("keydown", stopEditing);
  button.addEventListener("keyup", stopEditing);
  button.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    if (slot.loaded && button.isConnected && slot.el.contains(button)) slot.actions?.reveal();
  });
  return button;
}

function renderPicture(slot: Slot, picture: HTMLImageElement | HTMLCanvasElement): void {
  if (slot.cover) {
    slot.el.replaceChildren(picture);
    return;
  }
  const doc = slot.el.ownerDocument;
  let primary: HTMLElement;
  if (slot.actions) {
    primary = revealButton(slot, picture);
  } else if (slot.ref.demo) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "div-preview-demo";
    button.setAttribute("aria-label", "Zoom in on the offline demo");
    button.append(picture);
    slot.el.replaceChildren(button);
    slot.releaseZoom = bindZoom(button, picture);
    return;
  } else {
    // Never forward unvalidated query parameters to the original-file viewer.
    const anchor = doc.createElement("a");
    anchor.href = `https://drive.google.com/file/d/${slot.ref.id}/view` +
      (slot.ref.resourceKey ? `?resourcekey=${slot.ref.resourceKey}` : "");
    anchor.className = "div-preview-original";
    anchor.title = "Open original in Google Drive";
    anchor.setAttribute("aria-label", anchor.title);
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.append(picture);
    primary = anchor;
  }
  const frame = doc.createElement("span");
  frame.className = "div-preview-frame";
  const zoom = magnifier(doc);
  frame.append(primary, zoom);
  slot.el.replaceChildren(frame);
  slot.releaseZoom = bindZoom(zoom, picture);
}

function renderDemo(slot: Slot): void {
  const card = demoCard(slot.el.ownerDocument);
  slot.release = () => {
    card.width = 0;
    card.height = 0;
  };
  renderPicture(slot, card);
}

async function showImage(slot: Slot, blob: Blob, active: () => boolean): Promise<boolean> {
  const doc = slot.el.ownerDocument;
  const win = doc.defaultView;
  if (!active() || !win || slot.ref.demo) return false;
  const img = doc.createElement("img");
  img.className = "div-preview-image";
  img.alt = "Google Drive image preview";
  img.draggable = false;
  const objectUrl = win.URL.createObjectURL(blob);
  const release = () => {
    img.removeAttribute("src");
    win.URL.revokeObjectURL(objectUrl);
  };
  slot.release = release;
  let displayed = false;
  try {
    img.src = objectUrl;
    await img.decode();
    if (!active()) return false;
    renderPicture(slot, img);
    displayed = true;
    return true;
  } catch {
    return false;
  } finally {
    if (!displayed && slot.release === release) {
      release();
      delete slot.release;
    }
  }
}

export class PreviewManager {
  private readonly slots = new Set<Slot>();
  private readonly queue = new Set<Slot>();
  private running = 0;
  private disposed = false;

  constructor(
    private readonly token: (rejected?: string) => Promise<string>,
    private readonly connected: () => boolean,
  ) {}

  mount(el: HTMLElement, url: string, actions?: PreviewActions): () => void {
    return this.attach(el, url, false, actions);
  }

  mountCover(host: HTMLElement, url: string): () => void {
    return this.attach(host, url, true);
  }

  private attach(el: HTMLElement, url: string, cover: boolean, actions?: PreviewActions): () => void {
    const ref = parseDriveLink(url);
    if (!ref || this.disposed) return () => {};
    const doc = el.ownerDocument;
    const win = doc.defaultView;
    if (!win) return () => {};
    if (!cover) el.classList.add("div-preview");
    const onVisibility = () => this.update(slot);
    let observer: IntersectionObserver | undefined;
    const slot: Slot = {
      el, ref, actions, cover, near: false, generation: 0,
      disconnect: () => {
        if (!this.slots.delete(slot)) return;
        observer?.disconnect();
        doc.removeEventListener("visibilitychange", onVisibility);
        this.clear(slot);
        if (!cover) el.classList.remove("div-preview");
      },
    };
    this.slots.add(slot);
    doc.addEventListener("visibilitychange", onVisibility);
    // CodeMirror attaches the widget to its scroller after toDOM returns.
    queueMicrotask(() => {
      if (!this.slots.has(slot)) return;
      if (!win.IntersectionObserver) {
        status(el, cover ? "Preview unavailable" : "Update Obsidian to see image previews.");
        this.report(slot, false);
        return;
      }
      observer = new win.IntersectionObserver(entries => {
        const item = entries[entries.length - 1];
        if (!item || !this.slots.has(slot) || slot.near === item.isIntersecting) return;
        slot.near = item.isIntersecting;
        this.update(slot);
      }, {
        root: el.closest(".cm-scroller, .markdown-preview-view"),
        rootMargin: "100px 0px",
      });
      observer.observe(el);
    });
    return slot.disconnect;
  }

  refresh(): void {
    for (const slot of this.slots) this.update(slot);
  }

  dispose(): void {
    this.disposed = true;
    for (const slot of this.slots) slot.disconnect();
  }

  private report(slot: Slot, loaded: boolean): void {
    if (!slot.actions || slot.loaded === loaded || !this.slots.has(slot) || !slot.el.isConnected) return;
    slot.loaded = loaded;
    slot.actions.ready(loaded);
  }

  private clear(slot: Slot): void {
    slot.generation++;
    this.queue.delete(slot);
    slot.releaseZoom?.();
    delete slot.releaseZoom;
    slot.release?.();
    delete slot.release;
    slot.el.replaceChildren();
    if (slot.loaded) this.report(slot, false);
  }

  private visible(slot: Slot): boolean {
    return slot.near && slot.el.isConnected && !slot.el.ownerDocument.hidden &&
      !slot.el.closest('[hidden], [aria-hidden="true"]');
  }

  private update(slot: Slot): void {
    this.clear(slot);
    if (!this.slots.has(slot) || !this.visible(slot)) return;
    if (!slot.ref.demo && !this.connected()) {
      status(slot.el, slot.cover ? "Connect Google Drive" : "Connect Google Drive in the plugin settings.");
      this.report(slot, false);
      return;
    }
    if (!slot.cover) status(slot.el, "Loading preview…");
    this.queue.add(slot);
    this.drain();
  }

  private drain(): void {
    // Keep an in-flight request counted until it settles, even after scrolling away.
    while (this.running < 2 && this.queue.size > 0) {
      const slot = this.queue.values().next().value;
      if (!slot) break;
      this.queue.delete(slot);
      if (!this.visible(slot)) continue;
      this.running++;
      void this.run(slot).finally(() => {
        this.running--;
        this.drain();
      });
    }
  }

  private async run(slot: Slot): Promise<void> {
    const generation = slot.generation;
    const active = () => generation === slot.generation && this.visible(slot) &&
      (slot.ref.demo || this.connected());
    try {
      if (!active()) return;
      if (slot.ref.demo) renderDemo(slot);
      else await fetchPreview(slot.ref, this.token, active, blob => showImage(slot, blob, active));
    } catch (error) {
      if (!active()) return;
      if (slot.cover) {
        status(slot.el, "Preview unavailable");
        return;
      }
      const message = error instanceof PreviewError ? error.message : "Couldn’t load the image. Check your connection or reconnect Google Drive.";
      status(slot.el, message, () => {
        if (active()) this.update(slot);
      });
      this.report(slot, false);
      return;
    }
    if (active()) this.report(slot, true);
  }
}
