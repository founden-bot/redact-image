// Builds dist/: one module for browsers, one for Node with sharp left outside it, and their types.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
for (const name of ["index", "node"]) await build({ entryPoints: [`src/${name}.ts`], outfile: `dist/${name}.js`, bundle: true, format: "esm", platform: name === "node" ? "node" : "browser", target: name === "node" ? "node20" : ["es2020", "safari15"], external: ["sharp"], legalComments: "none", logLevel: "warning" });
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
const small = await build({ entryPoints: ["dist/index.js"], minify: true, write: false, format: "esm" });
console.log(`dist/index.js ${(gzipSync(small.outputFiles[0].contents).length / 1024).toFixed(1)} KB, minified and gzipped`);
