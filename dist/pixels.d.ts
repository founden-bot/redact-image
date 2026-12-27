/**
 * Covers that hold nothing of what they hide.
 *
 * An ordinary mosaic or blur is worked out from the pixels under it, so a card number or a password can be worked back out
 * of it by trying every digit and comparing. Here the area is painted new. Only two colors are read from it, its background
 * and the color that stands out most, each rounded to 16 steps a channel. The rest is random numbers that are kept nowhere.
 */
export interface Area {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** Pixels as `canvas.getImageData()` or `sharp().raw()` give them: 4 bytes each (RGBA), or 3 (RGB). */
export interface Pixels {
    data: Uint8Array | Uint8ClampedArray;
    width: number;
    height: number;
}
export interface RedactOptions {
    /** `mosaic` (the default) and `blur` are painted new, `solid` is one color. Nothing can be read back from any of them. */
    style?: "mosaic" | "blur" | "solid";
    /** The color of a `solid` cover, as `#rrggbb`. Black when left out. */
    color?: string;
    /** What the numbers of an area mean: pixels of the picture (the default), or parts of its width and height from 0 to 1. */
    unit?: "px" | "ratio";
    /** Pixels added around every area. Use a few when the areas come from text recognition. */
    padding?: number;
    /** The size of the squares, in pixels. Left out, it follows the size of the area. */
    cell?: number;
}
/** Covers parts of a picture's pixels, in place, and gives the same object back. */
export declare function redactPixels<T extends Pixels>(pixels: T, areas: Area | readonly Area[], options?: RedactOptions): T;
