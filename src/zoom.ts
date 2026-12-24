type Picture = HTMLImageElement | HTMLCanvasElement;

export function magnifier(doc: Document): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "div-preview-magnify";
  button.title = "Zoom in";
  button.setAttribute("aria-label", button.title);
  const ns = "http://www.w3.org/2000/svg";
  const icon = doc.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("width", "22");
  icon.setAttribute("height", "22");
  const path = doc.createElementNS(ns, "path");
  path.setAttribute("d", "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6 M7 10h6 M10 7v6");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  icon.append(path);
  button.append(icon);
  return button;
}

// Keep the original node in the editor. The modal only references the same
// in-memory object URL, or a pixel copy of the small generated demo canvas.
function enlarge(source: Picture): Picture {
  const copy = source.cloneNode(false) as Picture;
  if ("getContext" in copy) copy.getContext("2d")?.drawImage(source, 0, 0);
  return copy;
}

export function bindZoom(trigger: HTMLButtonElement, source: Picture): () => void {
  trigger.setAttribute("aria-haspopup", "dialog");
  let dismiss: ((restore: boolean) => void) | undefined;

  function open(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    if (dismiss || !trigger.isConnected || !source.isConnected) return;
    const doc = trigger.ownerDocument;
    const last = doc.activeElement;
    const dialog = doc.createElement("dialog");
    dialog.className = "div-preview-zoom";
    dialog.setAttribute("aria-label", "Enlarged image");
    const closeButton = doc.createElement("button");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close image");
    closeButton.title = "Tap the image or press Esc to close";
    closeButton.autofocus = true;
    const copy = enlarge(source);
    closeButton.append(copy);
    dialog.append(closeButton);
    doc.body.append(dialog);

    function close(restore: boolean) {
      if (dismiss !== close) return;
      dismiss = undefined;
      if (dialog.open && restore) dialog.close();
      dialog.remove();
      if ("getContext" in copy) copy.width = copy.height = 0;
      else copy.removeAttribute("src");
      if (!restore || !trigger.isConnected || doc.hidden) return;
      const focus = last && last !== doc.body && last.isConnected && last instanceof doc.defaultView!.HTMLElement
        ? last : trigger;
      focus.focus({ preventScroll: true });
    }
    dismiss = close;
    const exit = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    dialog.addEventListener("click", exit);
    dialog.addEventListener("cancel", exit);
    dialog.addEventListener("close", () => close(true));
    dialog.addEventListener("keydown", e => {
      if (e.key === "Escape") exit(e);
    });
    try {
      dialog.showModal();
    } catch {
      close(false);
    }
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
