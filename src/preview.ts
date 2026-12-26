import { fetchPreview, fetchSharper, parseDriveLink, PreviewError, type DriveFile, type DriveReference } from "./preview-drive";
import { demoCard } from "./preview-demo";
import { IMAGE_HEIGHT, type ImageSize } from "./settings-data";
import { bindZoom, magnifier, type Sharper } from "./zoom";

export { parseDriveLink };

// Padding above and below the image. Keep in step with .div-preview.
const BOX_PADDING = 16;

const heightKey = (url: string, width: number) => `${Math.round(width)} ${url}`;

/** A detached parent in the element's own window. New nodes belong to that window before they are shown. */
export function offscreen(el: HTMLElement): DocumentFragment {
  return el.ownerDocument.createDocumentFragment();
}

interface PreviewActions {
  ready(loaded: boolean): void;
  reveal(): void;
}

interface Slot {
  actions: PreviewActions | undefined;
  cover: boolean;
  releaseZoom?: () => void;
  loaded?: boolean;
  // A picture is on screen, so the box follows its height.
  shown?: boolean;
  // Last measured height of this box. It stays after the picture is released.
  height?: number;
  el: HTMLElement;
  url: string;
  ref: DriveReference;
  near: boolean;
  generation: number;
  release?: () => void;
  disconnect: () => void;
}

function status(el: HTMLElement, message: string, retry?: () => void): void {
  el.replaceChildren();
  const label = el.createSpan({ cls: "div-preview-status", text: message });
  if (retry) {
    const button = label.createEl("button", { text: "Retry", attr: { type: "button" } });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      retry();
    }, { once: true });
  }
}

