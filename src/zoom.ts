type Picture = HTMLImageElement | HTMLCanvasElement;
/** Fetches a sharper copy and waits for `show`. It may start later, or never once `open` turns false. */
export type Sharper = (open: () => boolean, show: (blob: Blob) => Promise<void>) => void;

const MAX_SCALE = 6;
const TAP_SCALE = 2.5;
const TAP_DELAY = 300;
// A finger moves a little during a tap. Anything further is a drag.
const TAP_SLOP = 10;

function icon(button: HTMLButtonElement, path: string): HTMLButtonElement {
  button.createSvg("svg", { attr: { viewBox: "0 0 24 24", "aria-hidden": "true", width: "22", height: "22" } })
    .createSvg("path", { attr: {
      d: path, fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round",
    } });
  return button;
}

export function magnifier(parent: HTMLElement): HTMLButtonElement {
  const label = "Zoom in";
  return icon(parent.createEl("button", {
    cls: "div-preview-magnify", attr: { type: "button", title: label, "aria-label": label },
  }), "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6 M7 10h6 M10 7v6");
}

// Keep the original node in the editor. The modal only references the same
// in-memory object URL, or a pixel copy of the small generated demo canvas.
function enlarge(source: Picture): Picture {
  const copy = source.cloneNode(false) as Picture;
  if ("getContext" in copy) copy.getContext("2d")?.drawImage(source, 0, 0);
  return copy;
}

function aspect(picture: Picture): number {
  const [width, height] = "getContext" in picture
    ? [picture.width, picture.height] : [picture.naturalWidth, picture.naturalHeight];
  return width > 0 && height > 0 ? width / height : 1;
}

/** Scale and move the image with a pinch, the wheel, a double tap or a drag. `area` covers the whole view. */
function inspect(area: HTMLElement, picture: () => HTMLElement): { dragged(): boolean } {
  type Point = { x: number; y: number };
  const pointers = new Map<number, Point>();
  let scale = 1, x = 0, y = 0;
  let start: Point = { x: 0, y: 0 };
  let moved = false;
  let tap: Point & { time: number } | undefined;

  function apply(nextScale: number, nextX: number, nextY: number) {
    scale = nextScale;
    // The image stays centred until it is larger than the view, then its edges stop at the view's edges.
    const limit = (position: number, size: number, view: number) => {
      const room = Math.max(0, (size * scale - view) / 2);
      return Math.min(room, Math.max(-room, position));
    };
    x = limit(nextX, picture().offsetWidth, area.clientWidth);
    y = limit(nextY, picture().offsetHeight, area.clientHeight);
    area.setCssProps({ "--div-zoom-x": `${x}px`, "--div-zoom-y": `${y}px`, "--div-zoom-scale": String(scale) });
    area.classList.toggle("div-zoom-in", scale > 1);
  }

  /** The part of the image under `from` ends up under `to`. Without `to`, it stays where it is. */
  function zoomAt(from: Point, wanted: number, to = from) {
    const next = Math.min(MAX_SCALE, Math.max(1, wanted));
    const box = area.getBoundingClientRect();
    const left = box.left + box.width / 2, top = box.top + box.height / 2;
    const ratio = next / scale;
    apply(next, to.x - left - (from.x - left - x) * ratio, to.y - top - (from.y - top - y) * ratio);
  }

  const at = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY });
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  area.addEventListener("wheel", event => {
    event.preventDefault();
    // Lines or pages from a mouse wheel, pixels from a trackpad. A trackpad pinch arrives with ctrlKey.
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
    zoomAt(at(event), scale * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)));
  }, { passive: false });

  area.addEventListener("pointerdown", event => {
    if (event.button > 0) return;
    if (!pointers.size) {
      start = at(event);
      moved = false;
    } else {
      moved = true;
      tap = undefined;
    }
    pointers.set(event.pointerId, at(event));
  });

  area.addEventListener("pointermove", event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const next = at(event);
    if (pointers.size === 1) {
      if (!moved && Math.hypot(next.x - start.x, next.y - start.y) < TAP_SLOP) return;
      if (!moved) {
        moved = true;
        // Keep following a drag that leaves the window. Not before, or a tap would lose its target.
        area.setPointerCapture?.(event.pointerId);
      }
      pointers.set(event.pointerId, next);
      apply(scale, x + next.x - last.x, y + next.y - last.y);
      return;
    }
    if (pointers.size > 2) return;
    const before = pair();
    pointers.set(event.pointerId, next);
    const after = pair();
    zoomAt(before, scale * after.gap / before.gap, after);
  });

  const lift = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type !== "pointerup" || pointers.size || moved || event.target !== picture()) return;
    const point = at(event);
    if (tap && event.timeStamp - tap.time < TAP_DELAY && Math.hypot(point.x - tap.x, point.y - tap.y) < TAP_SLOP * 3) {
      tap = undefined;
      zoomAt(point, scale > 1 ? 1 : TAP_SCALE);
    } else tap = { ...point, time: event.timeStamp };
  };
  area.addEventListener("pointerup", lift);
  area.addEventListener("pointercancel", lift);
  return { dragged: () => moved };
}

