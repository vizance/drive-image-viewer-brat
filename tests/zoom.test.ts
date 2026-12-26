// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./obsidian-dom";
import { PreviewManager } from "../src/preview";

const http = vi.hoisted(() => vi.fn());
vi.mock("obsidian", () => ({ requestUrl: http }));

const link = "https://drive.google.com/file/d/example_file-id89/view";
const thumb = "https://lh3.googleusercontent.com/thumbnail=s220";
const sized = (edge: number) => thumb.replace("s220", "s" + edge);
const metadata = (extra: object = {}) => ({
  status: 200, json: { mimeType: "image/jpeg", trashed: false, capabilities: { canDownload: true }, size: "8", thumbnailLink: thumb, ...extra },
});
const image = (extra: object = {}) => ({
  status: 200, headers: { "Content-Type": "image/png" }, arrayBuffer: new ArrayBuffer(8), ...extra,
});
const urls = () => http.mock.calls.map(([options]) => (options as { url: string }).url);
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

let manager: PreviewManager;
let connected = true;
let count = 0;
const create = vi.fn((_blob: Blob) => "blob:" + ++count);
const revoke = vi.fn();
const decode = vi.fn(async function (this: HTMLImageElement) {});

class Observer {
  constructor(readonly callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  disconnect() {}
}
/** A loaded photo with its magnifier. */
async function photo(first: object[] = [metadata(), image()]) {
  for (const response of first) http.mockResolvedValueOnce(response);
  const el = document.body.appendChild(document.createElement("div"));
  manager.mount(el, link, { ready: vi.fn(), reveal: vi.fn() });
  await settle();
  const trigger = el.querySelector<HTMLButtonElement>(".div-preview-magnify")!;
  return { el, trigger, picture: el.querySelector("img")! };
}
const dialog = () => document.querySelector<HTMLDialogElement>("dialog.div-preview-zoom");
const area = () => dialog()!.querySelector<HTMLElement>(".div-zoom-area")!;
const shown = () => area().querySelector("img")!;
const place = () => {
  const read = (name: string) => parseFloat(area().style.getPropertyValue("--div-zoom-" + name) || (name === "scale" ? "1" : "0"));
  return { scale: read("scale"), x: read("x"), y: read("y") };
};
/** An 800 × 600 image in a 1000 × 800 view. jsdom has no layout of its own. */
function layout() {
  const box = area();
  Object.defineProperties(box, { clientWidth: { value: 1000 }, clientHeight: { value: 800 } });
  box.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
}
function pointer(type: string, clientX: number, clientY: number, pointerId = 1, target: Element = shown()) {
  // This jsdom has no PointerEvent. The handlers only read these mouse fields and the ID.
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
  target.dispatchEvent(Object.assign(event, { pointerId }));
}
function tap(x: number, y: number) {
  pointer("pointerdown", x, y);
  pointer("pointerup", x, y);
  shown().dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y }));
}
/** The image point under a screen point, as an offset from the image's centre at 1×. */
const under = (x: number, y: number) => {
  const at = place();
  return [(x - 500 - at.x) / at.scale, (y - 400 - at.y) / at.scale];
};

