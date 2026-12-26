// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import "./obsidian-dom";
import { PreviewManager, parseDriveLink } from "../src/preview";
import { IMAGE_HEIGHT, ImageSetting, readImageSize } from "../src/settings-data";

const http = vi.hoisted(() => vi.fn());
vi.mock("obsidian", () => ({ requestUrl: http }));

const id = "example_file-id89";
const link = `https://drive.google.com/file/d/${id}/view?usp=sharing&resourcekey=rKey_42`;
const demo = "https://drive-preview.invalid/demo";
const thumb = "https://lh3.googleusercontent.com/thumbnail=s220";
const urls = () => http.mock.calls.map(([options]) => options.url);
const metadata = (extra: object = {}) => ({
  status: 200, json: { mimeType: "image/jpeg", trashed: false, capabilities: { canDownload: true }, size: "8", ...extra }
});
const image = () => ({
  status: 200, headers: { "Content-Type": "image/png" }, arrayBuffer: new ArrayBuffer(8)
});
const eventLoop = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const observers = new Map<Element, (value: boolean) => void>();
class Observer {
  constructor(readonly callback: IntersectionObserverCallback) {}
  el?: Element;
  observe(el: Element) {
    this.el = el;
    observers.set(el, isIntersecting => this.callback(
      [{ isIntersecting, target: el } as IntersectionObserverEntry], this as unknown as IntersectionObserver
    ));
  }
  disconnect() { if (this.el) observers.delete(this.el); }
}

let manager: PreviewManager;
let connected = true;
const token = vi.fn(async (rejected?: string) => rejected ? "refreshed" : "temporary");
const create = vi.fn(() => "blob:test");
const revoke = vi.fn();
const decode = vi.fn(async () => {});
let hidden = false;
function show(el: Element, visible = true) { observers.get(el)!(visible); }
async function mount(url = link, unobserved = false, actions?: Parameters<PreviewManager["mount"]>[2]) {
  const el = document.body.appendChild(document.createElement("div"));
  const clean = manager.mount(el, url, actions);
  await Promise.resolve();
  if (!unobserved) show(el);
  return { el, clean };
}

