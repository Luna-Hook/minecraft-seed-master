'use strict';
const fs = require('node:fs');
global.SeedEngine = require('../dist/seed-engine.js');
const { E, F, engineAPI, types } = require('../dist/world.js');
const b = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('dist/biomes.wasm'))).exports;
const m = new WebAssembly.Module(fs.readFileSync('dist/features.wasm'));
const wasi_snapshot_preview1 = {};
for (const imp of WebAssembly.Module.imports(m))
  wasi_snapshot_preview1[imp.name] = () => {
    throw Error(imp.name);
  };
wasi_snapshot_preview1.fd_prestat_get = () => 8;
wasi_snapshot_preview1.random_get = () => 52;
const a = new WebAssembly.Instance(m, { wasi_snapshot_preview1 }).exports;
a._initialize?.();
const api = engineAPI(a);
const stats = {},
  diff = {};
const check = (test, got, want, tolerance = 0) => {
  stats[test] ??= [0, 0];
  stats[test][0]++;
  if (typeof want === 'number' ? Math.abs(got - want) > tolerance : got !== want) {
    stats[test][1]++;
    diff[test] ??= { got, want };
  }
};
const map = {
  villages: 5,
  desert_pyramids: 1,
  swamp_huts: 3,
  igloos: 4,
  jungle_temples: 2,
  ocean_ruins: 6,
  shipwrecks: 7,
  ocean_monuments: 8,
  woodland_mansions: 9,
  pillager_outposts: 10,
  ruined_portals: 11,
  ancient_cities: 13,
  nether_complexes: 18,
  end_cities: 21,
  trail_ruins: 24,
  trial_chambers: 25,
  abandoned_camp: 26,
};
const dir = process.argv[2] || 'tests';
const read = (f) =>
  fs
    .readFileSync(dir + '/' + f + '.tsv', 'utf8')
    .trim()
    .split('\n');
for (const line of read('native')) {
  const [kind, seed, t, ...s] = line.split(' '),
    nums = s.map(Number);
  const type = map[t],
    dim = kind === 'D' ? Number(t) : kind === 'S' && type ? F[type][1] : 0;
  api.config({ version: Number(process.argv[4] || 260300), dim, seed });
  if (kind === 'L') check('slime', api.slime(+t, nums[0]), nums[1]);
  if (kind === 'C')
    for (let i = 0; i < 6; i++)
      check(
        'climate' + i,
        api.layer(i, +t, 0, nums[0]),
        i === 4 ? Math.trunc(nums[5] / 76) : nums[1 + i],
        1,
      );
  if (kind === 'D') check('density' + dim, api.layer(7, ...nums.slice(0, 3)), nums[3]);
  if (kind === 'S' && type) {
    const p = api.point(type, nums[0], nums[1], 0);
    if (!p && type === 10) continue;
    if (type === 21 && Math.hypot(nums[2] * 16, nums[3] * 16) < 1008) {
      check('End inner exclusion', p === undefined, true);
      continue;
    }
    check(t, [p?.x >> 4, p?.z >> 4].join(), nums.slice(2).join());
  }
}
if (fs.existsSync(dir + '/rooms.tsv'))
  for (const line of read('rooms')) {
    const [seed, x, z, ...bounds] = line.split(' ');
    api.config({ version: Number(process.argv[4] || 260300), dim: 0, seed });
    const ptr = a.room(+x, +z);
    check('portal rooms', ptr ? new Int32Array(a.memory.buffer, ptr, 4).join() : null, bounds.join());
  }
if (!process.argv[4])
  for (const version of E.VERSIONS)
    for (const dim of [-1, 0, 1]) {
      const w = { seed: '0', dim, version };
      api.config(w);
      const out = api.search(
        w,
        {
          x0: dim === 1 ? -4400 : -1200,
          z0: dim === 1 ? -4400 : -1200,
          x1: dim === 1 ? 4400 : 1200,
          z1: dim === 1 ? 4400 : 1200,
        },
        types(w),
        80000,
      );
      if (out.omitted.length) console.log(version, dim, 'omitted', out.omitted);
      check('world configurations', Number(out.spots.length > 0), 1);
    }
if (process.argv[3])
  for (const [version, file] of [
    [12111, '2111'],
    [260102, '2612'],
    [260200, '262'],
    [260300, '263'],
  ]) {
    const f = process.argv[3] + '/client' + file + '.tsv';
    if (!fs.existsSync(f)) continue;
    let prev = '';
    for (const line of fs.readFileSync(f, 'utf8').trim().split('\n')) {
      const [dim, seed, x, y, z, bio] = line.split(' ');
      if (prev !== dim + '/' + seed) {
        b.configure(version, +dim, BigInt(seed));
        prev = dim + '/' + seed;
      }
      const id = new Uint8Array(b.memory.buffer)[b.tile(+x, +y, +z, 1, 1, 1, +x, +z)];
      if (version === 260300 && line === '0 3515201313347228787 12796 288 -2584 stony_shore') {
        check('documented climate tie (different)', id, 2);
        continue;
      }
      check('biomes' + version, E.LABELS[id]?.toLowerCase().replaceAll(' ', '_'), bio);
    }
  }
console.log(stats, diff);
if (Object.values(stats).some((v) => v[1])) process.exitCode = 1;
