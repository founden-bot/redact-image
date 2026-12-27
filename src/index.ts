import { redactPixels, type Area, type RedactOptions } from "./pixels.js";
export { redactPixels, type Area, type Pixels, type RedactOptions } from "./pixels.js";

export type Source = Blob | string | URL | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap | ImageData;

export interface RedactImageOptions extends RedactOptions {
  /** The kind of file that comes out. Left out: JPEG stays JPEG, WebP stays WebP, a photo from an iPhone (HEIC) becomes JPEG, all else PNG. */
  type?: "image/png" | "image/jpeg" | "image/webp";
  /** 0 to 1, for JPEG and WebP. 0.92 when left out. */
  quality?: number;
}

type Canvas = HTMLCanvasElement | OffscreenCanvas;
const page = () => typeof document !== "undefined";

function sheet(width: number, height: number): Canvas {
  return page() ? Object.assign(document.createElement("canvas"), { width, height }) : new OffscreenCanvas(width, height);
}

async function opened(blob: Blob): Promise<HTMLImageElement | ImageBitmap> {
  if (!page()) return createImageBitmap(blob, { imageOrientation: "from-image" });
  const url = URL.createObjectURL(blob), image = new Image();
  try {
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new TypeError(`redact-image: this browser cannot open the picture${blob.type ? ` (${blob.type})` : ""}`);
  } finally { URL.revokeObjectURL(url); }
}

function drawn(canvas: Canvas, type: string, quality: number): Promise<Blob | null> {
  return "convertToBlob" in canvas ? canvas.convertToBlob({ type, quality }) : new Promise((yes) => canvas.toBlob(yes, type, quality));
}

/**
 * Covers parts of a picture and gives a new file: `await redactImage(file, [{ x: 40, y: 120, width: 300, height: 32 }])`.
 * The original is not changed. The new file holds pixels only: no place, no camera, no small preview of the original.
 */
export async function redactImage(source: Source, areas: Area | readonly Area[], options: RedactImageOptions = {}): Promise<File> {
  let from: Exclude<Source, string | URL> = source as Blob;
  if (typeof source === "string" || source instanceof URL) {
    const answer = await fetch(source);
    if (!answer.ok) throw new Error(`redact-image: ${source} answered ${answer.status}`);
    from = await answer.blob();
  }
  const blob = from instanceof Blob ? from : null, image = from instanceof Blob ? await opened(from) : from;
  const [width, height] = "naturalWidth" in image ? [image.naturalWidth || image.width, image.naturalHeight || image.height] : [image.width, image.height];
  if (!width || !height) throw new TypeError("redact-image: the picture has no size yet. Wait until it has loaded");
  const canvas = sheet(width, height), context = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | null;
  if (!context) throw new Error(`redact-image: this browser has no room for a picture of ${width} by ${height} pixels`);
  const given = blob?.type ?? "", type = options.type ?? (/^image\/(jpeg|webp)$/.test(given) ? given : /^image\/hei[cf]/.test(given) ? "image/jpeg" : "image/png");
  // JPEG has no transparency, and a canvas would turn it black.
  if (type === "image/jpeg") { context.fillStyle = "#fff"; context.fillRect(0, 0, width, height); }
  if (image instanceof ImageData) context.putImageData(image, 0, 0); else context.drawImage(image, 0, 0, width, height);
  if (blob && "close" in image) image.close();
  context.putImageData(redactPixels(context.getImageData(0, 0, width, height), areas, options), 0, 0);
  const made = await drawn(canvas, type, options.quality ?? 0.92);
  if (!made) throw new Error(`redact-image: this browser could not save a picture of ${width} by ${height} pixels`);
  // Safari cannot write WebP and answers with a PNG: the name follows what was really made.
  const name = (from instanceof File && from.name) || "image", ending = made.type === "image/jpeg" ? "jpg" : made.type.slice(6);
  const same = ending === "jpg" ? /\.jpe?g$/i : new RegExp(`\\.${ending}$`, "i");
  return new File([made], same.test(name) ? name : `${name.replace(/\.[a-z0-9]{2,5}$/i, "")}.${ending}`, { type: made.type });
}
