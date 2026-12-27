// src/node.ts
import sharp from "sharp";

// src/pixels.ts
function box(area, { width, height }, { unit = "px", padding = 0 }) {
  const across = unit === "ratio" ? width : 1, down = unit === "ratio" ? height : 1, numbers = [area?.x, area?.y, area?.width, area?.height];
  if (!numbers.every(Number.isFinite) || area.width <= 0 || area.height <= 0) throw new RangeError(`redact-image: an area needs x, y, width and height, got ${JSON.stringify(area)}`);
  const left = Math.max(0, Math.floor(area.x * across - padding)), top = Math.max(0, Math.floor(area.y * down - padding));
  const right = Math.min(width, Math.ceil((area.x + area.width) * across + padding)), bottom = Math.min(height, Math.ceil((area.y + area.height) * down + padding));
  if (right <= left || bottom <= top) throw new RangeError(`redact-image: ${JSON.stringify(area)} lies outside the picture of ${width} by ${height} pixels`);
  return { left, top, w: right - left, h: bottom - top };
}
function twoColors(data, step, width, { left, top, w, h }) {
  const counted = /* @__PURE__ */ new Map(), cols = Math.min(96, w), rows = Math.min(96, h);
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const i = ((top + Math.floor((r + 0.5) * h / rows)) * width + left + Math.floor((c + 0.5) * w / cols)) * step;
    const key = step === 4 && data[i + 3] < 128 ? 4095 : data[i] >> 4 << 8 | data[i + 1] >> 4 << 4 | data[i + 2] >> 4;
    counted.set(key, (counted.get(key) ?? 0) + 1);
  }
  const common = [...counted].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([key]) => [(key >> 8) * 17, (key >> 4 & 15) * 17, (key & 15) * 17]);
  const ground = common[0], light = ground[0] + ground[1] + ground[2] > 384;
  const ink = common.find((color) => color.reduce((sum, v, c) => sum + Math.abs(v - ground[c]), 0) > 150);
  return [ground, ink ?? ground.map((v) => light ? v * 0.8 : v + 50)];
}
function random(count) {
  const bytes = new Uint8Array(count);
  for (let i = 0; i < count; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
  return bytes;
}
function paint(color = "#000000") {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) throw new TypeError(`redact-image: color has to look like #1a2b3c, got ${color}`);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function redactPixels(pixels, areas, options = {}) {
  const { data, width, height } = pixels, { style = "mosaic", cell } = options, step = data.length / (width * height);
  if (step !== 4 && step !== 3) throw new TypeError("redact-image: pixels need 4 bytes each (RGBA) or 3 (RGB)");
  if (style !== "mosaic" && style !== "blur" && style !== "solid") throw new TypeError(`redact-image: style is mosaic, blur or solid, got ${style}`);
  const solid = paint(options.color);
  const boxes = (Array.isArray(areas) ? areas : [areas]).map((area) => box(area, pixels, options));
  for (const at of boxes) {
    const { left, top, w, h } = at, size = Math.max(4, cell ?? Math.min(26, Math.max(6, Math.min(w, h) / 3)));
    const cols = Math.max(2, Math.round(w / size)), rows = Math.max(2, Math.round(h / size));
    const [ground, ink] = style === "solid" ? [solid, solid] : twoColors(data, step, width, at), mix = random((cols + 1) * (rows + 1));
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const gx = x / w * cols, gy = y / h * rows, c = Math.floor(gx), r = Math.floor(gy), one = r * (cols + 1) + c;
      let share = mix[one];
      if (style === "blur") {
        const ease = (t) => t * t * (3 - 2 * t), fx = ease(gx - c), fy = ease(gy - r), two = one + cols + 1;
        share = (mix[one] * (1 - fx) + mix[one + 1] * fx) * (1 - fy) + (mix[two] * (1 - fx) + mix[two + 1] * fx) * fy;
      }
      const i = ((top + y) * width + left + x) * step;
      for (let k = 0; k < 3; k += 1) data[i + k] = Math.round(ground[k] + (ink[k] - ground[k]) * (share / 255) * 0.7);
      if (step === 4) data[i + 3] = 255;
    }
  }
  return pixels;
}

// src/node.ts
async function redactImage(source, areas, options = {}) {
  const input = source instanceof URL ? (await import("node:url")).fileURLToPath(source) : source instanceof ArrayBuffer ? Buffer.from(source) : source;
  const { format: given, pages = 1 } = await sharp(input).metadata();
  if (pages > 1) throw new TypeError(`redact-image: this file holds ${pages} pictures (an animation or pages). Give them one at a time`);
  const { data, info } = await sharp(input).rotate().toColourspace("srgb").ensureAlpha().raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
  redactPixels({ data, width: info.width, height: info.height }, areas, options);
  const format = options.format ?? (given === "jpeg" || given === "webp" ? given : given === "heif" ? "avif" : "png"), quality = options.quality ?? 92;
  const made = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  return (format === "png" ? made.png() : format === "jpeg" ? made.flatten({ background: "#fff" }).jpeg({ quality }) : made[format]({ quality })).toBuffer();
}
export {
  redactImage,
  redactPixels
};
