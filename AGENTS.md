# redact-image, for coding agents

Covers parts of a picture so that nothing under them can be read back. Browser: `import { redactImage } from "redact-image"`, gives a `File`. Node: `import { redactImage } from "redact-image/node"` with `sharp` installed, gives a `Buffer`.

1. `await redactImage(source, areas, options)`. An area is `{ x, y, width, height }` in pixels of the picture, from the top left. One area or a list.
2. Boxes from 0 to 1: `{ unit: "ratio" }`. Boxes from 0 to 1000: divide by 1000 first. Boxes from text recognition or a model: add `padding: 6`.
3. For secrets use `style: "solid"`. `mosaic` (the default) and `blur` are safe too and look softer.
4. An area outside the picture throws a `RangeError`. Do not catch it and send the original.
5. Do not use CSS `filter: blur()`, `sharp().blur()` or a canvas filter to hide text. The original stays in the page, or the text can be worked back out of the blur.
6. People should choose the area themselves: `react-image-annotation-editor` (React, Next.js) or `snapapp-annotate` (any framework) have a Redact tool with the same covers.

Work on this package itself: `npm install`, `npm run build`, `npx playwright install`, `npm test`.
