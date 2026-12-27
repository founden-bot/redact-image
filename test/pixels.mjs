// The pixel function alone: node test/pixels.mjs
import assert from "node:assert/strict";
import { redactPixels } from "../dist/index.js";

const W = 200, H = 80, area = { x: 20, y: 20, width: 140, height: 40 };
const picture = (inside, step = 4) => { const data = new Uint8ClampedArray(W * H * step).fill(255); for (let y = 20; y < 60; y += 1) for (let x = 20; x < 160; x += 1) if (inside(x, y)) data.set([20, 30, 40], (y * W + x) * step); return { data, width: W, height: H }; };
const real = crypto.getRandomValues.bind(crypto), dice = (work) => { let n = 7; crypto.getRandomValues = (a) => { for (let i = 0; i < a.length; i += 1) { n = (n * 1103515245 + 12345) & 0x7fffffff; a[i] = n >> 16; } return a; }; try { return work(); } finally { crypto.getRandomValues = real; } };
const test = (name, work) => { work(); console.log("  ok  ", name); };

// With the same dice, two pictures that differ only under the cover have to come out the same, byte for byte: then the cover says nothing of what is there.
for (const style of ["mosaic", "blur", "solid"]) test(`${style}: what is under the cover makes no difference to the result`, () => {
  const texts = [(x) => x % 7 < 2, (x, y) => (x * 3 + y) % 11 < 3, (x, y) => x > 90 && y % 5 < 2, (x) => x < 60 && x % 3 === 0].map((inside) => Buffer.from(dice(() => redactPixels(picture(inside), area, { style })).data));
  for (const other of texts.slice(1)) assert.ok(texts[0].equals(other));
});
test("only the area changes, and all of it", () => { const before = picture((x) => x % 7 < 2), after = redactPixels(picture((x) => x % 7 < 2), area, { style: "solid", color: "#ff0000" });
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = (y * W + x) * 4, inside = x >= 20 && x < 160 && y >= 20 && y < 60; assert.deepEqual([...after.data.slice(i, i + 4)], inside ? [255, 0, 0, 255] : [...before.data.slice(i, i + 4)]); } });
test("a new cover every time", () => assert.notDeepEqual(redactPixels(picture((x) => x % 7 < 2), area).data, redactPixels(picture((x) => x % 7 < 2), area).data));
test("parts of pixels are covered outwards, padding is added, the edge is kept", () => { const { data } = redactPixels(picture(() => false), { x: 10.6, y: 0.2, width: 5, height: 5 }, { style: "solid", padding: 2 }); const dark = [...Array(W * H).keys()].filter((i) => data[i * 4] === 0).map((i) => [i % W, Math.floor(i / W)]); assert.deepEqual([Math.min(...dark.map((d) => d[0])), Math.max(...dark.map((d) => d[0])), Math.min(...dark.map((d) => d[1])), Math.max(...dark.map((d) => d[1]))], [8, 17, 0, 7]); });
test("parts of the size instead of pixels", () => { const { data } = redactPixels(picture(() => false), { x: 0.5, y: 0, width: 0.5, height: 1 }, { style: "solid", unit: "ratio" }); assert.equal(data[99 * 4], 255); assert.equal(data[100 * 4], 0); });
test("RGB pixels, and more than 65,536 squares", () => { const p = redactPixels(picture((x) => x % 7 < 2, 3), area); assert.equal(p.data.length, W * H * 3); redactPixels({ data: new Uint8Array(1600 * 1600 * 4), width: 1600, height: 1600 }, { x: 0, y: 0, width: 1600, height: 1600 }, { cell: 4 }); });
test("a mistake stops it before anything is painted", () => { for (const bad of [{ x: 500, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: 0, height: 10 }, { x: NaN, y: 0, width: 5, height: 5 }, { x: 1, y: 1 }]) { const p = picture(() => false); assert.throws(() => redactPixels(p, [area, bad], { style: "solid" }), RangeError); assert.ok(p.data.every((v) => v === 255)); }
  assert.throws(() => redactPixels(picture(() => false), area, { style: "pixelate" }), TypeError); assert.throws(() => redactPixels(picture(() => false), area, { color: "red" }), TypeError); assert.throws(() => redactPixels({ data: new Uint8Array(10), width: 9, height: 9 }, area), TypeError); });
test("no areas: nothing changes", () => assert.deepEqual(redactPixels(picture((x) => x % 7 < 2), []).data, picture((x) => x % 7 < 2).data));