// Live Preview uses a native button so mouse, touch, Enter and Space all
// produce exactly one click. Keyboard events must not also edit the note.
function revealButton(slot: Slot, parent: HTMLElement): HTMLButtonElement {
  const label = "Show image link";
  const button = parent.createEl("button", {
    cls: "div-preview-reveal", attr: { type: "button", title: label, "aria-label": label },
  });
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

function renderPicture(slot: Slot, picture: HTMLImageElement | HTMLCanvasElement, sharper?: Sharper): void {
  if (slot.cover) {
    slot.el.replaceChildren(picture);
    return;
  }
  slot.el.replaceChildren();
  if (slot.ref.demo && !slot.actions) {
    const button = slot.el.createEl("button", {
      cls: "div-preview-demo", attr: { type: "button", "aria-label": "Zoom in on the offline demo" },
    });
    button.append(picture);
    slot.releaseZoom = bindZoom(button, picture);
    return;
  }
  const frame = slot.el.createSpan({ cls: "div-preview-frame" });
  if (slot.actions || slot.ref.demo) revealButton(slot, frame).append(picture);
  else {
    // Never forward unvalidated query parameters to the original-file viewer.
    const href = `https://drive.google.com/file/d/${slot.ref.id}/view` +
      (slot.ref.resourceKey ? `?resourcekey=${slot.ref.resourceKey}` : "");
    const label = "Open original in Google Drive";
    frame.createEl("a", {
      cls: "div-preview-original",
      attr: { href, title: label, "aria-label": label, target: "_blank", rel: "noopener noreferrer" },
    }).append(picture);
  }
  slot.releaseZoom = bindZoom(magnifier(frame), picture, sharper);
}

function renderDemo(slot: Slot): void {
  const card = demoCard(offscreen(slot.el));
  slot.release = () => {
    card.width = 0;
    card.height = 0;
  };
  renderPicture(slot, card);
}

async function showImage(slot: Slot, blob: Blob, active: () => boolean, sharper?: Sharper): Promise<boolean> {
  const win = slot.el.ownerDocument.defaultView;
  if (!active() || !win || slot.ref.demo) return false;
  const img = offscreen(slot.el).createEl("img", {
    cls: "div-preview-image", attr: { alt: "Google Drive image preview" },
  });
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
    renderPicture(slot, img, sharper);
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
  // Sharper copies for zoom. Someone is looking at that photo now, so these go first.
  private readonly zooms = new Set<{ open: () => boolean; run: () => Promise<void> }>();
  // Measured heights for a box that the editor rebuilds on the way back.
  // Panes differ in width, so each entry belongs to one link at one width.
  private readonly heights = new Map<string, number>();
  private size: ImageSize = "small";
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

  setSize(size: ImageSize): void {
    this.size = size;
    this.heights.clear();
    for (const slot of this.slots) {
      delete slot.height;
      this.fit(slot);
    }
  }

  /** Height of a preview in a note of this width, before or after it has loaded. */
  estimatedHeight(url: string, width: number): number {
    return this.heights.get(heightKey(url, width)) ?? IMAGE_HEIGHT[this.size] + BOX_PADDING;
  }

  /** A new box takes over the height that the same link had at the same width. */
  private recall(slot: Slot): void {
    if (slot.cover || slot.height !== undefined || !this.heights.size) return;
    slot.height = this.heights.get(heightKey(slot.url, slot.el.getBoundingClientRect().width));
    if (slot.height !== undefined) this.fit(slot);
  }

  private fit(slot: Slot): void {
    if (slot.cover) return;
    slot.el.classList.toggle("div-preview-natural", this.size !== "small");
    // Until the first load, every size starts with the box of a small image.
    const height = slot.shown ? 0 : slot.height ?? IMAGE_HEIGHT.small + BOX_PADDING;
    slot.el.setCssProps({
      "--div-preview-max": `${IMAGE_HEIGHT[this.size]}px`,
      "--div-preview-box": `${height}px`,
    });
  }

  private measure(slot: Slot): void {
    if (slot.cover || !slot.shown || this.size === "small") return;
    const { height, width } = slot.el.getBoundingClientRect();
    if (height <= 0) return;
    slot.height = height;
    this.heights.set(heightKey(slot.url, width), height);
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
      el, url, ref, actions, cover, near: false, generation: 0,
      disconnect: () => {
        if (!this.slots.delete(slot)) return;
        observer?.disconnect();
        doc.removeEventListener("visibilitychange", onVisibility);
        this.clear(slot);
        if (!cover) el.classList.remove("div-preview", "div-preview-natural");
      },
    };
    this.slots.add(slot);
    this.fit(slot);
    doc.addEventListener("visibilitychange", onVisibility);
    // CodeMirror attaches the widget to its scroller after toDOM returns.
    queueMicrotask(() => {
      if (!this.slots.has(slot)) return;
      this.recall(slot);
      if (!win.IntersectionObserver) {
        status(el, cover ? "Preview unavailable" : "Update Obsidian to see image previews.");
        this.report(slot, false);
        return;
      }
      observer = new win.IntersectionObserver(entries => {
        const item = entries[entries.length - 1];
        if (!item || !this.slots.has(slot)) return;
        // Reading view can attach a box later than the first try.
        this.recall(slot);
        if (slot.near === item.isIntersecting) return;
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
    this.measure(slot);
    slot.shown = false;
    slot.generation++;
    this.queue.delete(slot);
    slot.releaseZoom?.();
    delete slot.releaseZoom;
    slot.release?.();
    delete slot.release;
    slot.el.replaceChildren();
    this.fit(slot);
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
    while (this.running < 2) {
      const job = this.nextJob();
      if (!job) break;
      this.running++;
      void job().catch(() => undefined).finally(() => {
        this.running--;
        this.drain();
      });
    }
  }

  private nextJob(): (() => Promise<void>) | null {
    for (const zoom of this.zooms) {
      this.zooms.delete(zoom);
      if (zoom.open()) return zoom.run;
    }
    for (const slot of this.queue) {
      this.queue.delete(slot);
      if (this.visible(slot)) return () => this.run(slot);
    }
    return null;
  }

  private sharper(ref: DriveFile, thumbnail: string): Sharper {
    return (open, show) => {
      const active = () => open() && this.connected();
      this.zooms.add({ open: active, run: async () => {
        // The preview stays in place when a sharper copy is unavailable.
        const blob = await fetchSharper(ref, this.token, active, thumbnail);
        if (blob) await show(blob);
      } });
      this.drain();
    };
  }

  private async run(slot: Slot): Promise<void> {
    const generation = slot.generation;
    const active = () => generation === slot.generation && this.visible(slot) &&
      (slot.ref.demo || this.connected());
    try {
      if (!active()) return;
      if (slot.ref.demo) renderDemo(slot);
      else {
        const ref = slot.ref;
        await fetchPreview(ref, this.token, active, (blob, thumbnail) => showImage(slot, blob, active,
          thumbnail ? this.sharper(ref, thumbnail) : undefined));
      }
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
    if (!active()) return;
    slot.shown = true;
    this.fit(slot);
    this.measure(slot);
    this.report(slot, true);
  }
}
