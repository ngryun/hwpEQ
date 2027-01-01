# Printed worksheet text recognition

The app loads `ocr-data.js` only when the teacher chooses worksheet photo recognition.
It contains the non-SIMD LSTM JavaScript and WebAssembly from
[Tesseract.js Core 6.0.0](https://github.com/naptha/tesseract.js-core)
and Korean and English Tesseract trained data from
[naptha/tessdata](https://github.com/naptha/tessdata)
(`4.0.0_best_int`). See [Apache License 2.0](LICENSE).
The language-data npm packages declare MIT for their wrappers, which are not included.

The generated file embeds the JavaScript source as text and the gzip-compressed
WASM and trained data as base64, allowing local file use without a server.
No CDN, npm install or external API is needed to load the text engine.
The worksheet reader runs it inside a local Web Worker. The separate formula
recognition feature uses the application's on-demand model.

## Rebuild

In an empty directory, run the following, replacing the final path with the
path to this checkout. The script writes the generated files next to itself.

```sh
npm pack --ignore-scripts tesseract.js-core@6.0.0 @tesseract.js-data/kor@1.0.0 @tesseract.js-data/eng@1.0.0
for package in *.tgz; do
  mkdir -p "${package%.tgz}"
  tar xzf "$package" -C "${package%.tgz}" --strip-components=1
done
node /path/to/hwpEQ/vendor/page-ocr/build.cjs
```

SHA-256 of input archives

```
197b53b6bc42b7270c99b079e438992096d71a2b9b8237c6349491bd22fbd5a0  tesseract.js-core-6.0.0.tgz
c9bddf2e2f0a214ac7918f3f4a3caf45e09ce8674fe26662ae7787ac8927f7bb  tesseract.js-data-eng-1.0.0.tgz
406e73a4438bd304e6219d28ed6805388a6f504c41f73daed412311055440317  tesseract.js-data-kor-1.0.0.tgz
```
