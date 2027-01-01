# rhwp 0.9.3

The classic script `rhwp.min.js` bundles [@rhwp/core 0.9.3](https://www.npmjs.com/package/@rhwp/core/v/0.9.3)
by Edward Kim under the [MIT license](LICENSE). Keep the license and the upstream
[third-party notices](notices.zip) with the bundle.

Load the script on demand and call `const HwpDocument = await rhwp.ready()`.
The first call decompresses the embedded WebAssembly with `DecompressionStream`.
This also works from a local `file://` page without fetching a separate binary.
Call `doc.free()` after exporting each document.

## Rebuild

Run from the repository root in a POSIX shell with Node.js 24.14.0, npm, tar,
shasum and Info-ZIP. The build uses a temporary directory.

```sh
(
set -eu
out="$PWD/vendor/rhwp"
cd "$(mktemp -d)"
cp "$out/bundle-entry.mjs" .
npm pack @rhwp/core@0.9.3 --ignore-scripts
echo '6e4d77579599fedbe753af95303a3114b8e1126f20bb7aae6f2f891237334d8d  rhwp-core-0.9.3.tgz' | shasum -a 256 -c -
mkdir core
tar -xzf rhwp-core-0.9.3.tgz --strip-components=1 -C core
npm install --no-save --no-package-lock --ignore-scripts --no-audit --no-fund esbuild@0.27.0
node -e "const fs=require('node:fs');fs.writeFileSync('rhwp.wasm.gz', require('node:zlib').gzipSync(fs.readFileSync('core/rhwp_bg.wasm'),{level:9}))"
./node_modules/.bin/esbuild bundle-entry.mjs --bundle --loader:.gz=binary --target=es2020 \
  --define:import.meta.url=undefined --minify --format=iife --global-name=rhwp \
  --banner:js='/*! @rhwp/core v0.9.3 | Copyright (c) 2025-2026 Edward Kim | MIT license, see LICENSE */' \
  --outfile=rhwp.min.js
(cd core && find notices -type f | LC_ALL=C sort | TZ=UTC zip -qX ../notices.zip -@)
cp rhwp.min.js core/LICENSE notices.zip "$out/"
)
```
