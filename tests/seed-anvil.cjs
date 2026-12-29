'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { convert, parseFile } = require('../dist/anvil.js');
const at = (x, z = x, y = '') => convert({ mode: 'block', x, z, y });
const rows = [
  // block, chunk, region, local chunk, local block
  [-513, -33, -2, 31, 15],
  [-512, -32, -1, 0, 0],
  [-17, -2, -1, 30, 15],
  [-16, -1, -1, 31, 0],
  [-1, -1, -1, 31, 15],
  [0, 0, 0, 0, 0],
  [15, 0, 0, 0, 15],
  [16, 1, 0, 1, 0],
  [511, 31, 0, 31, 15],
  [512, 32, 1, 0, 0],
];
test('Anvil converts both axes independently with floor division and inclusive endpoints', () => {
  for (const [x, cx, rx, lx, bx] of rows)
    for (const [z, cz, rz, lz, bz] of rows) {
      const v = at(x, z);
      assert.equal(v.file, 'r.' + rx + '.' + rz + '.mca');
      assert.equal(v.slot, lx + 32 * lz);
      assert.equal(v.section, null);
      for (const [a, c, r, l, b] of [
        [v.x, cx, rx, lx, bx],
        [v.z, cz, rz, lz, bz],
      ]) {
        assert.deepEqual([a.chunk, a.region, a.localChunk, a.localBlock], [c, r, l, b]);
        assert.deepEqual(a.chunkBlocks, [c * 16, c * 16 + 15]);
        assert.deepEqual(a.regionChunks, [r * 32, r * 32 + 31]);
        assert.deepEqual(a.regionBlocks, [r * 512, r * 512 + 511]);
        assert.equal(a.localRegionBlock, l * 16 + b);
      }
      const viaChunk = convert({ mode: 'chunk', x: cx, z: cz });
      const viaRegion = convert({ mode: 'region', x: rx, z: rz });
      const viaFile = convert({ mode: 'file', file: v.file });
      assert.equal(viaChunk.slot, v.slot);
      assert.equal(viaChunk.x.block, null);
      assert.equal(viaRegion.x.chunk, null);
      assert.equal(viaFile.slot, null);
      assert.deepEqual(viaFile.z.regionChunks, viaRegion.z.regionChunks);
      assert.deepEqual(viaFile.x.regionBlocks, v.x.regionBlocks);
    }
});
test('decimal player coordinates round down. Optional height identifies a vertical section', () => {
  const a = at('-0.01', '16.8', '-16.5');
  assert.deepEqual([a.x.block, a.z.block, a.y, a.section, a.localY], [-1, 16, -17, -2, 15]);
  assert.equal(a.file, 'r.-1.0.mca');
  assert.equal(at('-1.00000000000000000001').x.block, -2);
  assert.equal(at('-0.0').x.block, 0);
  assert.equal(at('2147483647.999999999999999999').x.block, 2147483647);
  assert.deepEqual(at('-2147483648').x.regionBlocks, [-2147483648, -2147483137]);
  assert.equal(at(0, 0, 0).section, 0);
  assert.equal(at(0, 0, 319).section, 19);
  assert.equal(at(0, 0, -64).localY, 0);
});
test('modern and prior dimension paths, Windows and UNIX filenames, no directory disclosure', () => {
  for (const [dim, dir] of [
    ['overworld', ''],
    ['the_nether', 'DIM-1/'],
    ['the_end', 'DIM1/'],
  ]) {
    for (const [layout, folder] of [
      ['modern', 'dimensions/minecraft/' + dim + '/'],
      ['legacy', dir],
    ]) {
      for (const kind of ['region', 'poi', 'entities']) {
        const name = 'r.-4.7.mca',
          path = folder + kind + '/' + name;
        const result = convert({ mode: 'region', x: -4, z: 7, dimension: dim, layout });
        assert.equal(result.files[kind], path);
        for (const input of [
          'example-world/' + path,
          '"D:\\saves\\example-world\\' + path.replaceAll('/', '\\') + '"',
        ]) {
          const p = parseFile(input);
          assert.equal(p.store, kind);
          assert.equal(p.dimension, folder ? dim : null);
          assert.equal(p.layout, folder ? layout : null);
          const out = convert({
            mode: 'file',
            file: input,
            ...(folder ? {} : { layout, dimension: dim }),
          });
          assert.equal(out.files[kind], path);
          assert.ok(!JSON.stringify(out).includes('example-world'));
        }
      }
    }
  }
  assert.equal(
    convert({ mode: 'file', file: 'r.-1.-1.mca' }).files.region,
    'dimensions/minecraft/overworld/region/r.-1.-1.mca',
  );
});
test('rejects malformed names, unsupported units, incomplete inputs and unsafe magnitudes', () => {
  for (const n of [
    'a.r.1.2.mca',
    'r.1.2.mca.bak',
    'r.-1..mca',
    'r.2.3.mcr',
    'r.1.2.mca/',
    'r.1.2.mca?file=3',
    'r.0.0.mca\nr.0.0.mca',
    'r.4194304.2.mca',
  ])
    assert.throws(() => parseFile(n));
  for (const x of ['', ' ', '1e2', '123.', '0x39', NaN, Infinity, 'a', 2147483648, -2147483649])
    assert.throws(() => at(x));
  for (const item of [
    { mode: 'bad' },
    { x: '-1.5' },
    { z: '2.3' },
    { layout: 'unknown' },
    { dimension: 'custom' },
    { x: 134217728 },
  ])
    assert.throws(() => convert({ mode: 'chunk', x: 0, z: 0, ...item }));
});

test('all 1,024 slots round trip through negative and positive regions and block corners', () => {
  for (let slot = 0; slot < 1024; slot++) {
    const rx = slot % 2 === 0 ? -4194304 : 4194303;
    const rz = slot % 3 === 0 ? -1 : 0;
    const cx = rx * 32 + (slot & 31);
    const cz = rz * 32 + (slot >> 5);
    const chunk = convert({ mode: 'chunk', x: cx, z: cz });
    assert.equal(chunk.slot, slot);
    for (const k of [0, 15]) {
      const block = at(cx * 16 + k, cz * 16 + 15 - k);
      assert.deepEqual([block.x.chunk, block.z.chunk, block.slot], [cx, cz, slot]);
      assert.equal(block.file, chunk.file);
      assert.equal(block.x.region, Number(BigInt(block.x.block) >> 9n));
      assert.equal(block.z.region, Number(BigInt(block.z.block) >> 9n));
      const back = convert({ mode: 'file', file: block.files.poi });
      assert.equal(back.x.regionChunks[0] + (slot % 32), cx);
      assert.equal(back.z.regionChunks[0] + Math.floor(slot / 32), cz);
    }
  }
});
test('signed block addressing limits are inclusive at the low end and exclusive at the high end', () => {
  for (const [mode, size] of [['block', 1], ['chunk', 16], ['region', 512]]) {
    const limit = 2 ** 31 / size;
    const check = (x) => convert({ mode, x, z: x });
    assert.equal(check(-limit).x.region, -4194304);
    assert.equal(check(limit - 1).z.region, 4194303);
    assert.throws(() => check(limit));
    assert.throws(() => check(-limit - 1));
  }
  assert.throws(() => at('-2147483648.000000000000000001'));
  assert.throws(() => parseFile('r.-4194305.1.mca'));
  assert.equal(at(29999999).outside, false);
  assert.equal(at(30000000).outside, true);
  assert.equal(at(-30000000).outside, false);
  assert.equal(at(-30000001).outside, true);
});
