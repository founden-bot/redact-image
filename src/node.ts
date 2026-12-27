import sharp from "sharp";
import { redactPixels, type Area, type RedactOptions } from "./pixels.js";
export { redactPixels, type Area, type Pixels, type RedactOptions } from "./pixels.js";

export interface RedactFileOptions extends RedactOptions {
  /** The kind of file that comes out. Left out: JPEG, WebP and AVIF stay what they are, all else becomes PNG. */
  format?: "png" | "jpeg" | "webp" | "avif";
  /** 1 to 100, for JPEG, WebP and AVIF. 92 when left out. */
  quality?: number;
}

/**
 * Covers parts of a picture on a server: `await redactImage("invoice.png", { x: 40, y: 120, width: 300, height: 32 })`.
 * Takes a path or the file's bytes and gives the bytes of a new file, without the place, the camera or the small preview of
 * the original. A photo that is stored on its side is turned upright first: areas count from the top left as people see it.
 */
export async function redactImage(source: string | URL | Uint8Array | ArrayBuffer, areas: Area | readonly Area[], options: RedactFileOptions = {}): Promise<Buffer> {
  const input = source instanceof URL ? (await import("node:url")).fileURLToPath(source) : source instanceof ArrayBuffer ? Buffer.from(source) : source;
  const { format: given, pages = 1 } = await sharp(input).metadata();
  // Only the first picture of an animation would be covered.
  if (pages > 1) throw new TypeError(`redact-image: this file holds ${pages} pictures (an animation or pages). Give them one at a time`);
  const { data, info } = await sharp(input).rotate().toColourspace("srgb").ensureAlpha().raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
  redactPixels({ data, width: info.width, height: info.height }, areas, options);
  const format = options.format ?? (given === "jpeg" || given === "webp" ? given : given === "heif" ? "avif" : "png"), quality = options.quality ?? 92;
  const made = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  return (format === "png" ? made.png() : format === "jpeg" ? made.flatten({ background: "#fff" }).jpeg({ quality }) : made[format]({ quality })).toBuffer();
}
