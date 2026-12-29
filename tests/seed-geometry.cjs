'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/seed-engine.js');
const world = { x: 0, z: 0, y: 64, version: 12111, dim: 0, radius: 512, border: null, seed: '42' };
const biome = { A: 1, B: 4, C: 2, D: 7, E: 5, '.': 0 };
const node = (c) => ({ id: biome[c], area: 1, width: 1, depth: 1 });
const contact = (a = 0, b = 1) => ({ type: 'touch', a, b, shared: 1, minA: 0, minB: 0 });
const nearby = (a, b, gap) => ({ type: 'near', a, b, gap });
const query = (letters = 'AB', edges = [contact()]) => ({
  nodes: [...letters].map(node),
  edges,
  rank: 'distance',
  join: 'and',
  maxDistance: 0,
});
function fixture(rows, step = 1, clipX = 0, clipZ = 0) {
  const g = E.grid(
    { x0: 0, z0: 0, x1: step * rows[0].length - 1 - clipX, z1: step * rows.length - 1 - clipZ },
    step,
  );
  const samples = Uint8Array.from([...rows.join('')], (c) => biome[c]);
  const scan = (q, options) => E.match(samples, g, world, q, options);
  return { samples, g, scan };
}

test('numeric Java seeds never pass through Number', () => {
  for (const s of ['-9223372036854775808', '9223372036854775807', '+9007199254740993', '-0', '42'])
    assert.equal(E.seed(s), BigInt(s));
  for (const bad of [
    42,
    0n,
    '9223372036854775808',
    '-9223372036854775809',
    '1e12',
    '13.5',
    '',
    null,
    '0xFF',
    'aleph',
  ])
    assert.throws(() => E.seed(bad));
});
test('versions, heights, dimension biomes, coordinates and budgets are constrained', () => {
  for (const key of Object.keys(E.LABELS)) assert.match(E.COLORS[key], /^[0-9a-f]{6}$/);
  assert.equal(E.versionName(260102), '26.1.2');
  assert.equal(E.versionName(260300), '26.3');
  assert.deepEqual(
    E.biomes(260102, 0).filter((x) => x > 186),
    [],
  );
  assert.deepEqual(
    E.biomes(260200, 0).filter((x) => x > 186),
    [187],
  );
  assert.deepEqual(
    E.biomes(260300, 0)
      .filter((x) => x > 186)
      .sort(),
    [187, 188],
  );
  assert.ok(E.biomes(260400, 0).includes(189));
  assert.ok(E.biomes(260401, 0).includes(189));
  assert.ok(!E.biomes(12103, 0).includes(186));
  assert.ok(E.biomes(12104, 0).includes(186));
  assert.equal(E.biomes(11802, 0).includes(185), false);
  assert.deepEqual(E.biomes(12111, 1), [9, 40, 41, 42, 43]);
  for (const changes of [
    { seed: '' },
    { radius: 0 },
    { version: 260500 },
    { dim: 2 },
    { y: -65 },
    { dim: -1, y: 128 },
    { z: 30000000 },
  ])
    assert.throws(() => E.plan({ ...world, ...changes }, true));
  assert.throws(() => E.grid({ x0: 0, z0: 0, x1: 4000, z1: 4000 }, 1));
  for (const dim of [-1, 0, 1])
    for (const radius of [8, 47, 128, 256, 512, 1024, 8193, 65536])
      for (const economical of [true, false])
        for (const g of E.plan({ ...world, radius, dim }, true, economical))
          assert.ok(g.width * g.height <= E.MAX_CELLS);
  assert.deepEqual(
    E.plan(world, true).map((g) => g.step),
    [4, 1],
  );
  assert.deepEqual(
    E.plan({ ...world, radius: 4096 }, true).map((g) => g.step),
    [32, 8],
  );
});

