'use strict';
// Block-space geometry for a fixed-height, four-neighbour biome raster.
// Works without a DOM so the browser worker and numerical tests share one path.
(function (root) {
  const LIMIT = 29999984;
  const MAX_CELLS = 1050625; // 1025 x 1025
  const MAX_RADIUS = 65536;
  const MAX_REGIONS = 24000;
  const MAX_GROUPS = 12;
  const VERSIONS = [
    260401, 260400, 260300, 260200, 260102, 12111, 12104, 12103, 12101, 12006, 11904, 11902, 11802,
  ];
  const versionName = (version) =>
    [Math.floor(version / 10000), Math.floor(version / 100) % 100, version % 100]
      .join('.')
      .replace(/\.0$/, '');
  const LABELS = {
    0: 'Ocean',
    1: 'Plains',
    2: 'Desert',
    3: 'Windswept Hills',
    4: 'Forest',
    5: 'Taiga',
    6: 'Swamp',
    7: 'River',
    8: 'Nether Wastes',
    9: 'The End',
    10: 'Frozen Ocean',
    11: 'Frozen River',
    12: 'Snowy Plains',
    14: 'Mushroom Fields',
    16: 'Beach',
    21: 'Jungle',
    23: 'Sparse Jungle',
    24: 'Deep Ocean',
    25: 'Stony Shore',
    26: 'Snowy Beach',
    27: 'Birch Forest',
    29: 'Dark Forest',
    30: 'Snowy Taiga',
    32: 'Old Growth Pine Taiga',
    34: 'Windswept Forest',
    35: 'Savanna',
    36: 'Savanna Plateau',
    37: 'Badlands',
    38: 'Wooded Badlands',
    40: 'Small End Islands',
    41: 'End Midlands',
    42: 'End Highlands',
    43: 'End Barrens',
    44: 'Warm Ocean',
    45: 'Lukewarm Ocean',
    46: 'Cold Ocean',
    48: 'Deep Lukewarm Ocean',
    49: 'Deep Cold Ocean',
    50: 'Deep Frozen Ocean',
    129: 'Sunflower Plains',
    131: 'Windswept Gravelly Hills',
    132: 'Flower Forest',
    140: 'Ice Spikes',
    155: 'Old Growth Birch Forest',
    160: 'Old Growth Spruce Taiga',
    163: 'Windswept Savanna',
    165: 'Eroded Badlands',
    168: 'Bamboo Jungle',
    170: 'Soul Sand Valley',
    171: 'Crimson Forest',
    172: 'Warped Forest',
    173: 'Basalt Deltas',
    174: 'Dripstone Caves',
    175: 'Lush Caves',
    177: 'Meadow',
    178: 'Grove',
    179: 'Snowy Slopes',
    180: 'Jagged Peaks',
    181: 'Frozen Peaks',
    182: 'Stony Peaks',
    183: 'Deep Dark',
    184: 'Mangrove Swamp',
    185: 'Cherry Grove',
    186: 'Pale Garden',
    187: 'Sulfur Caves',
    188: 'Dappled Forest',
    189: 'Ice Caves',
  };
  // Original cartographic palette. The same key is used on both map and locator.
  const COLORS = {
    0: '387391',
    1: '98b869',
    2: 'e3c27d',
    3: '92a192',
    4: '407a53',
    5: '35675e',
    6: '708447',
    7: '49abc7',
    8: 'a74c44',
    9: 'd7d2a3',
    10: '8dbed1',
    11: 'a4d8e7',
    12: 'e2e8db',
    14: 'a76c9c',
    16: 'eadb9f',
    21: '287341',
    23: '65a657',
    24: '285575',
    25: '9c968c',
    26: 'e7dcd1',
    27: '77a764',
    29: '2d533c',
    30: 'a1c3bb',
    32: '446452',
    34: '688b6e',
    35: 'c8b361',
    36: 'ae8d4e',
    37: 'bf6745',
    38: '8c6e41',
    40: '6a6180',
    41: '9b8da4',
    42: 'd0bc96',
    43: '57485d',
    44: '29afac',
    45: '4098ac',
    46: '5073a5',
    48: '277787',
    49: '3a5380',
    50: '5c83a6',
    129: 'bfd35e',
    131: '7e8586',
    132: 'b88097',
    140: 'bcdaeb',
    155: '59895f',
    160: '2c5048',
    163: 'a5a35a',
    165: 'dd8945',
    168: '94bb47',
    170: '71585c',
    171: '8c283f',
    172: '32948c',
    173: '55515d',
    174: '997455',
    175: '6da941',
    177: '89b489',
    178: '8aa998',
    179: 'd2d7d5',
    180: 'bdc9cc',
    181: 'c9e4eb',
    182: 'b0a895',
    183: '234654',
    184: '796031',
    185: 'e3a4b8',
    186: 'a6a7a3',
    187: 'cab846',
    188: '819547',
    189: '8cceee',
  };
  function biomes(version, dim) {
    if (!VERSIONS.includes(version) || ![-1, 0, 1].includes(dim)) return [];
    if (dim === -1) return [8, 170, 171, 172, 173];
    if (dim === 1) return [9, 40, 41, 42, 43];
    const excluded = new Set([8, 9, 40, 41, 42, 43, 170, 171, 172, 173]);
    const last =
      version < 11902
        ? 182
        : version < 12006
          ? 184
          : version < 12104
            ? 185
            : version < 260200
              ? 186
              : version < 260300
                ? 187
                : version < 260400
                  ? 188
                  : 189;
    return Object.keys(LABELS)
      .map(Number)
      .filter((k) => !excluded.has(k) && k <= last)
      .sort((a, b) => LABELS[a].localeCompare(LABELS[b], 'en'));
  }
  function seed(value) {
    if (typeof value !== 'string' || !/^[+-]?\d{1,19}$/.test(value.trim())) {
      throw Error('Enter a signed 64-bit decimal Java seed.');
    }
    const number = BigInt(value.trim());
    if (number < -(1n << 63n) || number >= 1n << 63n)
      throw Error('Seed is outside Java’s signed 64-bit range.');
    return number;
  }
  function integer(n, min, max, name) {
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw Error(name + ' must be an integer from ' + min + ' to ' + max + '.');
    return n;
  }
  const coord = (n, name) => integer(n, -LIMIT, LIMIT, name);
  function validateWorld(world) {
    seed(world.seed);
    if (!biomes(world.version, world.dim).length)
      throw Error('Select a supported Java version and dimension.');
    integer(
      world.y,
      world.dim === 0 ? -64 : 0,
      world.dim === 0 ? 319 : world.dim === -1 ? 127 : 255,
      'Y',
    );
    coord(world.x, 'Center X');
    coord(world.z, 'Center Z');
    integer(world.radius, 8, MAX_RADIUS, 'Radius');
    if (world.border) {
      const b = world.border;
      coord(b.x, 'Border X');
      coord(b.z, 'Border Z');
      integer(b.radius, 1, LIMIT, 'Border radius');
      if (Math.abs(world.x - b.x) > b.radius || Math.abs(world.z - b.z) > b.radius)
        throw Error('Move the map center inside the chosen border.');
    }
    return world;
  }
  function validateQuery(query, world) {
    if (!query || !Array.isArray(query.nodes) || !Array.isArray(query.edges))
      throw Error('Set the regions to find.');
    const { nodes, edges } = query;
    const allowed = biomes(world.version, world.dim);
    integer(nodes.length, 1, 5, 'Regions');
    if (new Set(nodes.map((n) => n.id)).size !== nodes.length)
      throw Error('Give each region a different biome.');
    for (const node of nodes) {
      if (!allowed.includes(node.id)) throw Error('Choose a biome in this version and dimension.');
      integer(node.area, 1, (2 * MAX_RADIUS + 1) ** 2, 'Minimum area');
      integer(node.width, 1, 2 * MAX_RADIUS + 1, 'Width');
      integer(node.depth, 1, 2 * MAX_RADIUS + 1, 'Depth');
    }
    if (!['and', 'or'].includes(query.join)) throw Error('Choose all or any links.');
    if (!['distance', 'area', 'shared'].includes(query.rank)) throw Error('Unknown ranking.');
    integer(query.maxDistance, 0, 2 * MAX_RADIUS, 'Maximum distance');
    const links = new Set();
    for (const e of edges) {
      integer(e.a, 0, nodes.length - 1, 'First region');
      integer(e.b, 0, nodes.length - 1, 'Second region');
      const pair = [Math.min(e.a, e.b), Math.max(e.a, e.b)].join('-');
      if (e.a === e.b || links.has(pair))
        throw Error('Each link must join a different pair of regions.');
      links.add(pair);
      if (!['touch', 'near'].includes(e.type)) throw Error('Unknown link rule.');
      if (e.type === 'near') integer(e.gap, 0, 2 * MAX_RADIUS, 'Maximum gap');
      else {
        integer(e.shared, 1, 4 * (2 * MAX_RADIUS + 1) ** 2, 'Minimum shared length');
        for (const value of [e.minA, e.minB])
          if (!Number.isFinite(value) || value < 0 || value > 100)
            throw Error('A boundary percentage must be between 0 and 100.');
      }
    }
    const covered = new Set([0]);
    for (let i = 0; i < nodes.length; i++)
      for (const e of edges)
        if (covered.has(e.a) || covered.has(e.b)) {
          covered.add(e.a);
          covered.add(e.b);
        }
    if (covered.size !== nodes.length) throw Error('Link every region to the group.');
    return query;
  }
  function grid(bounds, step) {
    const { x0, z0, x1, z1 } = bounds;
    for (const v of [x0, z0, x1, z1]) coord(v, 'Scan boundary');
    integer(step, 1, 2048, 'Cell size');
    if (step & (step - 1) || x1 < x0 || z1 < z0) throw Error('Invalid scan bounds or resolution.');
    const width = Math.ceil((x1 - x0 + 1) / step),
      height = Math.ceil((z1 - z0 + 1) / step);
    if (width * height > MAX_CELLS) throw Error('Scan is too large. Reduce radius or resolution.');
    return { ...bounds, step, width, height };
  }
  function bounds(world) {
    validateWorld(world);
    const { x, z, radius: r } = world;
    const b = world.border || { x: 0, z: 0, radius: LIMIT };
    const x0 = Math.max(x - r, b.x - b.radius, -LIMIT),
      x1 = Math.min(x + r, b.x + b.radius, LIMIT);
    const z0 = Math.max(z - r, b.z - b.radius, -LIMIT),
      z1 = Math.min(z + r, b.z + b.radius, LIMIT);
    return {
      x0,
      z0,
      x1,
      z1,
      clipped: x0 > x - r || z0 > z - r || x1 < x + r || z1 < z + r,
      explicit: world.border
        ? [x0 === b.x - b.radius, x1 === b.x + b.radius, z0 === b.z - b.radius, z1 === b.z + b.radius]
        : [false, false, false, false],
    };
  }
  function plan(world, locate, economy = false) {
    const area = bounds(world);
    const max =
      world.dim === 1 && world.radius > 16384
        ? 257
        : locate
          ? economy
            ? 513
            : 1025
          : economy
            ? 257
            : 513;
    let step = 1;
    while (Math.max(area.x1 - area.x0 + 1, area.z1 - area.z0 + 1) > max * step) step *= 2;
    const fine = grid(area, step);
    if (!locate || Math.max(fine.width, fine.height) < 96) return [fine];
    // Use the coarse raster for a fast exploratory pass only. Re-scan every
    // finer cell so a tiny patch skipped by the overview still has a chance.
    return [grid(area, 4 * step), fine];
  }
  function cellBounds(g, i) {
    const x0 = g.x0 + (i % g.width) * g.step,
      z0 = g.z0 + Math.floor(i / g.width) * g.step;
    return { x0, z0, x1: Math.min(x0 + g.step - 1, g.x1), z1: Math.min(z0 + g.step - 1, g.z1) };
  }
  function center(g, i) {
    const c = cellBounds(g, i);
    return { x: Math.floor((c.x0 + c.x1) / 2), z: Math.floor((c.z0 + c.z1) / 2) };
  }
  function offset(g, x, z) {
    if (x < g.x0 || z < g.z0 || x > g.x1 || z > g.z1) return -1;
    return Math.floor((x - g.x0) / g.step) + Math.floor((z - g.z0) / g.step) * g.width;
  }
  function* tiles(g, side = 64) {
    integer(side, 1, 64, 'Tile size');
    for (let z = 0; z < g.height; z += side)
      for (let x = 0; x < g.width; x += side) {
        yield {
          x,
          z,
          w: Math.min(side, g.width - x),
          h: Math.min(side, g.height - z),
          worldX: g.x0 + x * g.step,
          worldZ: g.z0 + z * g.step,
        };
      }
  }
  function copyTile(samples, g, t, data) {
    if (
      data.length !== t.w * t.h ||
      samples.length !== g.width * g.height ||
      t.x < 0 ||
      t.z < 0 ||
      t.x + t.w > g.width ||
      t.z + t.h > g.height
    )
      throw Error('Invalid generator tile.');
    for (let row = 0; row < t.h; row++)
      samples.set(data.subarray(row * t.w, (row + 1) * t.w), t.x + (t.z + row) * g.width);
  }

  // Label only requested biomes. All tiles were copied into a single raster
  // before this pass, so a tile seam cannot split a connected component.
  function components(samples, g, nodes, origin) {
    const n = g.width * g.height;
    if (samples.length !== n || n > MAX_CELLS) throw Error('Wrong raster size.');
    const ids = new Uint32Array(n),
      queue = new Uint32Array(n),
      wanted = new Uint8Array(256);
    for (const node of nodes) wanted[node.id] = 1;
    const patches = [null];
    const columnWidth = new Int32Array(g.width),
      rowDepth = new Int32Array(g.height);
    for (let i = 0; i < g.width; i++) columnWidth[i] = Math.min(g.step, g.x1 - g.x0 + 1 - i * g.step);
    for (let i = 0; i < g.height; i++) rowDepth[i] = Math.min(g.step, g.z1 - g.z0 + 1 - i * g.step);
    for (let start = 0; start < n; start++) {
      const biome = samples[start];
      if (!wanted[biome] || ids[start]) continue;
      const key = patches.length;
      if (key > MAX_REGIONS)
        throw Error('More than 24,000 patches. Narrow the search area or use Economy.');
      const p = {
        key,
        id: biome,
        x0: Infinity,
        z0: Infinity,
        x1: -Infinity,
        z1: -Infinity,
        area: 0,
        perimeter: 0,
        clipped: false,
        border: false,
        distance: Infinity,
        edgeCells: [],
        shared: new Map(),
      };
      let front = 0,
        back = 1,
        sumX = 0,
        sumZ = 0;
      ids[start] = key;
      queue[0] = start;
      const visit = (adj, len, side) => {
        if (adj < 0) {
          p.perimeter += len;
          if (g.explicit?.[side]) p.border = true;
          else p.clipped = true;
          return true;
        }
        if (samples[adj] !== biome) {
          p.perimeter += len;
          // Only the component discovered second can see the first here.
          // Each shared unit edge is therefore counted exactly once.
          const other = ids[adj];
          if (other) {
            const count = (p.shared.get(other) || 0) + len;
            p.shared.set(other, count);
            patches[other].shared.set(key, count);
          }
          return true;
        }
        if (!ids[adj]) {
          queue[back++] = adj;
          ids[adj] = key;
        }
        return false;
      };
      while (front < back) {
        const i = queue[front++],
          col = i % g.width,
          row = Math.floor(i / g.width);
        const w = columnWidth[col],
          h = rowDepth[row],
          area = w * h;
        const x = g.x0 + col * g.step,
          z = g.z0 + row * g.step;
        const sampleX = x + Math.floor((w - 1) / 2),
          sampleZ = z + Math.floor((h - 1) / 2);
        p.area += area;
        sumX += (x + (w - 1) / 2) * area;
        sumZ += (z + (h - 1) / 2) * area;
        p.x0 = Math.min(p.x0, x);
        p.x1 = Math.max(p.x1, x + w - 1);
        p.z0 = Math.min(p.z0, z);
        p.z1 = Math.max(p.z1, z + h - 1);
        const squared = (sampleX - origin.x) ** 2 + (sampleZ - origin.z) ** 2;
        if (squared < p.distance) {
          p.distance = squared;
          p.nearX = sampleX;
          p.nearZ = sampleZ;
        }
        let edge = visit(col ? i - 1 : -1, h, 0);
        edge = visit(col + 1 < g.width ? i + 1 : -1, h, 1) || edge;
        edge = visit(row ? i - g.width : -1, w, 2) || edge;
        edge = visit(row + 1 < g.height ? i + g.width : -1, w, 3) || edge;
        if (edge) p.edgeCells.push(i);
      }
      p.distance = Math.sqrt(p.distance);
      p.width = p.x1 - p.x0 + 1;
      p.depth = p.z1 - p.z0 + 1;
      // Use a real sample near the area centroid, which may itself be a hole.
      const xMean = sumX / p.area,
        zMean = sumZ / p.area;
      let best = Infinity;
      for (let j = 0; j < back; j++) {
        const col = queue[j] % g.width,
          row = Math.floor(queue[j] / g.width);
        const x = g.x0 + col * g.step + Math.floor((columnWidth[col] - 1) / 2);
        const z = g.z0 + row * g.step + Math.floor((rowDepth[row] - 1) / 2);
        const d = (x - xMean) ** 2 + (z - zMean) ** 2;
        if (d < best) {
          p.x = x;
          p.z = z;
          best = d;
        }
      }
      patches.push(p);
    }
    return { ids, patches };
  }
  // Minimum count of intervening blocks on a four-neighbour path. Diagonally
  // adjacent cells have a gap of one. Nested boxes only give a lower bound.
  function boxGap(a, b) {
    return Math.max(
      0,
      Math.max(0, b.x0 - a.x1, a.x0 - b.x1) + Math.max(0, b.z0 - a.z1, a.z0 - b.z1) - 1,
    );
  }
  function tree(g, cells) {
    const node = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, count: cells.length };
    for (const i of cells) {
      const c = cellBounds(g, i);
      node.x0 = Math.min(node.x0, c.x0);
      node.z0 = Math.min(node.z0, c.z0);
      node.x1 = Math.max(node.x1, c.x1);
      node.z1 = Math.max(node.z1, c.z1);
    }
    if (cells.length <= 12) node.cells = cells;
    else {
      const useX = node.x1 - node.x0 >= node.z1 - node.z0;
      cells.sort(useX ? (a, b) => (a % g.width) - (b % g.width) : (a, b) => a - b);
      const mid = cells.length >> 1;
      node.left = tree(g, cells.slice(0, mid));
      node.right = tree(g, cells.slice(mid));
    }
    return node;
  }
  const BUDGET = Symbol('bounded work');
  function gap(g, a, b, limit, meter = { work: 1500000 }) {
    if (a.shared.has(b.key)) return 0;
    if (!limit || boxGap(a, b) > limit) return null;
    a.tree ??= tree(g, a.edgeCells);
    b.tree ??= tree(g, b.edgeCells);
    let best = limit + 1;
    function check(u, v) {
      if (best <= 1 || boxGap(u, v) >= best) return;
      if (--meter.work < 0) throw BUDGET;
      if (u.cells && v.cells) {
        for (const i of u.cells) {
          const c = cellBounds(g, i);
          for (const j of v.cells) {
            if (--meter.work < 0) throw BUDGET;
            best = Math.min(best, boxGap(c, cellBounds(g, j)));
            if (best <= 1) return;
          }
        }
        return;
      }
      if (u.cells || (!v.cells && u.count < v.count)) [u, v] = [v, u];
      let first = u.left,
        second = u.right;
      if (boxGap(first, v) > boxGap(second, v)) [first, second] = [second, first];
      check(first, v);
      check(second, v);
    }
    check(a.tree, b.tree);
    return best <= limit ? best : null;
  }
  function relation(g, a, b, e, meter) {
    const shared = a.shared.get(b.key) || 0;
    const pctA = (100 * shared) / a.perimeter,
      pctB = (100 * shared) / b.perimeter;
    const blocks = e.type === 'near' ? gap(g, a, b, e.gap, meter) : shared ? 0 : null;
    const pass =
      e.type === 'near' ? blocks !== null : shared >= e.shared && pctA >= e.minA && pctB >= e.minB;
    return { a: e.a, b: e.b, type: e.type, pass, shared, pctA, pctB, gap: blocks };
  }
  function plain(p) {
    const { edgeCells, tree, shared, ...summary } = p;
    return summary;
  }
  function fits(p, n, q) {
    return (
      p.id === n.id &&
      p.area >= n.area &&
      p.width >= n.width &&
      p.depth >= n.depth &&
      (!q.closed || !p.clipped) &&
      (!q.maxDistance || p.distance <= q.maxDistance)
    );
  }
  function compare(rank) {
    return (a, b) =>
      (rank === 'area'
        ? b.area - a.area
        : rank === 'shared'
          ? b.shared - a.shared
          : a.distance - b.distance) ||
      a.distance - b.distance ||
      b.area - a.area ||
      b.shared - a.shared ||
      a.parts[0].key - b.parts[0].key;
  }
  function match(samples, g, world, query, options = {}) {
    validateQuery(query, world);
    const { ids, patches } = components(samples, g, query.nodes, world);
    const pools = query.nodes.map((n, i) =>
      patches
        .slice(1)
        .filter(
          (p) =>
            fits(p, n, query) &&
            (!options.patchFilter || options.patchFilter(p, i, ids)) &&
            (!options.anchors || p.key === ids[offset(g, options.anchors[i].x, options.anchors[i].z)]),
        )
        .sort((a, b) => a.distance - b.distance || b.area - a.area),
    );
    const included = pools.map((pool) => new Set(pool.map((p) => p.key)));
    const order = [];
    while (order.length < query.nodes.length) {
      const next = pools
        .map((pool, i) => ({
          i,
          size: pool.length,
          linked: query.edges.some(
            (e) => (e.a === i && order.includes(e.b)) || (e.b === i && order.includes(e.a)),
          ),
        }))
        .filter((o) => !order.includes(o.i))
        .sort((a, b) => Number(b.linked) - Number(a.linked) || a.size - b.size)[0];
      order.push(next.i);
    }
    const meter = { work: options.work ?? 1500000, groups: options.groups ?? 180000 };
    const matches = [],
      selected = [],
      compareMatch = compare(query.rank);
    let limited = false,
      found = 0;
    function visit(depth, links) {
      if (depth === order.length) {
        if (
          !links.length ||
          (query.join === 'and' ? links.every((l) => l.pass) : links.some((l) => l.pass))
        ) {
          found++;
          const item = {
            parts: selected.map(plain),
            links: [...links].sort((a, b) => a.a - b.a || a.b - b.b),
            distance: Math.max(...selected.map((p) => p.distance)),
            area: selected.reduce((s, p) => s + p.area, 0),
            shared: links.reduce((s, l) => s + l.shared, 0),
            clipped: selected.some((p) => p.clipped),
            border: selected.some((p) => p.border),
          };
          matches.push(item);
          matches.sort(compareMatch);
          if (matches.length > MAX_GROUPS) matches.pop();
        }
        return;
      }
      const index = order[depth];
      const tests = query.edges.filter((e) =>
        e.a === index ? selected[e.b] : e.b === index && selected[e.a],
      );
      const contact = query.join === 'and' && tests.find((e) => e.type === 'touch');
      let pool = pools[index];
      if (contact) {
        const other = selected[contact.a === index ? contact.b : contact.a];
        pool = Array.from(other.shared.keys())
          .filter((k) => included[index].has(k))
          .map((k) => patches[k]);
      }
      for (const p of pool) {
        if (--meter.groups < 0) throw BUDGET;
        selected[index] = p;
        const nextLinks = [...links];
        let ok = true;
        for (const e of tests) {
          const link = relation(g, selected[e.a], selected[e.b], e, meter);
          if (query.join === 'and' && !link.pass) {
            ok = false;
            break;
          }
          nextLinks.push(link);
        }
        if (ok) visit(depth + 1, nextLinks);
        selected[index] = null;
      }
    }
    try {
      if (pools.every((pool) => pool.length)) visit(0, []);
    } catch (err) {
      if (err !== BUDGET) throw err;
      limited = true;
    }
    return { ids, matches, limited, found, patchCount: patches.length - 1 };
  }
  function refineWindow(g, group, economy = false) {
    const limit = economy ? 513 : 1025;
    const margin = Math.max(8, g.step * 3);
    const x0 = Math.max(g.x0, Math.min(...group.parts.map((p) => p.x0)) - margin);
    const z0 = Math.max(g.z0, Math.min(...group.parts.map((p) => p.z0)) - margin);
    const x1 = Math.min(g.x1, Math.max(...group.parts.map((p) => p.x1)) + margin);
    const z1 = Math.min(g.z1, Math.max(...group.parts.map((p) => p.z1)) + margin);
    if (x1 - x0 + 1 > limit || z1 - z0 + 1 > limit) return null;
    return grid(
      {
        x0,
        z0,
        x1,
        z1,
        clipped: g.clipped,
        explicit: [x0 === g.x0, x1 === g.x1, z0 === g.z0, z1 === g.z1].map(
          (v, i) => !!(v && g.explicit?.[i]),
        ),
      },
      1,
    );
  }
  const api = {
    LIMIT,
    MAX_RADIUS,
    MAX_CELLS,
    MAX_GROUPS,
    VERSIONS,
    versionName,
    LABELS,
    COLORS,
    biomes,
    seed,
    validateWorld,
    validateQuery,
    grid,
    bounds,
    plan,
    cellBounds,
    center,
    offset,
    tiles,
    copyTile,
    components,
    gap,
    relation,
    match,
    refineWindow,
    compare,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SeedEngine = api;
})(globalThis);
