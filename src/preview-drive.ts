import { requestUrl, type RequestUrlResponse } from "obsidian";

export type DriveReference =
  | { demo: true }
  | { demo: false; id: string; resourceKey: string };

const FILE_ID = /^[a-zA-Z0-9_-]{10,256}$/;
const MAX_BYTES = 8 * 1024 * 1024;
const API = "https://www.googleapis.com/drive/v3/files/";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);
// Ask Drive for a browser-compatible thumbnail even if the source is e.g. HEIC.
const THUMBNAIL_ONLY = new Set(["image/heic", "image/heif", "image/tiff", "image/bmp"]);

export function parseDriveLink(link: string): DriveReference | null {
  if (link === "https://drive-preview.invalid/demo") return { demo: true };
  if (link.length > 4096 || /[\s\\]/.test(link)) return null;
  // Reject ASCII controls before URL parsing can normalize them.
  for (let i = 0; i < link.length; i++) {
    const code = link.charCodeAt(i);
    if (code < 32 || code === 127) return null;
  }
  const path = /^https:\/\/drive\.google\.com\/(?:file\/(?:u\/\d{1,3}\/)?d\/([a-zA-Z0-9_-]+)\/view|open)\/?(?:[?#].*)?$/.exec(link);
  if (!path) return null;
  const params = new URL(link).searchParams;
  const ids = params.getAll("id");
  const keys = params.getAll("resourcekey");
  if (ids.length !== (path[1] ? 0 : 1) || keys.length > 1) return null;
  const id = path[1] ?? ids[0];
  const resourceKey = keys[0] ?? "";
  if (!id || !FILE_ID.test(id) || !/^[a-zA-Z0-9_-]{0,256}$/.test(resourceKey)) return null;
  return { demo: false, id, resourceKey };
}

export class PreviewError extends Error {}

function requireActive(active: () => boolean): void {
  if (!active()) throw new PreviewError("Preview canceled.");
}

function thumbnailUrl(candidate: unknown): string | null {
  if (typeof candidate !== "string" || candidate.length > 8192 ||
      !/^https:\/\/lh\d{1,2}\.googleusercontent\.com\/[^\s\\#]+$/.test(candidate)) return null;
  const url = new URL(candidate);
  // Drive normally issues a small '=s220' preview. Do not alter signed query parameters.
  url.pathname = url.pathname.replace(/=s\d{1,5}$/, "=s1280");
  return url.href;
}

function imageBlob(response: RequestUrlResponse): Blob | null {
  if (response.status !== 200 && response.status !== 206) return null;
  const type = Object.entries(response.headers)
    .find(([key]) => key.toLowerCase() === "content-type")?.[1]?.split(";")[0]?.trim().toLowerCase();
  const bytes = response.arrayBuffer;
  if (!type || !IMAGE_TYPES.has(type) || !bytes.byteLength || bytes.byteLength >= MAX_BYTES) return null;
  if (response.status === 206) {
    const range = Object.entries(response.headers)
      .find(([key]) => key.toLowerCase() === "content-range")?.[1];
    if (range !== `bytes 0-${bytes.byteLength - 1}/${bytes.byteLength}`) return null;
  }
  return new Blob([bytes], { type });
}

interface Metadata {
  mimeType?: unknown;
  trashed?: unknown;
  capabilities?: { canDownload?: unknown };
  size?: unknown;
  thumbnailLink?: unknown;
  imageMediaMetadata?: { width?: number; height?: number };
}

export async function fetchPreview(
  ref: Extract<DriveReference, { demo: false }>,
  token: (rejected?: string) => Promise<string>,
  active: () => boolean,
  display: (blob: Blob) => Promise<boolean>,
): Promise<void> {
  let retried = false;
  let access = await token();
  const file = API + ref.id;
  async function get(url: string, media = false): Promise<RequestUrlResponse> {
    for (;;) {
      requireActive(active);
      const headers: Record<string, string> = { Authorization: `Bearer ${access}`, "Cache-Control": "no-store" };
      if (ref.resourceKey && url.startsWith(API)) {
        headers["X-Goog-Drive-Resource-Keys"] = `${ref.id}/${ref.resourceKey}`;
      }
      if (media) headers.Range = `bytes=0-${MAX_BYTES - 1}`;
      const response = await requestUrl({ url, method: "GET", headers, throw: false });
      requireActive(active);
      // Short-lived thumbnail URLs fail independently of the Drive grant.
      if (!url.startsWith(API)) return response;
      if (response.status !== 401) {
        if (response.status === 403) throw new PreviewError("Access denied. Check your Google account and file permissions.");
        return response;
      }
      if (retried) throw new PreviewError("Your Google session expired. Reconnect Google Drive.");
      retried = true;
      access = await token(access);
    }
  }

  const response = await get(file + "?supportsAllDrives=true&fields=mimeType,trashed,size,capabilities(canDownload),thumbnailLink,imageMediaMetadata(width,height)");
  if (response.status === 404) throw new PreviewError("The image is missing or this account lacks access.");
  if (response.status !== 200) throw new PreviewError("Couldn’t load image details.");
  const metadata = response.json as Metadata;
  const type = metadata?.mimeType;
  if (metadata?.trashed !== false || metadata?.capabilities?.canDownload !== true) {
    throw new PreviewError("The file is in the trash or downloads are disabled.");
  }
  if (typeof type !== "string" || !(IMAGE_TYPES.has(type) || THUMBNAIL_ONLY.has(type))) {
    throw new PreviewError("This file type has no image preview.");
  }
  const thumb = thumbnailUrl(metadata.thumbnailLink);
  if (thumb) {
    try {
      const blob = imageBlob(await get(thumb, true));
      if (blob && await display(blob)) return;
    } catch {
      // A stale thumbnail or a rejected range request must not block a safe original.
    }
    requireActive(active);
  }
  const size = Number(metadata.size);
  const dimensions = metadata.imageMediaMetadata;
  const pixels = (dimensions?.width ?? 0) * (dimensions?.height ?? 0);
  if (!IMAGE_TYPES.has(type) || !Number.isSafeInteger(size) || size <= 0 || size >= MAX_BYTES ||
      pixels > 16_000_000) {
    throw new PreviewError("No thumbnail available. Open the link above to view the original.");
  }
  const blob = imageBlob(await get(file + "?alt=media&supportsAllDrives=true", true));
  if (!blob || !await display(blob)) throw new PreviewError("Couldn’t display this image.");
}