test('AAB/AAB/CCC shared length and directed perimeter percentages', () => {
  const { scan } = fixture(['AAB', 'AAB', 'CCC']);
  const q = query();
  const r = scan(q);
  assert.equal(r.found, 1);
  const { parts, links } = r.matches[0];
  assert.deepEqual(
    parts.map((p) => p.perimeter),
    [8, 6],
  );
  assert.deepEqual(
    parts.map((p) => p.area),
    [4, 2],
  );
  assert.equal(links[0].shared, 2);
  assert.equal(links[0].pctA, 25);
  assert.equal(links[0].pctB.toFixed(1), '33.3');
  assert.equal(r.matches[0].clipped, true);
  q.edges[0].minA = 25;
  q.edges[0].minB = 33.3;
  assert.equal(scan(q).found, 1);
  q.edges[0].minA = 25.00001;
  assert.equal(scan(q).found, 0);
  q.edges[0].minA = 0;
  q.edges[0].shared = 3;
  assert.equal(scan(q).found, 0);
});
test('ABC/ABC is a chain, not a triangle, and OR can accept failed links', () => {
  const { scan } = fixture(['ABC', 'ABC']);
  const q = query('ABC', [contact(0, 1), contact(1, 2)]);
  assert.equal(scan(q).found, 1);
  q.edges.push(contact(0, 2));
  assert.equal(scan(q).found, 0);
  q.join = 'or';
  const r = scan(q);
  assert.equal(r.found, 1);
  assert.equal(r.matches[0].links.filter((l) => l.pass).length, 2);
  q.nodes[2].area = 3;
  assert.equal(scan(q).found, 0);
});
test('fifth region, directional rule order and incomplete graph checks', () => {
  const { scan } = fixture(['ABCDE', 'ABCDE']);
  const q = query('ABCDE', [contact(4, 3), contact(2, 1), contact(1, 0), contact(3, 2)]);
  assert.equal(scan(q).found, 1);
  q.edges.pop();
  assert.throws(() => scan(q), /Link/);
  assert.throws(() => scan(query('AA')), /different biome/);
  assert.throws(() => scan(query('AB', [contact(), contact(1, 0)])), /different pair/);
  assert.throws(() => scan(query('AB', [{ ...contact(), minA: 101 }])), /percentage/);
});
test('only shared edges count, diagonals have gap one, holes add to perimeter', () => {
  const diag = fixture(['A.', '.B']);
  assert.equal(diag.scan(query()).found, 0);
  assert.equal(diag.scan(query('AB', [nearby(0, 1, 0)])).found, 0);
  assert.equal(diag.scan(query('AB', [nearby(0, 1, 1)])).matches[0].links[0].gap, 1);
  const ring = fixture(['AAA', 'ABA', 'AAA']);
  const { links, parts } = ring.scan(query()).matches[0];
  assert.deepEqual(
    parts.map((p) => p.perimeter),
    [16, 4],
  );
  assert.equal(links[0].pctA, 25);
  assert.equal(links[0].pctB, 100);
  assert.equal(ring.samples[E.offset(ring.g, parts[0].x, parts[0].z)], biome.A);
});
test('nearby checks actual cells, not overlapping bounding boxes or tiles', () => {
  const r = fixture(['AAAAAAA', 'A.....A', 'A..B..A', 'A.....A', 'AAAAAAA']);
  assert.equal(r.scan(query('AB', [nearby(0, 1, 0)])).found, 0);
  assert.equal(r.scan(query('AB', [nearby(0, 1, 1)])).matches[0].links[0].gap, 1);
  const line = fixture(['AAA..B'], 4);
  assert.equal(line.scan(query('AB', [nearby(0, 1, 7)])).found, 0);
  assert.equal(line.scan(query('AB', [nearby(0, 1, 8)])).matches[0].links[0].gap, 8);
});
test('truncated scan edges differ from explicit world-border sides', () => {
  const limit = { ...world, border: { x: 0, z: 0, radius: 8 } };
  const g = E.plan(limit, true)[0],
    samples = new Uint8Array(g.width * g.height).fill(1);
  const q = { ...query('A', []), closed: true };
  const p = E.match(samples, g, limit, q).matches[0].parts[0];
  assert.equal(p.area, 289);
  assert.equal(p.perimeter, 68);
  assert.equal(p.clipped, false);
  assert.equal(p.border, true);
  const mixed = { ...world, x: 1, radius: 8, border: limit.border };
  assert.equal(E.match(samples.slice(0, 16 * 17), E.plan(mixed, true)[0], mixed, q).found, 0);
  const edge = { ...world, x: E.LIMIT, radius: 8 };
  const g2 = E.plan(edge, true)[0];
  assert.equal(E.match(new Uint8Array(g2.width * g2.height).fill(1), g2, edge, q).found, 0);
});
test('last partial rows and columns retain exact clipped area and length', () => {
  const { scan, g } = fixture(['AB', 'AB'], 4, 2, 1);
  const r = scan(query()).matches[0];
  assert.deepEqual(
    r.parts.map((p) => [p.width, p.depth, p.area, p.perimeter]),
    [
      [4, 7, 28, 22],
      [2, 7, 14, 18],
    ],
  );
  assert.equal(r.links[0].shared, 7);
  assert.deepEqual(E.center(g, 3), { x: 4, z: 5 });
  assert.equal(E.offset(g, 6, 5), -1);
});
test('stitching works across both tile axes and seams, including negative coordinates', () => {
  const g = E.grid({ x0: -65, z0: -65, x1: 65, z1: 65 }, 1);
  const q = query();
  let expected = null;
  for (const side of [1, 3, 13, 63, 64]) {
    const samples = new Uint8Array(g.width * g.height);
    for (const t of E.tiles(g, side)) {
      const sub = Uint8Array.from({ length: t.w * t.h }, (_, i) => (t.worldX + (i % t.w) < 0 ? 1 : 4));
      E.copyTile(samples, g, t, sub);
    }
    const r = E.match(samples, g, world, q);
    assert.equal(r.matches[0].links[0].shared, 131);
    assert.deepEqual(
      r.matches[0].parts.map((p) => p.area),
      [65 * 131, 66 * 131],
    );
    if (expected) assert.deepEqual(r.matches, expected);
    expected = r.matches;
  }
});
test('large and nearest patches differ, with independent area, width and depth limits', () => {
  const { scan } = fixture(['A..AAA', '...AAA', '......']);
  const q = query('A', []);
  assert.equal(scan(q).matches[0].area, 1);
  q.rank = 'area';
  assert.equal(scan(q).matches[0].area, 6);
  q.maxDistance = 1;
  assert.equal(scan(q).found, 1);
  q.maxDistance = 0;
  q.nodes[0].width = 3;
  assert.equal(scan(q).found, 1);
  q.nodes[0].depth = 3;
  assert.equal(scan(q).found, 0);
  q.nodes[0].depth = 2;
  q.nodes[0].area = 7;
  assert.equal(scan(q).found, 0);
});
test('a one-block recheck must include the same anchors and cannot silently switch groups', () => {
  const { scan } = fixture(['AB...AB', '.....AB']);
  const original = scan(query()).matches;
  const q = query();
  q.nodes[0].area = 2;
  assert.equal(scan(q, { anchors: original[0].parts }).found, 0);
  assert.equal(scan(q, { anchors: original[1].parts }).found, 1);
  const result = scan(query(), { groups: 1 });
  assert.equal(result.limited, true);
});
