'use strict';
// Java Anvil addressing. No filesystem, world data or seed is required.
(function (root) {
  const layouts = ['modern', 'legacy'];
  const dimensions = ['overworld', 'the_nether', 'the_end'];
  const stores = ['region', 'entities', 'poi'];
  const blockLimit = 2 ** 31;
  const sizes = { block: 1, chunk: 16, region: 512 };
  const div = (x, n) => Math.floor(x / n);
  const local = (x, n) => x - div(x, n) * n;
  function parseCoordinate(value, mode, axis) {
    const text = String(value).trim(),
      decimal = mode === 'block';
    const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(text);
    if (!match || text.length > 64 || (!decimal && match[3] !== undefined))
      throw Error('Enter ' + axis + ' as ' + (decimal ? 'a block position.' : 'a whole number.'));
    // Keep the integer and the fractional sign separate so -0.01 is block -1
    // even when the number has more digits than a JavaScript double can hold.
    const negative = match[1] === '-',
      abs = Number(match[2]);
    const n = negative ? -abs - Number(/[1-9]/.test(match[3] || '')) : abs;
    const max = blockLimit / sizes[mode];
    if (!Number.isSafeInteger(n) || n < -max || n >= max)
      throw Error(axis + ' must fit the signed 32-bit block coordinate range.');
    return n === 0 ? 0 : n;
  }
  function parseFile(value) {
    let text = String(value ?? '').trim();
    if (text.length > 4096 || /[\0\r\n]/.test(text))
      throw Error('Paste just one region filename or path.');
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
      text = text.slice(1, -1);
    const parts = text.split(/[\\/]/),
      name = parts.pop();
    const match = /^r\.(-?\d+)\.(-?\d+)\.mca$/i.exec(name);
    if (!match) throw Error('Use r.X.Z.mca, for example r.-1.0.mca, or a path ending in that filename.');
    const x = parseCoordinate(match[1], 'region', 'Region X'),
      z = parseCoordinate(match[2], 'region', 'Region Z');
    const folder = parts.at(-1),
      store = stores.includes(folder) ? folder : null;
    if (store) parts.pop();
    let dimension = null,
      layout = null;
    const dim = parts.at(-1);
    if (parts.at(-3) === 'dimensions' && parts.at(-2) === 'minecraft' && dimensions.includes(dim)) {
      dimension = dim;
      layout = 'modern';
    } else if (dim === 'DIM-1' || dim === 'DIM1') {
      dimension = dim === 'DIM-1' ? 'the_nether' : 'the_end';
      layout = 'legacy';
    }
    return { x, z, store, layout, dimension };
  }
  function paths(x, z, dimension, layout) {
    if (!dimensions.includes(dimension) || !layouts.includes(layout))
      throw Error('Choose a standard Java dimension and folder layout.');
    const file = 'r.' + x + '.' + z + '.mca';
    const prefix =
      layout === 'modern'
        ? 'dimensions/minecraft/' + dimension + '/'
        : { overworld: '', the_nether: 'DIM-1/', the_end: 'DIM1/' }[dimension];
    return Object.fromEntries(stores.map((s) => [s, prefix + s + '/' + file]));
  }
  function axis(n, mode) {
    const block = mode === 'block' ? n : null;
    const chunk = mode === 'region' ? null : mode === 'block' ? div(n, 16) : n;
    const region = mode === 'region' ? n : div(chunk, 32);
    const interval = (i, size) => [i * size, i * size + size - 1];
    return {
      block,
      chunk,
      region,
      localBlock: block === null ? null : local(block, 16),
      localChunk: chunk === null ? null : local(chunk, 32),
      localRegionBlock: block === null ? null : local(block, 512),
      chunkBlocks: chunk === null ? null : interval(chunk, 16),
      regionBlocks: interval(region, 512),
      regionChunks: interval(region, 32),
    };
  }
  function convert({ mode, x, z, y, file, dimension, layout }) {
    if (!['block', 'chunk', 'region', 'file'].includes(mode)) throw Error('Choose a coordinate type.');
    let detected = null;
    if (mode === 'file') {
      detected = parseFile(file);
      x = detected.x;
      z = detected.z;
      mode = 'region';
    }
    dimension = dimension ?? detected?.dimension ?? 'overworld';
    layout = layout ?? detected?.layout ?? 'modern';
    const a = axis(parseCoordinate(x, mode, 'X'), mode),
      b = axis(parseCoordinate(z, mode, 'Z'), mode);
    const level =
      mode === 'block' && y != null && String(y).trim() !== '' ? parseCoordinate(y, mode, 'Y') : null;
    const section = level === null ? null : div(level, 16);
    const slot = a.chunk === null ? null : a.localChunk + 32 * b.localChunk;
    const files = paths(a.region, b.region, dimension, layout);
    return {
      x: a,
      z: b,
      y: level,
      section,
      localY: level === null ? null : local(level, 16),
      slot,
      files,
      file: files.region.split('/').at(-1),
      dimension,
      layout,
      detected,
      outside: [a, b].some(
        (c) =>
          (c.block ?? c.chunkBlocks?.[0] ?? c.regionBlocks[0]) >= 30000000 ||
          (c.block ?? c.chunkBlocks?.[1] ?? c.regionBlocks[1]) < -30000000,
      ),
    };
  }
  const api = { parseFile, convert };
  if (typeof module === 'object') module.exports = api;
  else root.BlockviewAnvil = api;
})(typeof globalThis === 'object' ? globalThis : this);