export function bindZoom(trigger: HTMLButtonElement, source: Picture, sharper?: Sharper): () => void {
  trigger.setAttribute("aria-haspopup", "dialog");
  let dismiss: ((restore: boolean) => void) | undefined;

  function open(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    if (dismiss || !trigger.isConnected || !source.isConnected) return;
    const doc = trigger.ownerDocument;
    const last = doc.activeElement;
    // The attribute keeps a drag in this view from opening Obsidian's sidebars on a phone.
    const dialog = doc.body.createEl("dialog", {
      cls: "div-preview-zoom", attr: { "aria-label": "Enlarged image", "data-ignore-swipe": "true" },
    });
    const area = dialog.createDiv({ cls: "div-zoom-area" });
    const label = "Close image";
    const closeButton = icon(dialog.createEl("button", {
      cls: "div-zoom-close", attr: { type: "button", title: label, "aria-label": label },
    }), "M6 6l12 12 M18 6L6 18");
    closeButton.autofocus = true;
    let shown = enlarge(source);
    let releaseSharp: (() => void) | undefined;
    area.setCssProps({ "--div-zoom-ratio": String(aspect(source)) });
    area.append(shown);
    const view = inspect(area, () => shown);

    function close(restore: boolean) {
      if (dismiss !== close) return;
      dismiss = undefined;
      if (dialog.open && restore) dialog.close();
      dialog.remove();
      if ("getContext" in shown) shown.width = shown.height = 0;
      else shown.removeAttribute("src");
      releaseSharp?.();
      if (!restore || !trigger.isConnected || doc.hidden) return;
      const focus = last && last !== doc.body && last.isConnected && last.instanceOf(HTMLElement)
        ? last : trigger;
      focus.focus({ preventScroll: true });
    }
    dismiss = close;
    const exit = (e: Event) => {
      e.preventDefault();
      close(true);
    };

    async function sharpen(blob: Blob, urls: typeof URL) {
      if (dismiss !== close) return;
      const url = urls.createObjectURL(blob);
      const image = shown.cloneNode(false) as HTMLImageElement;
      // Registered before decoding, so closing the view frees the image at once.
      const release = releaseSharp = () => {
        if (releaseSharp !== release) return;
        releaseSharp = undefined;
        image.removeAttribute("src");
        urls.revokeObjectURL(url);
      };
      image.src = url;
      const decoded = await image.decode().then(() => true, () => false);
      if (!decoded || dismiss !== close) {
        release();
        return;
      }
      // Position and scale belong to the area around the image, so they carry over.
      shown.replaceWith(image);
      shown = image;
    }

    // Nothing in this view may reach the note or the app behind it.
    for (const type of ["click", "pointerdown", "pointermove", "pointerup", "mousedown", "wheel"] as const) {
      dialog.addEventListener(type, e => e.stopPropagation());
    }
    closeButton.addEventListener("click", exit);
    area.addEventListener("click", e => {
      if (e.target === area && !view.dragged()) exit(e);
    });
    dialog.addEventListener("cancel", exit);
    dialog.addEventListener("close", () => close(true));
    dialog.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") exit(e);
    });
    try {
      dialog.showModal();
    } catch {
      close(false);
      return;
    }
    const urls = doc.defaultView?.URL;
    // The preview stays in place when a sharper copy is unavailable.
    if (urls) sharper?.(() => dismiss === close, blob => sharpen(blob, urls));
  }

  // Preserve the current editing selection when clicking with the mouse.
  trigger.addEventListener("mousedown", event => {
    event.preventDefault();
    event.stopPropagation();
  });
  const preventTyping = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") e.stopPropagation();
  };
  trigger.addEventListener("keydown", preventTyping);
  trigger.addEventListener("keyup", preventTyping);
  trigger.addEventListener("click", open);
  return () => {
    trigger.removeEventListener("click", open);
    dismiss?.(false);
  };
}
