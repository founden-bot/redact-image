/**
 * Covers that hold nothing of what they hide.
 *
 * An ordinary mosaic or blur is worked out from the pixels under it, so a card number or a password can be worked back out
 * of it by trying every digit and comparing. Here the area is painted new. Only two colors are read from it, its background
 * and the color that stands out most, each rounded to 16 steps a channel. The rest is random numbers that are kept nowhere.
 */
export interface Area { x: number; y: number; width: number; height: number }

/** Pixels as `canvas.getImageData()` or `sharp().raw()` give them: 4 bytes each (RGBA), or 3 (RGB). */
export interface Pixels { data: Uint8Array | Uint8ClampedArray; width: number; height: number }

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

type Color = [number, number, number];

function box(area: Area, { width, height }: Pixels, { unit = "px", padding = 0 }: RedactOptions) {
  const across = unit === "ratio" ? width : 1, down = unit === "ratio" ? height : 1, numbers = [area?.x, area?.y, area?.width, area?.height];
  if (!numbers.every(Number.isFinite) || area.width <= 0 || area.height <= 0) throw new RangeError(`redact-image: an area needs x, y, width and height, got ${JSON.stringify(area)}`);
  // Outwards: a pixel that is touched is covered.
  const left = Math.max(0, Math.floor(area.x * across - padding)), top = Math.max(0, Math.floor(area.y * down - padding));
  const right = Math.min(width, Math.ceil((area.x + area.width) * across + padding)), bottom = Math.min(height, Math.ceil((area.y + area.height) * down + padding));
  // Nothing would be hidden, and nobody would know.
  if (right <= left || bottom <= top) throw new RangeError(`redact-image: ${JSON.stringify(area)} lies outside the picture of ${width} by ${height} pixels`);
  return { left, top, w: right - left, h: bottom - top };
}

/** The area's background, and the most common color that stands out from it. */
function twoColors(data: Pixels["data"], step: number, width: number, { left, top, w, h }: ReturnType<typeof box>): [Color, Color] {
  const counted = new Map<number, number>(), cols = Math.min(96, w), rows = Math.min(96, h);
  // Single pixels, not averages: an average would say how much ink the area holds.
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const i = ((top + Math.floor(((r + 0.5) * h) / rows)) * width + left + Math.floor(((c + 0.5) * w) / cols)) * step;
    const key = step === 4 && data[i + 3]! < 128 ? 0xfff : ((data[i]! >> 4) << 8) | ((data[i + 1]! >> 4) << 4) | (data[i + 2]! >> 4);
    counted.set(key, (counted.get(key) ?? 0) + 1);
  }
  const common = [...counted].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([key]): Color => [(key >> 8) * 17, ((key >> 4) & 15) * 17, (key & 15) * 17]);
  const ground = common[0]!, light = ground[0] + ground[1] + ground[2] > 384;
  const ink = common.find((color) => color.reduce((sum, v, c) => sum + Math.abs(v - ground[c]!), 0) > 150);
  return [ground, ink ?? (ground.map((v) => (light ? v * 0.8 : v + 50)) as Color)];
}

function random(count: number): Uint8Array {
  const bytes = new Uint8Array(count);
  for (let i = 0; i < count; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
  return bytes;
}

function paint(color = "#000000"): Color {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) throw new TypeError(`redact-image: color has to look like #1a2b3c, got ${color}`);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Color;
}

/** Covers parts of a picture's pixels, in place, and gives the same object back. */
export function redactPixels<T extends Pixels>(pixels: T, areas: Area | readonly Area[], options: RedactOptions = {}): T {
  const { data, width, height } = pixels, { style = "mosaic", cell } = options, step = data.length / (width * height);
  if (step !== 4 && step !== 3) throw new TypeError("redact-image: pixels need 4 bytes each (RGBA) or 3 (RGB)");
  if (style !== "mosaic" && style !== "blur" && style !== "solid") throw new TypeError(`redact-image: style is mosaic, blur or solid, got ${style}`);
  const solid = paint(options.color);
  // Every area is checked before the first one is painted: a picture is never half covered.
  const boxes = (Array.isArray(areas) ? areas : [areas]).map((area) => box(area, pixels, options));
  for (const at of boxes) {
    const { left, top, w, h } = at, size = Math.max(4, cell ?? Math.min(26, Math.max(6, Math.min(w, h) / 3)));
    const cols = Math.max(2, Math.round(w / size)), rows = Math.max(2, Math.round(h / size));
    const [ground, ink] = style === "solid" ? [solid, solid] : twoColors(data, step, width, at), mix = random((cols + 1) * (rows + 1));
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const gx = (x / w) * cols, gy = (y / h) * rows, c = Math.floor(gx), r = Math.floor(gy), one = r * (cols + 1) + c;
      let share = mix[one]!;
      if (style === "blur") {
        const ease = (t: number) => t * t * (3 - 2 * t), fx = ease(gx - c), fy = ease(gy - r), two = one + cols + 1;
        share = (mix[one]! * (1 - fx) + mix[one + 1]! * fx) * (1 - fy) + (mix[two]! * (1 - fx) + mix[two + 1]! * fx) * fy;
      }
      const i = ((top + y) * width + left + x) * step;
      for (let k = 0; k < 3; k += 1) data[i + k] = Math.round(ground[k]! + (ink[k]! - ground[k]!) * (share / 255) * 0.7);
      if (step === 4) data[i + 3] = 255;
    }
  }
  return pixels;
}
