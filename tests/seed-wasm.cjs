'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bytes = fs.readFileSync(path.join(__dirname, '../dist/biomes.wasm'));
const mod = new WebAssembly.Module(bytes);
const engine = new WebAssembly.Instance(mod).exports;
test('WASM has a fixed memory budget, no host imports and rejects invalid inputs', () => {
  assert.deepEqual(WebAssembly.Module.imports(mod), []);
  assert.equal(engine.memory.buffer.byteLength, 4 * 1024 * 1024);
  assert.throws(() => engine.memory.grow(1), RangeError);
  assert.equal(engine.configure(99999, 0, 42n), 0);
  assert.equal(engine.tile(0, 0, 0, 1, 1, 1, 0, 0), 0);
  assert.equal(engine.configure(12006, 42, 0n), 0);
  assert.equal(engine.configure(12006, 0, 0n), 1);
  assert.equal(engine.tile(0, 64, 0, 1, 65, 64, 500, 500), 0);
  assert.equal(engine.tile(0, 64, 0, 2, 64, 64, 125, 125), 0);
});
// Equivalent input sequence and checksum to Cubitect/cubiomes tests.c
// (getRef, testGeneration), MIT. See CUBIOMES-LICENSE.txt.
function mix(x) {
  x = Math.imul(x ^ (x >>> 15), 0xd168aaad);
  x = Math.imul(x ^ (x >>> 15), 0xaf723597);
  return (x ^ (x >>> 15)) >>> 0;
}
for (const [version, expected] of [
  [11802, 0xade7f891],
  [11902, 0xea3e8c1c],
  [11904, 0x391c36ec],
  [12006, 0x0f8888ab],
]) {
  test('Cubiomes upstream reference for ' + version + ' across 4096 seeds', () => {
    let checksum = 0;
    for (let x = -32; x < 32; x++)
      for (let z = -32; z < 32; z++) {
        const s = (z << 6) ^ x;
        assert.equal(engine.configure(version, 0, BigInt(s)), 1);
        const y = (((mix(s) & 0x7fffffff) % 384) - 64) >> 2;
        const biome = engine.quart(x, y, z);
        checksum ^= mix(s ^ (biome << 12));
      }
    assert.equal(checksum >>> 0, expected);
  });
}

const E = require('../dist/seed-engine.js');
const { createHash } = require('node:crypto');
function at(x, y, z) {
  const p = engine.tile(x, y, z, 1, 1, 1, x, z);
  assert.ok(p);
  return new Uint8Array(engine.memory.buffer, p, 1)[0];
}
test('published Java example seeds and expansion boundaries', () => {
  for (const version of [12101, 12103, 12104]) {
    assert.equal(engine.configure(version, 0, 8667245532688270355n), 1);
    assert.equal(at(0, 104, 0), 185);
    assert.equal(engine.configure(version, 0, 3515201313347228787n), 1);
    assert.equal(at(72, 108, 36), version === 12104 ? 186 : 29);
  }
  engine.configure(12104, 0, 0n);
  assert.equal(at(-11705, 150, -7084), 29);
  engine.configure(12111, 0, 0n);
  assert.equal(at(-11705, 150, -7084), 186);
  engine.configure(260401, -1, -134205906978n);
  assert.equal(at(12936, 46, -2204), 172);
  engine.configure(12111, -1, -134205906978n);
  assert.equal(at(12936, 46, -2204), 8);
  engine.configure(12111, 1, 42n);
  assert.equal(at(-1106, 117, 3603), 43);
  assert.equal(at(6946, 8, 9422), 41);
});

// Digest of public API queries against unmodified local Java clients. Only
// synthetic seeds and a checksum are needed to repeat this regression test.
test('26.2 and 26.3 select the correct additional biome tables', () => {
  engine.configure(260200, 0, 0n);
  assert.equal(at(12566, 3, -12195), 187);
  engine.configure(260300, 0, 0n);
  assert.equal(at(-12142, 276, -10234), 188);
});

