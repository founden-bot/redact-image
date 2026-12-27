import { type Area, type RedactOptions } from "./pixels.js";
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
export declare function redactImage(source: string | URL | Uint8Array | ArrayBuffer, areas: Area | readonly Area[], options?: RedactFileOptions): Promise<Buffer>;
