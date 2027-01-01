# Three.js r180

`three.min.js` is the browser bundle for the falling petals. It exposes the selected
Three.js exports on `window.THREE` when the app opens directly from disk.
Keep the upstream MIT [license](LICENSE) with the bundle.

To rebuild from the repository root with Node.js and npm, run the following
in a POSIX shell. Pinning the template literal transform keeps shader text
escaped inside the generated JavaScript.

```sh
(
set -e
out="$PWD/vendor/three"
cd "$(mktemp -d)"
npm install --registry=https://registry.npmjs.org --no-save --no-package-lock \
  --ignore-scripts --no-audit --no-fund three@0.180.0 esbuild@0.27.0
printf '%s\n' 'export { REVISION, WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Mesh, DoubleSide, CanvasTexture, SRGBColorSpace, Vector3, Color, Matrix4, Quaternion, Euler } from "three";' > entry.js
./node_modules/.bin/esbuild entry.js --bundle --minify --target=es2020 --supported:template-literal=false \
  --format=iife --global-name=THREE --legal-comments=none \
  --banner:js='/*! Three.js r180 | MIT | see LICENSE */' --outfile=three.min.js
cp three.min.js node_modules/three/LICENSE "$out/"
)
```
