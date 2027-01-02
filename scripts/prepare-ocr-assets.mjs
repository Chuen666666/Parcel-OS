import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const engineManifest = require.resolve("tesseract.js/package.json");
const engine = dirname(engineManifest);
const core = dirname(
  createRequire(engineManifest).resolve("tesseract.js-core/package.json"),
);
const target = new URL("../site/ocr-assets/", import.meta.url);
const assets = [
  [engine, "dist/tesseract.esm.min.js", "tesseract.esm.min.js"],
  [engine, "dist/tesseract.min.js.LICENSE.txt", "tesseract.min.js.LICENSE.txt"],
  [engine, "dist/worker.min.js", "worker.min.js"],
  [engine, "dist/worker.min.js.LICENSE.txt", "worker.min.js.LICENSE.txt"],
  [engine, "LICENSE.md", "LICENSE-Tesseract.txt"],
  [core, "LICENSE", "LICENSE-Tesseract-core.txt"],
];

for (const variant of ["lstm", "simd-lstm", "relaxedsimd-lstm"]) {
  const file = `tesseract-core-${variant}.wasm.js`;
  assets.push([core, file, file]);
}

for (const language of ["chi_tra", "eng"]) {
  const model = dirname(
    require.resolve(`@tesseract.js-data/${language}/package.json`),
  );
  const file = `${language}.traineddata.gz`;
  assets.push([model, `4.0.0_best_int/${file}`, file]);
}

await mkdir(target, { recursive: true });
await Promise.all(
  assets.map(([root, from, to]) =>
    copyFile(join(root, from), new URL(to, target)),
  ),
);
await writeFile(
  new URL("SOURCES.txt", target),
  [
    "Tesseract.js and browser worker: https://github.com/naptha/tesseract.js",
    "Tesseract.js-core WebAssembly loaders: https://github.com/naptha/tesseract.js-core",
    "Tesseract models (chi_tra and eng, 4.0.0_best_int): https://github.com/tesseract-ocr/tessdata_best",
    "Apache 2.0 license: LICENSE-Tesseract.txt and LICENSE-Tesseract-core.txt",
    "",
  ].join("\n"),
);
