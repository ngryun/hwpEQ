import init, { HwpDocument } from './core/rhwp.js';
import bytes from './rhwp.wasm.gz';
let pending;
async function load() {
  const wasm = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  await init({ module_or_path: await new Response(wasm).arrayBuffer() });
  return HwpDocument;
}
export function ready() {
  return pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
}