beforeEach(() => {
  vi.clearAllMocks();
  http.mockReset();
  hidden = false;
  connected = true;
  vi.stubGlobal("IntersectionObserver", Observer);
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
  Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: decode });
  manager = new PreviewManager(token, () => connected);
});
afterEach(() => {
  manager.dispose();
  expect(observers.size).toBe(0);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("recognize only supported standalone Drive URLs", () => {
  it("accepts view, account-specific view, open, and the exact offline URL", () => {
    expect(parseDriveLink(link)).toEqual({ demo: false, id, resourceKey: "rKey_42" });
    expect(parseDriveLink(link.replace("/d/", "/u/0/d/"))).toMatchObject({ id });
    expect(parseDriveLink(`https://drive.google.com/open?id=${id}`)).toMatchObject({ id });
    expect(parseDriveLink(demo)).toEqual({ demo: true });
  });
  it.each([
    "https://drive.google.com.invalid", "https://drive.google.com@other.invalid",
    "https://other.invalid@drive.google.com", "https://drive.google.com:1234", "http://drive.google.com",
  ])("ignores foreign or ambiguous authority %s", async host => {
    const unsafe = link.replace("https://drive.google.com", host);
    expect(parseDriveLink(unsafe)).toBeNull();
    await mount(unsafe, true);
    expect(observers.size).toBe(0);
  });
  it.each([
    demo + "?id=x", link + "&id=a", link + "&resourcekey=zz", link + "%0Asecret",
    link.replace(id, "../" + id), link.replace("/view", "/edit"), "prefix " + link, "x".repeat(50000)
  ])("rejects invalid paths, keys and unsupported forms", bad => {
    expect(parseDriveLink(bad)).toBeNull();
  });
});

describe("private Drive media", () => {
  it("sends metadata preflight before the approved temporary thumbnail; releases on scroll", async () => {
    http.mockResolvedValueOnce(metadata({ thumbnailLink: thumb, size: "90000000", mimeType: "image/heic" }))
      .mockResolvedValueOnce(image());
    const { el, clean } = await mount();
    await eventLoop();
    expect(urls()).toEqual([expect.stringContaining(`/drive/v3/files/${id}?`), thumb.replace("220", "1280")]);
    expect(http.mock.calls[0][0].headers["X-Goog-Drive-Resource-Keys"]).toBe(id + "/rKey_42");
    expect(http.mock.calls[1][0].headers["X-Goog-Drive-Resource-Keys"]).toBeUndefined();
    expect(http.mock.calls[1][0].headers.Authorization).toEqual("Bearer temporary");
    expect(el.querySelector("img")?.src).toBe("blob:test");
    expect(el.textContent).toBe("");
    expect(el.querySelector("a")?.href).toContain("resourcekey=rKey_42");
    expect(el.querySelector("a")?.title).toBe("Open original in Google Drive");
    expect(el.querySelector("a")?.getAttribute("aria-label")).toBe("Open original in Google Drive");
    expect(el.querySelector("img")?.alt).toBe("Google Drive image preview");
    expect(el.outerHTML).not.toContain("googleusercontent");
    show(el, false);
    expect(revoke).toHaveBeenCalledOnce();
    expect(el.childNodes.length).toBe(0);
    clean();
    expect(revoke).toHaveBeenCalledOnce();
  });

  it.each([
    "https://usercontent.invalid/thumbnail", "https://lh3.googleusercontent.com@other.invalid/path",
    "https://lh3.googleusercontent.com.invalid/a", "https://untrusted.googleusercontent.com/a",
    "http://lh3.googleusercontent.com/a", "https://lh3.googleusercontent.com:8080/path",
  ])("does not send authorization to %s", async thumbnailLink => {
    http.mockResolvedValueOnce(metadata({ thumbnailLink })).mockResolvedValueOnce(image());
    await mount();
    await eventLoop();
    expect(urls()).toHaveLength(2);
    expect(urls().every(url => url.startsWith("https://www.googleapis.com/drive/v3/files/"))).toBe(true);
    expect(urls()[1]).toContain("alt=media");
  });

  it.each([401, 403, 404, 416, 503, "offline", "decode"])("uses bounded fallback on thumbnail failure %s", async failure => {
    http.mockResolvedValueOnce(metadata({ thumbnailLink: thumb }));
    if (failure === "offline") http.mockRejectedValueOnce(new Error("temporary failure"));
    else if (failure === "decode") {
      http.mockResolvedValueOnce(image());
      decode.mockRejectedValueOnce(new Error("damaged"));
    } else http.mockResolvedValueOnce({ status: failure });
    http.mockResolvedValueOnce(image());
    const { el } = await mount();
    await eventLoop();
    expect(token).toHaveBeenCalledOnce();
    expect(urls()[2]).toContain("alt=media");
    expect(http.mock.calls[2][0].headers.Range).toBe("bytes=0-8388607");
    expect(el.querySelector("img")).not.toBeNull();
  });

  it.each([
    { trashed: true }, { capabilities: {} }, { capabilities: { canDownload: false } },
    { mimeType: "image/svg+xml" }, { mimeType: "text/html" }, { mimeType: "application/pdf" },
    { size: "8388608" }, { size: undefined }, { size: -1 },
    { imageMediaMetadata: { width: 8000, height: 8000 } },
  ])("will not load a disallowed original", async extra => {
    http.mockResolvedValueOnce(metadata(extra));
    const { el } = await mount();
    await eventLoop();
    expect(http).toHaveBeenCalledOnce();
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector("button")?.textContent).toBe("Retry");
  });

  it("ignores incomplete range responses and markup masquerading as an image", async () => {
    http.mockResolvedValueOnce(metadata({ thumbnailLink: thumb }))
      .mockResolvedValueOnce({ ...image(), status: 206, headers: { "Content-Type": "image/png", "Content-Range": "bytes 0-7/99999" } })
      .mockResolvedValueOnce({ ...image(), headers: { "Content-Type": "image/svg+xml" } });
    await mount();
    await eventLoop();
    expect(create).not.toHaveBeenCalled();
  });

  it("refreshes a rejected grant once and will not loop on repeated 401", async () => {
    http.mockResolvedValue({ status: 401 });
    await mount();
    await eventLoop();
    expect(token.mock.calls).toEqual([[], ["temporary"]]);
    expect(http.mock.calls.map(([options]) => options.headers.Authorization)).toEqual(["Bearer temporary", "Bearer refreshed"]);
  });

  it("provides retry on a 403 and an offline error without forwarding sensitive errors", async () => {
    http.mockResolvedValueOnce({ status: 403 }).mockRejectedValueOnce(new Error("private-server-data"))
      .mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const { el } = await mount();
    await eventLoop();
    expect(el.textContent).toContain("Check your Google account and file permissions.");
    el.querySelector("button")!.click();
    await eventLoop();
    expect(el.outerHTML).not.toContain("private-server-data");
    el.querySelector("button")!.click();
    await eventLoop();
    expect(el.querySelector("img")).not.toBeNull();
  });
});

describe("visibility and cleanup", () => {
  it("limits concurrent operations to two and skips entries that left before dispatch", async () => {
    const release: Array<() => void> = [];
    let count = 0, peak = 0;
    http.mockImplementation(() => new Promise(resolve => {
      peak = Math.max(peak, ++count);
      release.push(() => { count--; resolve({ status: 403 }); });
    }));
    const rows = await Promise.all(Array.from({ length: 25 }, (_, n) => mount(link.replace(id, id + n), true)));
    expect(http).not.toHaveBeenCalled();
    for (const { el } of rows) show(el);
    await eventLoop();
    expect(http).toHaveBeenCalledTimes(2);
    for (const { el } of rows.slice(0, 22)) show(el, false);
    for (let n = 0; n < 5; n++) {
      release.shift()!();
      await eventLoop();
    }
    expect(http).toHaveBeenCalledTimes(5);
    expect(peak).toBe(2);
    expect(urls()[2]).toContain(id + "22?");
  });

  it("releases on page hide and refresh; will not send a request while signed out", async () => {
    connected = false;
    const { el } = await mount();
    await eventLoop();
    expect(token).not.toHaveBeenCalled();
    expect(el.textContent).toBe("Connect Google Drive in the plugin settings.");
    connected = true;
    http.mockImplementation(({ url }) => Promise.resolve(url.includes("alt=media") ? image() : metadata()));
    manager.refresh();
    await eventLoop();
    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(revoke).toHaveBeenCalledOnce();
    expect(el.childNodes.length).toBe(0);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await eventLoop();
    expect(el.querySelector("img")).not.toBeNull();
    connected = false;
    manager.refresh();
    expect(el.querySelector("img")).toBeNull();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it("discards a delayed response following disconnection", async () => {
    let respond!: (value: unknown) => void;
    http.mockResolvedValueOnce(metadata()).mockImplementationOnce(() => new Promise(resolve => { respond = resolve; }));
    const { el } = await mount();
    await eventLoop();
    connected = false;
    manager.refresh();
    respond(image());
    await eventLoop();
    expect(el.querySelector("img")).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("revokes in-progress decoded images on teardown", async () => {
    let finish!: () => void;
    decode.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const { el } = await mount();
    await eventLoop();
    manager.dispose();
    finish();
    await eventLoop();
    expect(el.childNodes.length).toBe(0);
    expect(revoke).toHaveBeenCalledOnce();
  });
});

describe("offline data boundaries", () => {
  it("draws the demo without authorization or HTTP and releases its drawing buffer", async () => {
    connected = false;
    const draw = vi.fn();
    const text = vi.fn<(label: string, x: number, y: number, width: number) => void>();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: draw, beginPath: draw, arc: draw, fill: draw, moveTo: draw,
      bezierCurveTo: draw, lineTo: draw, fillText: text,
    } as unknown as CanvasRenderingContext2D);
    try {
      const { el, clean } = await mount(demo);
      const card = el.querySelector("canvas");
      expect(card?.width).toBeGreaterThan(0);
      expect(card?.getAttribute("aria-label")).toBe("Offline demo of a morning activity log");
      expect(text.mock.calls.map(row => row[0])).toEqual([
        "OFFLINE DEMO", "Activity", "Receipt", "My morning",
        "09:00", "Organized ideas", "09:30", "Finished a draft", "10:00", "Walked to a café"
      ]);
      for (const [, x, y, width] of text.mock.calls) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(card!.height);
        expect(width).toBeGreaterThan(0);
        expect(x + width).toBeLessThanOrEqual(x < 308 ? 308 : card!.width);
      }
      expect(card?.closest("button")?.getAttribute("aria-label")).toBe("Zoom in on the offline demo");
      expect(draw).toHaveBeenCalled();
      expect(http).not.toHaveBeenCalled();
      expect(token).not.toHaveBeenCalled();
      clean();
      expect(card?.width).toBe(0);
    } finally {
      canvas.mockRestore();
    }
  });

  it("accepts a complete byte range and refreshes a rejected API request", async () => {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({
      ...image(), status: 206, headers: { "Content-Type": "image/jpeg", "Content-Range": "bytes 0-7/8" },
    });
    const { el } = await mount();
    await eventLoop();
    expect(token.mock.calls).toEqual([[], ["temporary"]]);
    expect(el.querySelector("img")).not.toBeNull();
  });

  it("checks actual response size even if metadata claims a smaller file", async () => {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce({
      ...image(), arrayBuffer: new ArrayBuffer(8 * 1024 * 1024),
    });
    await mount();
    await eventLoop();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("Live Preview source disclosure", () => {
  function controls() {
    return { ready: vi.fn<(value: boolean) => void>(), reveal: vi.fn<() => void>() };
  }

  it("reports only a decoded, mounted image and exposes a focusable button without a URL", async () => {
    let finish!: () => void;
    decode.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const actions = controls();
    const { el } = await mount(link, false, actions);
    await eventLoop();
    expect(el.querySelector("img")).toBeNull();
    expect(actions.ready).not.toHaveBeenCalled();
    actions.ready.mockImplementation(value => {
      expect(!!el.querySelector("img")).toBe(value);
    });
    finish();
    await eventLoop();
    const button = el.querySelector("button")!;
    expect(button.type).toBe("button");
    expect(button.title).toBe("Show image link");
    expect(button.getAttribute("aria-label")).toBe(button.title);
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(el.querySelector("a")).toBeNull();
    const picture = button.querySelector("img")!;
    picture.click();
    expect(actions.reveal).toHaveBeenCalledOnce();
    expect(actions.ready.mock.calls).toEqual([[true]]);
    expect(button.querySelector("img")).toBe(picture);
    expect(http).toHaveBeenCalledTimes(2);
    show(el, false);
    button.click();
    expect(actions.reveal).toHaveBeenCalledOnce();
    expect(actions.ready.mock.calls).toEqual([[true], [false]]);
    expect(revoke).toHaveBeenCalledOnce();
  });

  it("leaves source visible on failure, reports state changes once and recovers via retry", async () => {
    http.mockResolvedValueOnce({ status: 403 }).mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const actions = controls();
    const { el } = await mount(link, false, actions);
    await eventLoop();
    expect(actions.ready.mock.calls).toEqual([[false]]);
    expect(el.querySelector("button")?.textContent).toBe("Retry");
    el.querySelector("button")!.click();
    await eventLoop();
    expect(actions.ready.mock.calls).toEqual([[false], [true]]);
    expect(actions.reveal).not.toHaveBeenCalled();
    connected = false;
    manager.refresh();
    manager.refresh();
    expect(actions.ready.mock.calls).toEqual([[false], [true], [false]]);
    expect(el.querySelector("img")).toBeNull();
  });

  it("does not hide a failed image while decoding or after a decoder rejection", async () => {
    decode.mockRejectedValueOnce(new Error("bad image"));
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const actions = controls();
    const { el } = await mount(link, false, actions);
    await eventLoop();
    expect(actions.ready.mock.calls).toEqual([[false]]);
    expect(el.querySelector(".div-preview-reveal")).toBeNull();
    expect(el.querySelector("button")?.textContent).toBe("Retry");
  });

  it("does not dispatch after unmount or a late response", async () => {
    let resolve!: (result: unknown) => void;
    http.mockResolvedValueOnce(metadata()).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    const actions = controls();
    const { el, clean } = await mount(link, false, actions);
    await eventLoop();
    clean();
    resolve(image());
    await eventLoop();
    expect(el.childNodes).toHaveLength(0);
    expect(actions.ready).not.toHaveBeenCalled();
    expect(actions.reveal).not.toHaveBeenCalled();
  });

  it("routes a demo click to just that instance, without opening a zoom dialog", async () => {
    connected = false;
    const draw = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: draw, beginPath: draw, arc: draw, fill: draw, moveTo: draw,
      bezierCurveTo: draw, lineTo: draw, fillText: draw,
    } as unknown as CanvasRenderingContext2D);
    try {
      const a = controls(), b = controls();
      const first = await mount(demo, false, a);
      const second = await mount(demo, false, b);
      await eventLoop();
      expect(a.ready.mock.calls).toEqual([[true]]);
      expect(b.ready.mock.calls).toEqual([[true]]);
      const button = second.el.querySelector("button")!;
      expect(button.getAttribute("aria-label")).toBe("Show image link");
      button.querySelector("canvas")!.click();
      expect(a.reveal).not.toHaveBeenCalled();
      expect(b.reveal).toHaveBeenCalledOnce();
      expect(document.querySelector("dialog")).toBeNull();
      expect(http).not.toHaveBeenCalled();
      first.clean();
      second.clean();
      button.click();
      expect(b.reveal).toHaveBeenCalledOnce();
      expect(b.ready).toHaveBeenCalledOnce();
    } finally {
      canvas.mockRestore();
    }
  });
});

describe("noninteractive Bases cards", () => {
  async function cover(url = link) {
    const el = document.body.appendChild(document.createElement("div"));
    el.className = "div-bases-preview";
    const clean = manager.mountCover(el, url);
    await Promise.resolve();
    return { el, clean };
  }

  it("only renders the original image element, releases it on exit and leaves clicks to the card", async () => {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const { el, clean } = await cover();
    expect(token).not.toHaveBeenCalled();
    show(el);
    await eventLoop();
    expect(el.matches(".div-preview")).toBe(false);
    expect(el.querySelector(":scope > img.div-preview-image")).not.toBeNull();
    expect(el.querySelector("a,button,dialog")).toBeNull();
    const cardClick = vi.fn();
    el.addEventListener("click", cardClick);
    el.querySelector("img")!.click();
    expect(cardClick).toHaveBeenCalledOnce();
    show(el, false);
    expect(el.childNodes).toHaveLength(0);
    expect(revoke).toHaveBeenCalledOnce();
    clean();
    expect(el.classList.contains("div-bases-preview")).toBe(true);
  });

  it("reuses the notes' two-job queue and never loads a recycled card", async () => {
    let finish!: (value: unknown) => void;
    const gate = new Promise(resolve => { finish = resolve; });
    http.mockImplementation(() => gate);
    const a = await cover();
    const b = await cover();
    const c = await cover();
    show(a.el);
    await mount();
    show(b.el);
    show(c.el);
    await eventLoop();
    expect(http).toHaveBeenCalledTimes(2);
    b.clean();
    finish({ status: 403 });
    await eventLoop();
    expect(http).toHaveBeenCalledTimes(3);
    expect(b.el.childNodes).toHaveLength(0);
    expect(c.el.querySelector("button,a")).toBeNull();
    expect(c.el.textContent).not.toContain(id);
    expect(c.el.textContent).toBe("Preview unavailable");
  });

  it("does not turn a demo cover or a signed-out private cover into a button", async () => {
    connected = false;
    const draw = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: draw, beginPath: draw, arc: draw, fill: draw, moveTo: draw,
      bezierCurveTo: draw, lineTo: draw, fillText: draw,
    } as unknown as CanvasRenderingContext2D);
    try {
      const a = await cover(demo);
      const b = await cover();
      show(a.el);
      show(b.el);
      await eventLoop();
      const card = a.el.querySelector<HTMLCanvasElement>(":scope > canvas.div-preview-image")!;
      expect(card.width).toBeGreaterThan(0);
      expect(document.querySelector("a,button")).toBeNull();
      expect(b.el.textContent).toBe("Connect Google Drive");
      expect(token).not.toHaveBeenCalled();
      expect(http).not.toHaveBeenCalled();
      a.clean();
      expect(card.width).toBe(0);
    } finally {
      canvas.mockRestore();
    }
  });
});

describe("note zoom", () => {
  // jsdom does not implement the native <dialog> methods. Only simulate lifecycle here.
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value(this: HTMLDialogElement) {
        this.open = true;
        this.querySelector("button")?.focus();
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true, value(this: HTMLDialogElement) {
        this.open = false;
        this.dispatchEvent(new Event("close"));
      },
    });
  });

  it.each(["click", "Escape", "cancel"])("zooms in place, dismisses via %s and never toggles disclosure", async method => {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const actions = { ready: vi.fn(), reveal: vi.fn() };
    const { el } = await mount(link, false, actions);
    await eventLoop();
    const trigger = el.querySelector<HTMLButtonElement>("button.div-preview-magnify")!;
    const original = el.querySelector<HTMLButtonElement>(".div-preview-reveal")!;
    const picture = original.querySelector("img");
    expect(trigger.parentElement).toBe(original.parentElement);
    expect(trigger.getAttribute("aria-label")).toBe("Zoom in");
    trigger.focus();
    trigger.click();
    const modal = document.querySelector<HTMLDialogElement>("dialog.div-preview-zoom")!;
    expect(modal.open).toBe(true);
    expect(modal.getAttribute("aria-label")).toBe("Enlarged image");
    expect(modal.querySelector("button")?.getAttribute("aria-label")).toBe("Close image");
    expect(modal.querySelector("button")?.title).toBe("Close image");
    expect(modal.querySelector("img")?.src).toBe(picture?.src);
    expect(modal.querySelector("a")).toBeNull();
    modal.querySelector("img")!.click();
    expect(modal.open).toBe(true);
    if (method === "click") modal.querySelector("button")!.click();
    else if (method === "Escape") modal.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    else modal.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(modal.isConnected).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(el.querySelector("img")).toBe(picture);
    expect(http).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    expect(actions.ready.mock.calls).toEqual([[true]]);
    expect(actions.reveal).not.toHaveBeenCalled();
    picture!.click();
    expect(actions.reveal).toHaveBeenCalledOnce();
  });

  it.each(["hide", "disconnect", "dispose", "unmount"])("keeps Reading's original URL, dismisses and releases the blob on %s", async action => {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const { el, clean } = await mount();
    await eventLoop();
    const anchor = el.querySelector("a")!;
    const trigger = el.querySelector<HTMLButtonElement>(".div-preview-magnify")!;
    expect(anchor.parentElement).toBe(trigger.parentElement);
    expect(anchor.href).toContain(id);
    trigger.click();
    expect(document.querySelector("dialog")).not.toBeNull();
    if (action === "hide") {
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    } else if (action === "disconnect") {
      connected = false;
      manager.refresh();
    } else if (action === "dispose") manager.dispose();
    else clean();
    trigger.click();
    expect(document.querySelector("dialog")).toBeNull();
    expect(revoke).toHaveBeenCalledOnce();
  });

  it("enlarges Live Preview's demo independently of its link, with no extra Reading demo button", async () => {
    connected = false;
    const draw = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: draw, beginPath: draw, arc: draw, fill: draw, moveTo: draw, drawImage: draw,
      bezierCurveTo: draw, lineTo: draw, fillText: draw,
    } as unknown as CanvasRenderingContext2D);
    try {
      const actions = { ready: vi.fn(), reveal: vi.fn() };
      const live = await mount(demo, false, actions);
      const reading = await mount(demo);
      expect(reading.el.querySelectorAll("button")).toHaveLength(1);
      expect(live.el.querySelectorAll("button")).toHaveLength(2);
      const card = live.el.querySelector("canvas");
      live.el.querySelector<HTMLButtonElement>(".div-preview-magnify")!.click();
      document.querySelector("dialog canvas")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(document.querySelector("dialog")).not.toBeNull();
      document.querySelector<HTMLButtonElement>("dialog button")!.click();
      expect(document.querySelector("dialog")).toBeNull();
      expect(live.el.querySelector("canvas")).toBe(card);
      expect(actions.reveal).not.toHaveBeenCalled();
      reading.el.querySelector("button")!.click();
      expect(document.querySelector("dialog canvas")).not.toBeNull();
      reading.clean();
      expect(document.querySelector("dialog")).toBeNull();
      expect(http).not.toHaveBeenCalled();
    } finally {
      canvas.mockRestore();
    }
  });
});

