# redact-image

Redact part of an image in JavaScript, in the browser or in Node. Give it a picture and the areas to hide, and get a new file back.

![A payment page before and after: the card number under a mosaic, the IBAN under a blur, the API key under a black box](https://raw.githubusercontent.com/founden-bot/redact-image/main/docs/before-after.png)

```sh
npm install redact-image
```

```js
import { redactImage } from "redact-image";

const safe = await redactImage(file, [{ x: 330, y: 250, width: 360, height: 48 }]);
upload(safe); // a File with the same name
```

- **Nothing can be read back.** An ordinary blur or mosaic is worked out from the text under it, so [a small script gets the text out again](https://snapapp.im/blog/read-back-a-pixelated-card-number?utm_source=redact-image): 60 of 60 card numbers from under a blur, in PNG pictures. Here the area is painted new from random numbers.
- **The new file is only pixels.** No GPS place, no camera, and not the small preview of the original that a JPEG can carry.
- **It stops instead of hiding nothing.** An area outside the picture, a size of zero or an animation is an error, never a file that looks finished.
- 2.2 KB gzipped, no dependencies, TypeScript types. Tested in Chromium, Firefox and WebKit, in web workers, and in Node.

## In Node

Uses [sharp](https://sharp.pixelplumbing.com), which you install beside it.

```sh
npm install redact-image sharp
```

```js
import { redactImage } from "redact-image/node";
import { writeFile } from "node:fs/promises";

const safe = await redactImage("invoice.png", { x: 330, y: 250, width: 360, height: 48 });
await writeFile("invoice-safe.png", safe);
```

It takes a path, a file URL or the bytes of a file, and gives a `Buffer`. A photo stored on its side is turned upright first, so areas count from the top left as people see it.

## Before a screenshot goes to an AI model

Many models give boxes as parts of the picture, from 0 to 1. Pass them on with `unit: "ratio"`, and add a few pixels of padding, since such boxes are often a little tight:

```js
const safe = await redactImage(screenshot, boxes, { unit: "ratio", padding: 6, style: "solid" });
```

To find API keys, passwords and card numbers in a screenshot by itself, see [hide-secrets-in-screenshots](https://github.com/founden-bot/hide-secrets-in-screenshots).

## With pixels you already have

`redactPixels` works on RGBA or RGB bytes, in place, anywhere JavaScript runs:

```js
import { redactPixels } from "redact-image";

const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
context.putImageData(redactPixels(pixels, { x: 40, y: 40, width: 200, height: 30 }), 0, 0);
```

## Let people choose what to hide

This package has no buttons. When your users should drag over the part to hide, use an editor with the same covers: [react-image-annotation-editor](https://snapapp.im/annotate/react?utm_source=redact-image) for React and Next.js, or [SnapApp Annotate](https://snapapp.im/annotate?utm_source=redact-image) for Vue, Angular, Svelte and plain JavaScript. We make both. They are free with a small mark in the editor.

## Options

| Option | Default | |
| --- | --- | --- |
| `style` | `"mosaic"` | `"mosaic"`, `"blur"` or `"solid"` |
| `color` | `"#000000"` | The color of a solid cover |
| `unit` | `"px"` | `"ratio"` for areas from 0 to 1 |
| `padding` | `0` | Pixels added around every area |
| `cell` | by the area | Size of the squares, in pixels |
| `type` | as the original | Browser: `"image/png"`, `"image/jpeg"`, `"image/webp"` |
| `format` | as the original | Node: `"png"`, `"jpeg"`, `"webp"`, `"avif"` |
| `quality` | `0.92`, Node `92` | For everything but PNG |

In the browser the picture can be a `File`, a `Blob`, an address, an `<img>`, a canvas, an `ImageBitmap` or `ImageData`.

## What a cover still tells

How long the hidden text is, and two colors: the background's, and the one that stands out from it, each rounded. A solid cover tells only the length. The test in `test/pixels.mjs` hides different texts with the same random numbers and expects the same result, byte for byte.

It hides the areas you name and does not look for private details itself. Look at the picture before you send it.

MIT, by [SnapApp](https://snapapp.im?utm_source=redact-image).
## Partner & Creator Program (30% Commission, 60-Day Cookie)

Recommend SnapApp in a blog post, YouTube walkthrough, newsletter, or team guide and earn **30% on every website purchase** (60-day cookie, instant self-serve link, $25 minimum payout) across SnapApp Pro, Mac Team Packs (up to $89.70 per 25-Mac pack), Store Pictures, and SnapApp Annotate SDK (up to $447 per Enterprise license).

- Join in 30 seconds: https://snapapp.im/creators
- Jan 1 to Jan 15, 2027 New Year Offer: **35% off SnapApp Pro Lifetime ($12.99, code `SNAPAPP2027`)** at https://snapapp.im/pricing and **35% off Mac Team Packs (code `SNAPAPP2027TEAM`)** at https://snapapp.im/teams
