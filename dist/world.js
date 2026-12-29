'use strict';
const E = globalThis.SeedEngine;
const F = {
  0: ['Spawn', 0, 'compass', '#f46e52'],
  5: ['Village', 0, 'house', '#ffc354'],
  11: ['Ruined portal', 0, 'portal', '#cb91ff'],
  13: ['Ancient city', 0, 'city', '#50dfdb', 11902],
  25: ['Trial chambers', 0, 'trial', '#ef9257', 12101],
  27: ['Stronghold', 0, 'eye', '#5ce7be'],
  10: ['Pillager outpost', 0, 'tower', '#d39060'],
  9: ['Woodland mansion', 0, 'mansion', '#df9564'],
  1: ['Desert pyramid', 0, 'pyramid', '#f3c572'],
  2: ['Jungle temple', 0, 'temple', '#9adc75'],
  3: ['Swamp hut', 0, 'hut', '#ccaa82'],
  4: ['Igloo', 0, 'igloo', '#dbfaff'],
  6: ['Ocean ruin', 0, 'ruin', '#99dcfe'],
  7: ['Shipwreck', 0, 'ship', '#ffbb79'],
  8: ['Ocean monument', 0, 'monument', '#3bcda3'],
  26: ['Abandoned camp', 0, 'hut', '#edd887', 260300],
  24: ['Trail ruins', 0, 'ruin', '#ed8872', 12006],
  14: ['Buried treasure', 0, 'chest', '#f5ab46'],
  15: ['Mineshaft', 0, 'mine', '#df9c68'],
  12: ['Ruined portal', -1, 'portal', '#cb91ff'],
  18: ['Nether fortress', -1, 'city', '#ef7268'],
  19: ['Bastion', -1, 'tower', '#f7b64e'],
  21: ['End city', 1, 'city', '#e998f3'],
};
function types(w) {
  return [0, 5, 11, 13, 25, 27, 10, 7, 8, 9, 1, 2, 3, 4, 6, 24, 26, 14, 15, 18, 19, 12, 21].filter(
    (i) => F[i][1] === w.dim && w.version >= (F[i][4] || 0),
  );
}
function normalizeSeed(v) {
  const s = String(v).trim();
  if (!s || s.length > 256) throw Error('Enter a seed of 1 to 256 characters.');
  if (/^[+-]?\d+$/.test(s)) return E.seed(s).toString();
  let n = 0;
  for (let i = 0; i < s.length; i++) n = (Math.imul(n, 31) + s.charCodeAt(i)) | 0;
  return String(n);
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function configKey(w) {
  return [w.seed, w.version, w.dim].join('/');
}
const featuresKey = (p) => p.type + '@' + p.x + ',' + p.z;
const inside = (p, g) => p.x >= g.x0 && p.x <= g.x1 && p.z >= g.z0 && p.z <= g.z1;
const dist = (a, b, taxi = false) =>
  taxi ? Math.abs(a.x - b.x) + Math.abs(a.z - b.z) : Math.hypot(a.x - b.x, a.z - b.z);
function engineAPI(a) {
  let last = '',
    holds = [];
  function config(w) {
    const key = configKey(w);
    if (last !== key) {
      if (!a.init_world(w.version, w.dim, BigInt(w.seed)))
        throw Error('Generation unavailable for this world.');
      last = key;
      holds = [];
    }
  }
  function point(type, rx = 0, rz = 0, verify = 1) {
    const ptr = a.point(type, rx, rz, verify);
    if (!ptr) return;
    const [x, z, bio, flag] = new Int32Array(a.memory.buffer, ptr, 4);
    return { type, x, z, bio, flag };
  }
  function search(w, g, layers, cap = 6500) {
    config(w);
    const spots = [],
      omitted = [];
    for (const type of layers) {
      if (!types(w).includes(type)) continue;
      if (type === 0) {
        const p = point(0);
        if (p && inside(p, g)) spots.push(p);
        continue;
      }
      if (type === 27) {
        if (!holds.length) for (let i = 0; i < 128; i++) holds.push(point(27, i));
        for (const p of holds.filter((p) => p && inside(p, g))) {
          if (w.version >= 260300 && p.room === undefined) p.room = room(p.x, p.z);
          spots.push(p);
        }
        continue;
      }
      const step = a.spacing(type);
      if (!step) {
        omitted.push(type);
        continue;
      }
      const x0 = Math.floor(g.x0 / step),
        x1 = Math.floor(g.x1 / step),
        z0 = Math.floor(g.z0 / step),
        z1 = Math.floor(g.z1 / step);
      const cost = (x1 - x0 + 1) * (z1 - z0 + 1);
      if (cost > cap) {
        omitted.push(type);
        continue;
      }
      cap -= cost;
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const p = point(type, x, z);
          if (p && inside(p, g)) spots.push(p);
        }
    }
    return { spots, omitted };
  }
  function room(x, z) {
    const ptr = a.room(x >> 4, z >> 4);
    return ptr ? Array.from(new Int32Array(a.memory.buffer, ptr, 4)) : null;
  }
  return { config, point, search, slime: a.slime, layer: a.sample_layer, room };
}
async function features() {
  const bytes = await (await fetch('features.wasm')).arrayBuffer();
  const block = () => {
    throw Error('Local engine stopped safely.');
  };
  const wasi = {
    fd_prestat_get: () => 8,
    fd_prestat_dir_name: block,
    fd_fdstat_get: block,
    random_get: () => 52,
    fd_write: block,
    fd_seek: block,
    fd_close: block,
    proc_exit: block,
  };
  const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: wasi });
  instance.exports._initialize?.();
  return engineAPI(instance.exports);
}
if (typeof module !== 'undefined') module.exports = { E, F, normalizeSeed, engineAPI, types };
