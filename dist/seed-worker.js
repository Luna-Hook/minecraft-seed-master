'use strict';
importScripts('seed-engine.js', 'world.js');

let busy = false,
  paused = false,
  wake = null;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkpoint(economy) {
  await delay(economy ? 14 : 0);
  if (paused) {
    postMessage({ type: 'paused' });
    await new Promise((resolve) => {
      wake = resolve;
    });
    wake = null;
  }
}

async function generate(wasm, world, g, phase, lo, hi, economy) {
  const samples = new Uint8Array(g.width * g.height);
  const allowed = new Set(E.biomes(world.version, world.dim));
  const side = world.dim === 1 && g.step > 16 ? Math.max(8, Math.floor(1984 / g.step)) : 64;
  let processed = 0,
    update = -1000,
    last = performance.now();
  for (const t of E.tiles(g, side)) {
    const pos = wasm.tile(t.worldX, world.y, t.worldZ, g.step, t.w, t.h, g.x1, g.z1);
    if (!pos) throw Error('A biome tile is outside supported bounds.');
    const block = new Uint8Array(wasm.memory.buffer, pos, t.w * t.h);
    for (let i = 0; i < block.length; i++)
      if (!allowed.has(block[i])) throw Error('Unexpected biome for this version and dimension.');
    E.copyTile(samples, g, t, block);
    processed += block.length;
    const now = performance.now();
    if (now - update > 95 || processed === samples.length) {
      update = now;
      postMessage({
        type: 'progress',
        phase,
        step: g.step,
        count: processed,
        total: samples.length,
        progress: lo + ((hi - lo) * processed) / samples.length,
      });
    }
    if (now - last > (economy ? 9 : 22)) {
      await checkpoint(economy);
      last = performance.now();
    }
  }
  return samples;
}

