import { type Area, type RedactOptions } from "./pixels.js";
export { redactPixels, type Area, type Pixels, type RedactOptions } from "./pixels.js";
export type Source = Blob | string | URL | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap | ImageData;
export interface RedactImageOptions extends RedactOptions {
    /** The kind of file that comes out. Left out: JPEG stays JPEG, WebP stays WebP, a photo from an iPhone (HEIC) becomes JPEG, all else PNG. */
    type?: "image/png" | "image/jpeg" | "image/webp";
    /** 0 to 1, for JPEG and WebP. 0.92 when left out. */
    quality?: number;
}
/**
 * Covers parts of a picture and gives a new file: `await redactImage(file, [{ x: 40, y: 120, width: 300, height: 32 }])`.
 * The original is not changed. The new file holds pixels only: no place, no camera, no small preview of the original.
 */
export declare function redactImage(source: Source, areas: Area | readonly Area[], options?: RedactImageOptions): Promise<File>;