describe("image size in notes", () => {
  const box = (el: HTMLElement) => ({
    max: el.style.getPropertyValue("--div-preview-max"),
    keep: el.style.getPropertyValue("--div-preview-box"),
    natural: el.classList.contains("div-preview-natural"),
  });
  /** A box that is back in the page, but still outside the view. */
  async function rebuilt(width: number) {
    const el = document.body.appendChild(document.createElement("div"));
    el.getBoundingClientRect = () => new DOMRect(0, 0, width, parseFloat(box(el).keep));
    const clean = manager.mount(el, link);
    await Promise.resolve();
    return { el, clean };
  }
  async function loaded(height: number, width = 600) {
    http.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(image());
    const view = await mount();
    view.el.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
    await eventLoop();
    expect(view.el.querySelector("img")).not.toBeNull();
    return view;
  }

  it.each([["small", 196, false], ["medium", 400, true], ["large", 720, true]] as const)(
    "limits a %s image to %i px and to the note's width", async (size, height, natural) => {
      expect(IMAGE_HEIGHT[size]).toBe(height);
      manager.setSize(size);
      const { el } = await loaded(300);
      expect(box(el)).toMatchObject({ max: `${height}px`, natural });
      const css = readFileSync("src/preview.css", "utf8");
      expect(css).toMatch(/\.div-preview \.div-preview-image \{[^}]*max-width: 100%;[^}]*max-height: var\(--div-preview-max, 196px\);/);
    });

  it("starts at Small, and changes open images at once without loading them again", async () => {
    const { el } = await loaded(300);
    const picture = el.querySelector("img");
    expect(box(el)).toMatchObject({ max: "196px", natural: false });
    manager.setSize("large");
    expect(box(el)).toMatchObject({ max: "720px", natural: true });
    manager.setSize("medium");
    expect(box(el)).toMatchObject({ max: "400px", natural: true });
    manager.setSize("small");
    expect(box(el)).toMatchObject({ max: "196px", natural: false });
    expect(el.querySelector("img")).toBe(picture);
    expect(http).toHaveBeenCalledTimes(2);
  });

  it.each(["medium", "large"] as const)("keeps a %s box at the same height after it scrolls away", async size => {
    manager.setSize(size);
    const { el, clean } = await loaded(389);
    // The picture sets the height while it is on screen.
    expect(box(el).keep).toBe("0px");
    show(el, false);
    expect(el.childElementCount).toBe(0);
    expect(box(el).keep).toBe("389px");
    // The editor can also rebuild the box from scratch on the way back.
    clean();
    expect(manager.estimatedHeight(link, 600)).toBe(389);
    expect(box((await rebuilt(600)).el).keep).toBe("389px");
    manager.setSize("small");
    expect(manager.estimatedHeight(link, 600)).toBe(212);
  });

  it("keeps a height for each pane when the same photo is open at two widths", async () => {
    manager.setSize("large");
    const wide = await loaded(736, 960);
    const narrow = await loaded(266, 334);
    show(wide.el, false);
    show(narrow.el, false);
    expect([box(wide.el).keep, box(narrow.el).keep]).toEqual(["736px", "266px"]);
    // Drawing one pane again must not pick up the other pane's height.
    manager.refresh();
    expect([box(wide.el).keep, box(narrow.el).keep]).toEqual(["736px", "266px"]);
    wide.clean();
    narrow.clean();
    expect(box((await rebuilt(960)).el).keep).toBe("736px");
    expect(box((await rebuilt(334)).el).keep).toBe("266px");
    expect([960, 334].map(width => manager.estimatedHeight(link, width))).toEqual([736, 266]);
    // Nothing is known about a third width yet.
    expect(box((await rebuilt(500)).el).keep).toBe("212px");
    expect(manager.estimatedHeight(link, 500)).toBe(736);
  });

  it("leaves Bases covers alone", async () => {
    connected = false;
    const host = document.body.appendChild(document.createElement("div"));
    const clean = manager.mountCover(host, link);
    await Promise.resolve();
    show(host);
    const before = host.outerHTML;
    for (const size of ["medium", "large", "small"] as const) {
      manager.setSize(size);
      expect(host.outerHTML).toBe(before);
    }
    clean();
  });

  it.each([undefined, null, [], "large", 3, {}, { imageSize: "huge" }, { imageSize: null }, { imageSize: ["large"] }])(
    "uses Small for missing or damaged data %#", data => { expect(readImageSize(data)).toBe("small"); });

  it("saves only the size, and still starts when the file cannot be read", async () => {
    const saveData = vi.fn(async () => {});
    const apply = vi.fn();
    const setting = new ImageSetting({ loadData: async () => ({ imageSize: "medium", other: "kept out" }), saveData }, apply);
    await setting.load();
    expect(apply.mock.calls).toEqual([["medium"]]);
    await setting.set("large");
    expect(apply.mock.calls).toEqual([["medium"], ["large"]]);
    expect(saveData.mock.calls).toEqual([[{ imageSize: "large" }]]);
    const damaged = new ImageSetting({ loadData: async () => { throw new SyntaxError("Unexpected token"); }, saveData }, apply);
    await damaged.load();
    expect(damaged.size).toBe("small");
  });
});