function checkExtras(q, w) {
  const int = (n, min, max) => {
    if (!Number.isInteger(n) || n < min || n > max) throw Error('Check the advanced search limits.');
  };
  if (![0, 1, 2, 4, 8, 16, 32, 64, 128, 256].includes(q.step)) throw Error('Invalid sample spacing.');
  if (q.feature !== -1 && !types(w).includes(q.feature))
    throw Error('Feature unavailable in this dimension.');
  int(q.count, 1, 20);
  int(q.range, 0, 6000);
  int(q.batch, 1, 128);
  int(q.variety, 1, 40);
  if (q.island) {
    if (w.dim !== 0) throw Error('Island filters require the Overworld.');
    int(q.landMin, 1, 17180131329);
    int(q.landMax, q.landMin, 17180131329);
  }
  if (q.terrain) {
    if (w.dim !== 0) throw Error('Height filters require the Overworld.');
    int(q.min, -64, 319);
    int(q.max, q.min, 319);
    int(q.flat, 0, 384);
  }
  if (q.nether !== -1 && !E.biomes(w.version, -1).includes(q.nether))
    throw Error('Invalid Nether biome.');
}
async function run({ world, query: q, economy = false, focus = null }) {
  E.validateWorld(world);
  if (!q) throw Error('Choose a query.');
  E.validateQuery(q, world);
  checkExtras(q, world);
  const [bytes, b] = await Promise.all([fetch('biomes.wasm').then((r) => r.arrayBuffer()), features()]);
  const a = (await WebAssembly.instantiate(bytes, {})).instance.exports;
  const first = BigInt(world.seed);
  let index = 0,
    found = 0,
    spent = 0,
    limited = false,
    scanned = 0;
  const count = focus ? 1 : q.batch;
  for (index = 0; index < count; index++) {
    if (performance.now() - started > 30000) {
      limited = true;
      break;
    }
    const w = {
      ...world,
      seed: String(
        q.randomize && !focus
          ? crypto.getRandomValues(new BigInt64Array(1))[0]
          : BigInt.asIntN(64, first + BigInt(index)),
      ),
    };
    b.config(w);
    a.configure(w.version, w.dim, BigInt(w.seed));
    if (q.target === 'origin') w.x = w.z = 0;
    if (q.target === 'spawn' && w.dim === 0) {
      const p = b.point(0);
      w.x = p.x;
      w.z = p.z;
    }
    E.validateWorld(w);
    let g = E.plan(w, true, economy).at(-1);
    if (focus) {
      g = E.refineWindow(g, focus, economy);
      if (!g) throw Error('Too wide for single blocks. Reduce the search radius.');
    } else if (q.step) g = E.grid(E.bounds(w), q.step);
    const bounds = E.bounds(w);
    let spots = [];
    if (q.feature !== -1) {
      const extra = q.only ? 0 : q.range;
      const r = E.bounds({ ...w, radius: Math.min(E.MAX_RADIUS, w.radius + extra) });
      const result = b.search(w, r, [q.feature], 40000);
      if (result.omitted.length) throw Error('Reduce radius to check this many structures.');
      spots = result.spots;
      if (spots.length < q.count) {
        scanned++;
        await checkpoint(economy);
        continue;
      }
    }
    const cache = new Map();
    let budget = 250000;
    function accept(p) {
      const { x, z } = p;
      if (q.feature !== -1) {
        let n = 0;
        for (const s of spots) {
          if (--budget < 0) {
            limited = true;
            return false;
          }
          if (dist(s, p) <= q.range && ++n >= q.count) break;
        }
        if (n < q.count) return false;
      }
      if (q.terrain) {
        if ((budget -= 100) < 0) {
          limited = true;
          return false;
        }
        const heights = [];
        for (const dx of [-16, 0, 16])
          for (const dz of [-16, 0, 16]) {
            const key = x + dx + ',' + (z + dz);
            if (
              !inside({ x: x + dx, z: z + dz }, { x0: -E.LIMIT, z0: -E.LIMIT, x1: E.LIMIT, z1: E.LIMIT })
            )
              return false;
            if (!cache.has(key)) cache.set(key, b.layer(6, x + dx, 0, z + dz));
            heights.push(cache.get(key));
          }
        if (
          heights[4] < q.min ||
          heights[4] > q.max ||
          Math.max(...heights) - Math.min(...heights) > q.flat
        )
          return false;
        p.estimatedY = heights[4];
        p.relief = Math.max(...heights) - Math.min(...heights);
      }
      if (q.nether !== -1 && w.dim === 0) {
        const nx = Math.floor(x / 8),
          nz = Math.floor(z / 8);
        a.configure(w.version, -1, BigInt(w.seed));
        const id = new Uint8Array(a.memory.buffer)[a.tile(nx, 64, nz, 1, 1, 1, nx, nz)];
        a.configure(w.version, w.dim, BigInt(w.seed));
        if (id !== q.nether) return false;
      }
      return true;
    }
    let matches = [],
      ids = null;
    if (q.only) {
      if (q.feature === -1) throw Error('Choose a structure.');
      matches = spots
        .filter((p) => inside(p, bounds) && accept(p))
        .map((p) => ({
          parts: [{ ...p, nearX: p.x, nearZ: p.z }],
          distance: dist(p, w),
          links: [],
          area: 0,
        }))
        .sort((x, y) => x.distance - y.distance);
      found += matches.length;
      matches = matches.slice(0, 12);
    } else {
      spent += g.width * g.height;
      if (spent > 8500000) {
        limited = true;
        break;
      }
      const samples = await generate(
        a,
        w,
        g,
        'Seed ' + (index + 1) + ' of ' + count,
        index / count,
        (index + 1) / count,
        economy,
      );
      if (q.variety > 1 && new Set(samples).size < q.variety) {
        scanned++;
        continue;
      }
      let land;
      if (q.island) {
        const ocean = new Set([0, 10, 24, 44, 45, 46, 48, 49, 50]);
        const mask = samples.map((id) => (ocean.has(id) ? 0 : 1));
        land = E.components(mask, g, [{ id: 1 }], w);
      }
      const patchFilter = (p, i, labels) => {
        if (i !== 0) return true;
        if (land) {
          const patch = land.patches[land.ids[E.offset(g, p.x, p.z)]];
          if (
            !patch ||
            patch.clipped ||
            patch.border ||
            patch.area < q.landMin ||
            patch.area > q.landMax
          )
            return false;
          p.land = patch.area;
        }
        if (q.at && labels[E.offset(g, w.x, w.z)] !== p.key) return false;
        return accept(p);
      };
      const result = E.match(samples, g, w, q, { patchFilter, anchors: focus?.parts });
      ({ matches, ids } = result);
      found += result.found;
      limited ||= result.limited;
      for (const m of matches)
        if (spots.length)
          m.feature = spots.reduce((s, t) => (dist(s, m.parts[0]) <= dist(t, m.parts[0]) ? s : t));
    }
    scanned++;
    if (matches.length) {
      if (count === 1) postMessage({ type: 'hits', w, g, matches, ids }, ids ? [ids.buffer] : []);
      else postMessage({ type: 'hits', w, g, matches: [matches[0]] });
      if (count > 1 && ++hits >= 12) {
        limited = index + 1 < count;
        break;
      }
    }
    await checkpoint(economy);
  }
  postMessage({ type: 'complete', scanned, found, limited, step: q.step });
}
let started, hits;
self.onmessage = async ({ data }) => {
  if (data.type === 'pause') {
    paused = true;
    return;
  }
  if (data.type === 'resume') {
    paused = false;
    wake?.();
    return;
  }
  if (data.type === 'cancel') {
    self.close();
    return;
  }
  if (data.type !== 'run' || busy) return;
  busy = true;
  started = performance.now();
  hits = 0;
  try {
    await run(data);
  } catch (error) {
    postMessage({ type: 'error', message: error.message || 'The scan stopped unexpectedly.' });
  } finally {
    busy = false;
  }
};