beforeEach(() => {
  vi.clearAllMocks();
  http.mockReset();
  decode.mockReset().mockResolvedValue(undefined);
  connected = true;
  count = 0;
  vi.stubGlobal("IntersectionObserver", Observer);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
  Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: decode });
  Object.defineProperty(HTMLImageElement.prototype, "offsetWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLImageElement.prototype, "offsetHeight", { configurable: true, get: () => 600 });
  // jsdom does not implement the native <dialog> methods. Only simulate lifecycle here.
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
  manager = new PreviewManager(async () => "temporary", () => connected);
});
afterEach(() => {
  manager.dispose();
  expect(dialog()).toBeNull();
  // Every object URL that was made is released exactly once.
  expect(revoke.mock.calls.map(([url]) => url as string).sort()).toEqual(create.mock.results.map(r => r.value as string).sort());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("a sharper image", () => {
  it("shows the preview at once, then swaps in a 2560 px copy and keeps the zoom and position", async () => {
    const { trigger, picture } = await photo();
    let answer!: (value: object) => void;
    http.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    trigger.click();
    layout();
    expect(shown().src).toBe(picture.src);
    await settle();
    expect(urls()[1]).toBe(sized(1280));
    expect(urls()[2]).toBe(sized(2560));
    tap(700, 500);
    tap(700, 500);
    const before = place();
    expect(before.scale).toBe(2.5);

    let decoded!: () => void;
    decode.mockReturnValueOnce(new Promise<void>(resolve => { decoded = resolve; }));
    answer(image());
    await settle();
    expect(shown().src).toBe("blob:1");
    decoded();
    await settle();
    expect(shown().src).toBe("blob:2");
    expect(area().querySelectorAll("img")).toHaveLength(1);
    expect(place()).toEqual(before);
    // The note keeps its own, smaller image.
    expect(picture.isConnected).toBe(true);
    expect(picture.src).toBe("blob:1");
    expect(http).toHaveBeenCalledTimes(3);
  });

  it("asks under the same rules as the preview: same host, bearer header and 8 MB range", async () => {
    const { trigger } = await photo();
    http.mockResolvedValueOnce(image());
    trigger.click();
    await settle();
    const [preview, sharp] = [http.mock.calls[1][0], http.mock.calls[2][0]] as { headers: object }[];
    expect(sharp).toEqual({ ...preview, url: sized(2560) });
    expect(sharp.headers).toMatchObject({ Range: `bytes=0-${8 * 1024 * 1024 - 1}` });
  });

  it("gets a new address once when the first one has expired", async () => {
    const { trigger } = await photo();
    const renewed = "https://lh5.googleusercontent.com/renewed=s220";
    http.mockResolvedValueOnce({ status: 403, headers: {} })
      .mockResolvedValueOnce(metadata({ thumbnailLink: renewed })).mockResolvedValueOnce(image());
    trigger.click();
    await settle();
    expect(urls().slice(2)).toEqual([sized(2560), urls()[0], renewed.replace("s220", "s2560")]);
    expect(shown().src).toBe("blob:2");
  });

  it.each([
    ["a network failure", () => http.mockRejectedValue(new Error("offline"))],
    ["an unsupported type", () => http.mockResolvedValue(image({ headers: { "Content-Type": "text/html" } }))],
    ["8 MB or more", () => http.mockResolvedValue(image({ arrayBuffer: { byteLength: 8 * 1024 * 1024 } }))],
    ["an error status", () => http.mockResolvedValue({ status: 500, headers: {}, json: {} })],
    ["a renewed address on another host", () => http.mockResolvedValueOnce({ status: 404, headers: {} })
      .mockResolvedValueOnce(metadata({ thumbnailLink: "https://lh3.googleusercontent.com.invalid/x=s220" }))],
    ["undecodable bytes", () => { http.mockResolvedValue(image()); decode.mockRejectedValue(new Error("bad image")); }],
  ])("keeps the preview and shows no error after %s", async (_name, fail) => {
    const { trigger, picture } = await photo();
    fail();
    trigger.click();
    await settle();
    expect(shown().src).toBe(picture.src);
    expect(dialog()!.textContent).toBe("");
    expect(urls().every(url => /^https:\/\/(www\.googleapis\.com|lh3\.googleusercontent\.com)\//.test(url))).toBe(true);
  });

  it("does not ask again when the original file is already on screen", async () => {
    const { trigger } = await photo([metadata({ thumbnailLink: undefined }), image()]);
    trigger.click();
    await settle();
    expect(http).toHaveBeenCalledTimes(2);
  });

  it("discards a response that arrives after closing", async () => {
    const { trigger } = await photo();
    let answer!: (value: object) => void;
    http.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    trigger.click();
    await settle();
    dialog()!.querySelector("button")!.click();
    answer(image());
    await settle();
    expect(create).toHaveBeenCalledOnce();
    expect(http).toHaveBeenCalledTimes(3);
  });

  it("releases the late image when the view closes while it decodes", async () => {
    const { trigger } = await photo();
    http.mockResolvedValueOnce(image());
    let decoded!: () => void;
    decode.mockReturnValueOnce(new Promise<void>(resolve => { decoded = resolve; }));
    trigger.click();
    await settle();
    expect(create).toHaveBeenCalledTimes(2);
    dialog()!.querySelector("button")!.click();
    // Released at the moment of closing, and not a second time when the decoder gives up.
    expect(revoke.mock.calls).toEqual([["blob:2"]]);
    expect(decode.mock.contexts.at(-1)!.hasAttribute("src")).toBe(false);
    decoded();
    await settle();
    expect(revoke.mock.calls).toEqual([["blob:2"]]);
    expect(dialog()).toBeNull();
  });

  it("releases a decoding image at once when the note goes away", async () => {
    const { trigger } = await photo();
    http.mockResolvedValueOnce(image());
    let fail!: (error: Error) => void;
    decode.mockReturnValueOnce(new Promise<void>((_resolve, reject) => { fail = reject; }));
    trigger.click();
    await settle();
    manager.dispose();
    expect(revoke.mock.calls.map(([url]) => url as string).sort()).toEqual(["blob:1", "blob:2"]);
    fail(new Error("aborted"));
    await settle();
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});

describe("the two-job limit", () => {
  /** Requests that wait for the test. `peak` is the most that were open together. */
  function hold() {
    const waiting: (() => void)[] = [];
    let open = 0;
    const seen = { peak: 0, next: () => waiting.shift()!() };
    http.mockImplementation(({ url }: { url: string }) => new Promise(resolve => {
      seen.peak = Math.max(seen.peak, ++open);
      waiting.push(() => { open--; resolve(url.includes("fields=") ? metadata() : image()); });
    }));
    return seen;
  }

  it("runs at most two jobs when zoom opens and closes 8 times, and never starts the closed ones", async () => {
    const { trigger } = await photo();
    const jobs = hold();
    for (let n = 0; n < 8; n++) {
      trigger.click();
      await settle();
      dialog()!.querySelector("button")!.click();
    }
    expect(jobs.peak).toBe(2);
    expect(http).toHaveBeenCalledTimes(4);
    trigger.click();
    await settle();
    // Closed views keep their place until their request has really ended.
    expect(http).toHaveBeenCalledTimes(4);
    jobs.next();
    await settle();
    expect(http).toHaveBeenCalledTimes(5);
    jobs.next();
    jobs.next();
    await settle();
    expect(http).toHaveBeenCalledTimes(5);
    expect(jobs.peak).toBe(2);
    expect(shown().src).toBe("blob:2");
  });

  it("shares the limit with previews and goes before the ones that wait", async () => {
    const { trigger } = await photo();
    const jobs = hold();
    const ids = ["waiting_file-01", "waiting_file-02", "waiting_file-03"];
    for (const id of ids) {
      manager.mount(document.body.appendChild(document.createElement("div")), link.replace("example_file-id89", id));
    }
    await settle();
    expect(http).toHaveBeenCalledTimes(4);
    trigger.click();
    await settle();
    expect(http).toHaveBeenCalledTimes(4);
    // The first preview takes three steps: details, then the picture, then its place is free.
    jobs.next();
    await settle();
    expect(urls()[4]).toBe(sized(1280));
    jobs.next();
    jobs.next();
    await settle();
    const after = urls().slice(5);
    expect(after).toContain(sized(2560));
    expect(after.some(url => url.includes(ids[2]))).toBe(false);
    expect(jobs.peak).toBe(2);
  });
});

describe("inspecting", () => {
  beforeEach(async () => {
    const { trigger } = await photo([metadata({ thumbnailLink: undefined }), image()]);
    trigger.focus();
    trigger.click();
    layout();
  });

  it("zooms with the wheel around the cursor, between 1 and 6 times", () => {
    const wheel = (deltaY: number) => {
      const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY, clientX: 600, clientY: 450 });
      shown().dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };
    // Large enough to overflow in both directions, so the edges do not move the point.
    wheel(-400);
    const point = under(600, 450);
    wheel(-100);
    expect(place().scale).toBeGreaterThan(2.5);
    expect(under(600, 450)[0]).toBeCloseTo(point[0], 6);
    expect(under(600, 450)[1]).toBeCloseTo(point[1], 6);
    wheel(-9000);
    expect(place().scale).toBe(6);
    wheel(9000);
    expect(place()).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("zooms with two fingers around the point between them", () => {
    pointer("pointerdown", 450, 400, 1);
    pointer("pointerdown", 650, 400, 2);
    const point = under(550, 400);
    pointer("pointermove", 350, 400, 1);
    pointer("pointermove", 750, 400, 2);
    expect(place().scale).toBeCloseTo(2, 6);
    expect(under(550, 400)[0]).toBeCloseTo(point[0], 6);
    pointer("pointermove", 540, 400, 1);
    pointer("pointermove", 560, 400, 2);
    expect(place().scale).toBe(1);
    pointer("pointerup", 540, 400, 1);
    pointer("pointerup", 560, 400, 2);
    // Lifting the fingers is neither a tap nor a click outside the image.
    tap(500, 400);
    expect(place().scale).toBe(1);
  });

  it("toggles between 1 and 2.5 times on a double tap, around that point", () => {
    tap(600, 450);
    expect(place().scale).toBe(1);
    tap(600, 450);
    expect(place().scale).toBe(2.5);
    expect(under(600, 450)).toEqual([100, 50]);
    tap(600, 450);
    tap(600, 450);
    expect(place()).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("pans with a drag and stops at the image's edges", () => {
    const drag = (dx: number, dy: number) => {
      pointer("pointerdown", 500, 400);
      pointer("pointermove", 500 + dx, 400 + dy);
      pointer("pointerup", 500 + dx, 400 + dy);
    };
    drag(200, 100);
    expect(place()).toEqual({ scale: 1, x: 0, y: 0 });
    tap(500, 400);
    tap(500, 400);
    drag(200, -100);
    expect(place()).toEqual({ scale: 2.5, x: 200, y: -100 });
    // 800 × 2.5 is 2000 wide in a view of 1000, and 600 × 2.5 is 1500 high in a view of 800.
    drag(5000, -5000);
    expect(place()).toEqual({ scale: 2.5, x: 500, y: -350 });
  });

  it("stays open on a single tap", () => {
    tap(500, 400);
    expect(dialog()!.open).toBe(true);
    expect(place().scale).toBe(1);
  });

  it.each(["button", "outside", "Escape"])("closes and returns focus: %s", method => {
    const trigger = document.querySelector(".div-preview-magnify");
    if (method === "button") {
      const button = dialog()!.querySelector("button")!;
      expect([button.title, button.getAttribute("aria-label")]).toEqual(["Close image", "Close image"]);
      button.click();
    } else if (method === "Escape") {
      shown().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    } else {
      pointer("pointerdown", 5, 5, 1, area());
      pointer("pointerup", 5, 5, 1, area());
      area().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("does not close when a drag ends outside the image", () => {
    pointer("pointerdown", 500, 400);
    pointer("pointermove", 5, 5);
    pointer("pointerup", 5, 5, 1, area());
    area().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(dialog()).not.toBeNull();
  });

  it("keeps every gesture away from the note behind it", () => {
    const heard = vi.fn();
    const types = ["click", "pointerdown", "pointermove", "pointerup", "wheel", "keydown"];
    for (const type of types) document.body.addEventListener(type, heard);
    tap(500, 400);
    pointer("pointermove", 510, 400);
    shown().dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 10 }));
    shown().dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    for (const type of types) document.body.removeEventListener(type, heard);
    expect(heard).not.toHaveBeenCalled();
  });
});
