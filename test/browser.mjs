// The browser side, in the three engines, in a page and in a worker: node test/browser.mjs [chromium|firefox|webkit ...]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as playwright from "playwright";
import sharp from "sharp";

const kit = readFileSync(new URL("../dist/index.js", import.meta.url), "utf8"), svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#fff"/><text x="40" y="110" font-size="40">4111 1111 1111 1111</text></svg>';
// A photo stored on its side, with a camera's name in it, as a phone makes one.
const photo = (await sharp(Buffer.from(svg)).rotate(-90).withExif({ IFD0: { Make: "CAMERA-NAME" } }).withMetadata({ orientation: 6 }).jpeg({ quality: 100 }).toBuffer()).toString("base64");
const files = { "/": ["text/html", "<!doctype html><title>t</title>"], "/kit.js": ["text/javascript", kit], "/a.svg": ["image/svg+xml", svg], "/photo.jpg": ["image/jpeg", Buffer.from(photo, "base64")], "/worker.js": ["text/javascript", `import { redactImage } from "/kit.js"; onmessage = async ({ data: [file, areas, options] }) => { try { postMessage({ file: await redactImage(file, areas, options) }); } catch (error) { postMessage({ error: String(error) }); } };`] };
let failed = 0;

async function engine(name) {
  const browser = await playwright[name].launch(), lines = [], page = await browser.newPage(), wrong = []; page.on("pageerror", (e) => wrong.push(String(e)));
  await page.route("http://localhost/**", (route) => { const file = files[new URL(route.request().url()).pathname]; return file ? route.fulfill({ contentType: file[0], body: file[1] }) : route.fulfill({ status: 404, body: "" }); });
  await page.goto("http://localhost/");
  await page.evaluate(async () => {
    window.kit = await import("/kit.js");
    window.get = async (path, name) => { const blob = await (await fetch(path)).blob(); return new File([blob], name, { type: blob.type }); };
    window.look = async (file, x, y) => { const image = new Image(); image.src = URL.createObjectURL(file); await image.decode(); const c = document.createElement("canvas"); c.width = image.naturalWidth; c.height = image.naturalHeight; const k = c.getContext("2d"); k.drawImage(image, 0, 0); return { name: file.name, type: file.type, isFile: file instanceof File, size: [c.width, c.height], pixel: [...k.getImageData(x, y, 1, 1).data], camera: (await file.text()).includes("CAMERA-NAME") }; };
  });
  const test = async (title, work) => { try { await work(); assert.deepEqual(wrong, []); lines.push(`  ok   ${title}`); } catch (error) { failed += 1; lines.push(`  FAIL ${title}\n       ${String(error.message ?? error).split("\n").slice(0, 9).join("\n       ")}`); } };
  const near = (pixel, wanted) => assert.ok(pixel.slice(0, 3).every((v, i) => Math.abs(v - wanted[i]) < 14), `${pixel} is not near ${wanted}`);

  await test("a phone's photo: a File with its name, upright, without the camera, covered where people see it", async () => {
    const [covered, corner] = await page.evaluate(async () => { const file = await window.get("/photo.jpg", "IMG_2041.JPG"), made = await window.kit.redactImage(file, { x: 0, y: 0, width: 50, height: 50 }, { style: "solid" }); return [await window.look(made, 20, 20), await window.look(made, 580, 20)]; });
    assert.deepEqual([covered.name, covered.type, covered.isFile, covered.size, covered.camera], ["IMG_2041.JPG", "image/jpeg", true, [600, 200], false]); near(covered.pixel, [0, 0, 0]); near(corner.pixel, [255, 255, 255]);
  });
  await test("the same in a worker, where there is no page", async () => {
    const [covered, corner] = await page.evaluate(async () => { const worker = new Worker("/worker.js", { type: "module" }), file = await window.get("/photo.jpg", "IMG_2041.JPG"); worker.postMessage([file, [{ x: 0, y: 0, width: 50, height: 50 }], { style: "solid" }]); const { file: made, error } = await new Promise((yes) => { worker.onmessage = (e) => yes(e.data); }); if (error) throw new Error(error); return [await window.look(made, 20, 20), await window.look(made, 580, 20)]; });
    assert.deepEqual([covered.name, covered.type, covered.size, covered.camera], ["IMG_2041.JPG", "image/jpeg", [600, 200], false]); near(covered.pixel, [0, 0, 0]); near(corner.pixel, [255, 255, 255]);
  });
  await test("an address, an <img>, a canvas, an ImageBitmap and ImageData", async () => {
    const all = await page.evaluate(async () => { const image = new Image(); image.src = "/a.svg"; await image.decode(); const c = document.createElement("canvas"); c.width = 600; c.height = 200; const k = c.getContext("2d"); k.drawImage(image, 0, 0); const bitmap = await createImageBitmap(c), out = []; for (const source of ["/a.svg", image, c, bitmap, k.getImageData(0, 0, 600, 200)]) out.push(await window.look(await window.kit.redactImage(source, { x: 0.05, y: 0.3, width: 0.8, height: 0.4 }, { style: "solid", color: "#0000ff", unit: "ratio" }), 100, 100)); return [...out, bitmap.width]; });
    assert.equal(all.pop(), 600, "the caller's bitmap was closed"); for (const one of all) { assert.deepEqual([one.name, one.type, one.size], ["image.png", "image/png", [600, 200]]); near(one.pixel, [0, 0, 255]); }
  });
  await test("the name follows the kind that was really made", async () => {
    const [webp, jpeg, plan] = await page.evaluate(async () => { const file = await window.get("/a.svg", "plan.v2.svg"), area = { x: 5, y: 5, width: 50, height: 50 }; return [await window.look(await window.kit.redactImage(file, area, { type: "image/webp" }), 1, 1), await window.look(await window.kit.redactImage(file, area, { type: "image/jpeg" }), 1, 1), await window.look(await window.kit.redactImage(file, area), 1, 1)]; });
    assert.equal(webp.name, webp.type === "image/webp" ? "plan.v2.webp" : "plan.v2.png"); assert.equal(jpeg.name, "plan.v2.jpg"); assert.equal(plan.name, "plan.v2.png");
  });
  await test("mosaic and blur have more than one color, and none of the text is left", async () => {
    const kinds = await page.evaluate(async () => { const out = []; for (const style of ["mosaic", "blur"]) { const made = await createImageBitmap(await window.kit.redactImage("/a.svg", { x: 30, y: 60, width: 500, height: 80 }, { style })), c = document.createElement("canvas"); c.width = 600; c.height = 200; const k = c.getContext("2d"); k.drawImage(made, 0, 0); const { data } = k.getImageData(30, 60, 500, 80); let dark = 0; const seen = new Set(); for (let i = 0; i < data.length; i += 4) { seen.add(data[i]); if (data[i] < 60) dark += 1; } out.push([seen.size, dark]); } return out; });
    for (const [colors, dark] of kinds) { assert.ok(colors > 5); assert.equal(dark, 0); }
  });
  await test("mistakes are errors with a reason", async () => {
    const said = await page.evaluate(async () => { const why = async (...a) => window.kit.redactImage(...a).then(() => "nothing", (e) => e.message); return [await why("/a.svg", { x: 900, y: 0, width: 10, height: 10 }), await why(new File(["no picture"], "a.png", { type: "image/png" }), []), await why("/missing.png", []), await why(new Image(), [])]; });
    assert.match(said[0], /outside the picture of 600 by 200/); assert.match(said[1], /cannot open the picture \(image\/png\)/); assert.match(said[2], /answered 404/); assert.match(said[3], /no size yet/);
  });
  console.log(`${name}\n${lines.join("\n")}`); await browser.close();
}
const wanted = process.argv.slice(2);
await Promise.all(["chromium", "firefox", "webkit"].filter((name) => !wanted.length || wanted.includes(name)).map(engine));
console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
