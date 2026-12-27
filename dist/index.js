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

// src/index.ts
var page = () => typeof document !== "undefined";
function sheet(width, height) {
  return page() ? Object.assign(document.createElement("canvas"), { width, height }) : new OffscreenCanvas(width, height);
}
async function opened(blob) {
  if (!page()) return createImageBitmap(blob, { imageOrientation: "from-image" });
  const url = URL.createObjectURL(blob), image = new Image();
  try {
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new TypeError(`redact-image: this browser cannot open the picture${blob.type ? ` (${blob.type})` : ""}`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function drawn(canvas, type, quality) {
  return "convertToBlob" in canvas ? canvas.convertToBlob({ type, quality }) : new Promise((yes) => canvas.toBlob(yes, type, quality));
}
async function redactImage(source, areas, options = {}) {
  let from = source;
  if (typeof source === "string" || source instanceof URL) {
    const answer = await fetch(source);
    if (!answer.ok) throw new Error(`redact-image: ${source} answered ${answer.status}`);
    from = await answer.blob();
  }
  const blob = from instanceof Blob ? from : null, image = from instanceof Blob ? await opened(from) : from;
  const [width, height] = "naturalWidth" in image ? [image.naturalWidth || image.width, image.naturalHeight || image.height] : [image.width, image.height];
  if (!width || !height) throw new TypeError("redact-image: the picture has no size yet. Wait until it has loaded");
  const canvas = sheet(width, height), context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error(`redact-image: this browser has no room for a picture of ${width} by ${height} pixels`);
  const given = blob?.type ?? "", type = options.type ?? (/^image\/(jpeg|webp)$/.test(given) ? given : /^image\/hei[cf]/.test(given) ? "image/jpeg" : "image/png");
  if (type === "image/jpeg") {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
  }
  if (image instanceof ImageData) context.putImageData(image, 0, 0);
  else context.drawImage(image, 0, 0, width, height);
  if (blob && "close" in image) image.close();
  context.putImageData(redactPixels(context.getImageData(0, 0, width, height), areas, options), 0, 0);
  const made = await drawn(canvas, type, options.quality ?? 0.92);
  if (!made) throw new Error(`redact-image: this browser could not save a picture of ${width} by ${height} pixels`);
  const name = from instanceof File && from.name || "image", ending = made.type === "image/jpeg" ? "jpg" : made.type.slice(6);
  const same = ending === "jpg" ? /\.jpe?g$/i : new RegExp(`\\.${ending}$`, "i");
  return new File([made], same.test(name) ? name : `${name.replace(/\.[a-z0-9]{2,5}$/i, "")}.${ending}`, { type: made.type });
}
export {
  redactImage,
  redactPixels
};
