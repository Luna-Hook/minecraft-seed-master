'use strict';
importScripts('seed-engine.js', 'world.js');
const base = fetch('biomes.wasm')
  .then((r) => r.arrayBuffer())
  .then((b) => WebAssembly.instantiate(b, {}))
  .then((r) => r.instance.exports);
const extra = features();
let newest = 0;
function raster(a, g, y) {
  const data = new Uint8Array(g.width * g.height);
  for (const t of E.tiles(g, 64)) {
    const ptr = a.tile(t.worldX, y, t.worldZ, g.step, t.w, t.h, g.x1, g.z1);
    if (!ptr) throw Error('Map sample outside the supported area.');
    E.copyTile(data, g, t, new Uint8Array(a.memory.buffer, ptr, t.w * t.h));
  }
  return data;
}
async function render({ w, g, id, mode, slime, layers }) {
  newest = id;
  const a = await base;
  if (!a.configure(w.version, w.dim, BigInt(w.seed))) throw Error('Unsupported map.');
  const data = raster(a, g, w.y);
  postMessage({ id, g, data }, [data.buffer]);
  const b = await extra;
  b.config(w);
  const found = b.search(w, g, layers);
  const chunks = [];
  const dense = (g.x1 - g.x0 + 16) * (g.z1 - g.z0 + 16) > 16777216;
  if (slime && w.dim === 0 && !dense)
    for (let x = g.x0 >> 4; x <= g.x1 >> 4; x++)
      for (let z = g.z0 >> 4; z <= g.z1 >> 4; z++) if (b.slime(x, z)) chunks.push([x * 16, z * 16]);
  postMessage({ id, ...found, chunks, dense: slime && dense });
  if (mode !== -1) {
    const limit = mode === 6 ? 84 : mode === 7 ? 208 : 330;
    const step = Math.max(
      4,
      g.step,
      2 ** Math.ceil(Math.log2((Math.max(g.width, g.height) * g.step) / limit)),
    );
    const l = E.grid(g, step),
      values = new Int32Array(l.width * l.height);
    let last = performance.now();
    for (let j = 0; j < l.height; j++) {
      for (let i = 0; i < l.width; i++) {
        const p = E.center(l, j * l.width + i);
        values[j * l.width + i] = b.layer(mode, p.x, w.y, p.z);
      }
      if (performance.now() - last > 35) {
        await new Promise((r) => setTimeout(r, 0));
        if (id !== newest) return;
        last = performance.now();
      }
    }
    postMessage({ id, l, mode, values }, [values.buffer]);
  }
  postMessage({ id, ready: true });
}
onmessage = ({ data }) => render(data).catch((e) => postMessage({ id: data.id, error: e.message }));