// Each vector below is a checksum of vanilla observations, not of this
// adapter's output. In 26.3 the client can choose a different equidistant
// climate range depending on the previous query. Check and report each
// known divergence separately. No production code special-cases coordinates.
const vectors = [
  [260400, false, 'd7fcf1037097f14075e652400ec01cf038870fb3c348939d96992d54cab40656'],
  [260401, false, 'd7fcf1037097f14075e652400ec01cf038870fb3c348939d96992d54cab40656'],
  [12111, false, 'c764881eb16894e120bdcc559ddc7163fe816d42d0b38061a35803588e6e2d2e'],
  [260102, false, 'c764881eb16894e120bdcc559ddc7163fe816d42d0b38061a35803588e6e2d2e'],
  [260200, false, '96bf04a1a424083e9fc4da9bffd8cf02616c17a6f8e927efccc079ea9afca21f'],
  [260300, false, 'f628ae8e1df583bcb62450deb9a4032671b5707d66757a9a37c7db06698b8e35'],
  [260200, true, '77e82c61dc4b91e2f1620a6c7cb7509acc7c2f586299263f285c5f46063a61c3'],
  [260300, true, 'db497cf6bbaae9c71671a0466835720c91c6747a51120e3cecd7b85a6c8f07d3'],
];
const ties = new Map([
  ['0 3515201313347228787 12796 288 -2584', ['stony_shore', 'desert']],
  ['0 42 1480667 97 -1468177', ['eroded_badlands', 'badlands']],
  ['0 -9223372036854775808 -1450937 117 -288677', ['forest', 'beach']],
]);
for (const [version, far, expected] of vectors) {
  const count = far ? 1024 : 512,
    known = version === 260300 ? (far ? 3 : 1) : 0;
  test(
    'Java ' + E.versionName(version) + ', ' + count * 18 + ' probes, ' + known + ' known climate ties',
    () => {
      const digest = createHash('sha256');
      let differences = 0;
      const seeds = [0n, 42n, -134205906978n, -(1n << 63n), (1n << 63n) - 1n, 3515201313347228787n];
      for (const dim of [-1, 0, 1])
        for (const seed of seeds) {
          assert.equal(engine.configure(version, dim, seed), 1);
          for (let j = 0; j < count; j++) {
            let x = ((1939 * j + 311 * j * j) % 29137) - 14611,
              z = ((983 * j + 127 * j * j) % 31081) - 15531;
            let y = dim === 0 ? ((j * 37) % 384) - 64 : (j * 13) % 128;
            if (far) {
              const spread = [24000, 1500000, 18000000, 29999983][j % 4];
              x = ((1297237 * j + 3389 * j * j + 37) % (spread * 2)) - spread;
              z = ((2305189 * j + 2957 * j * j + 217) % (spread * 2)) - spread;
            }
            if (j === 0) {
              x = far ? 12796 : 72;
              z = far ? -2584 : 36;
              y = far ? (dim === 0 ? 288 : 64) : 108;
            }
            if (j === 1) {
              x = 0;
              z = 0;
              y = 64;
            }
            if (j === 2) {
              x = -29999971;
              z = 18761423;
              y = 64;
            }
            const key = [dim, seed, x, y, z].join(' ');
            const biome = E.LABELS[at(x, y, z)].toLowerCase().replaceAll(' ', '_');
            const tie = version === 260300 && ties.get(key);
            if (tie) {
              assert.equal(biome, tie[1]);
              assert.notEqual(biome, tie[0]);
              differences++;
            }
            digest.update(key + ' ' + (tie ? tie[0] : biome) + '\n');
          }
        }
      assert.equal(differences, known);
      assert.equal(digest.digest('hex'), expected);
    },
  );
}
test('26.3 tied blocks are stable at tile corners, centers and coarse sample points', () => {
  for (const [key, pair] of ties) {
    const [dim, seed, a, b, c] = key.split(' '),
      [x, y, z] = [a, b, c].map(Number);
    engine.configure(260300, +dim, BigInt(seed));
    const expected = at(x, y, z);
    assert.equal(E.LABELS[expected].toLowerCase().replaceAll(' ', '_'), pair[1]);
    for (const [step, i, j] of [
      [1, 0, 0],
      [1, 17, 15],
      [1, 63, 63],
      [2, 2, 2],
      [4, 21, 22],
      [16, 37, 48],
    ]) {
      const mid = (step - 1) >> 1,
        left = x - i * step - mid,
        top = z - j * step - mid;
      const p = engine.tile(left, y, top, step, 64, 64, left + 64 * step - 1, top + 64 * step - 1);
      assert.ok(p);
      assert.equal(new Uint8Array(engine.memory.buffer, p, 4096)[j * 64 + i], expected);
    }
  }
});
test('block and coarse tiles sample the same points across negative boundaries and clipped final cells', () => {
  for (const dim of [-1, 0, 1]) {
    engine.configure(260102, dim, -674282623482050601n);
    for (const step of [1, 2, 4, 8, 32, 128, 512]) {
      const x0 = dim === 1 ? -1371 : -43,
        z0 = -75,
        cols = step <= 4 ? 67 : 13,
        rows = step <= 4 ? 66 : 8;
      const g = E.grid(
        { x0, z0, x1: x0 + (cols - 1) * step, z1: z0 + rows * step - 1 - (step >> 1) },
        step,
      );
      const samples = new Uint8Array(g.width * g.height);
      for (const t of E.tiles(g)) {
        const p = engine.tile(t.worldX, 62, t.worldZ, step, t.w, t.h, g.x1, g.z1);
        assert.ok(p);
        E.copyTile(samples, g, t, new Uint8Array(engine.memory.buffer, p, t.w * t.h));
      }
      for (let i = 0; i < samples.length; i++) {
        const { x, z } = E.center(g, i);
        assert.equal(samples[i], at(x, 62, z), 'Dimension ' + dim + ', cell ' + i + ', step ' + step);
      }
    }
  }
});
