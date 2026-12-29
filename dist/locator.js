'use strict';
let resumeAt = 0,
  job,
  watchdog,
  paused = false,
  results = [],
  cursor = 0,
  searchWorld;
const node = (id) => ({ id, area: 1, width: 1, depth: 1 }),
  edge = (a, b) => ({ a, b, type: 'touch', gap: 64, minA: 0, minB: 0, shared: 1 });
function initial() {
  return {
    nodes: [node(w.dim === 0 ? 1 : w.dim === 1 ? 42 : 8)],
    edges: [],
    join: 'and',
    rank: 'distance',
    closed: false,
    maxDistance: 0,
    step: 0,
    feature: -1,
    only: false,
    at: false,
    count: 1,
    range: 300,
    min: 60,
    max: 105,
    flat: 12,
    terrain: false,
    nether: -1,
    batch: 1,
    island: false,
    landMin: 256,
    landMax: 200000,
    randomize: false,
    target: 'center',
    variety: 1,
  };
}
function locatorUI() {
  if (!query) query = initial();
  query = { ...initial(), ...query };
  try {
    E.validateQuery(query, w);
  } catch {
    query = initial();
  }
  const q = query,
    abc = 'ABCDE',
    adv = advanced,
    ow = w.dim === 0,
    ids = types(w);
  const field = (id, title, key, dict) => select(id, title, q[key], dict);
  const fields = (id, label, min, max) => input(id, label, q[id], min, max);
  const opts = biomeList(),
    names = q.nodes.map((n, i) => [i, abc[i] + ' · ' + E.LABELS[n.id]]);
  const regions = q.nodes
    .map(
      (n, i) =>
        '<div class="group">' +
        (adv
          ? '<div class="row"><h3>Region ' +
            abc[i] +
            '</h3>' +
            (i ? '<button class="link" data-remove="' + i + '">Remove</button>' : '') +
            '</div>'
          : '') +
        select('bio' + i, 'Biome', n.id, opts) +
        input('size' + i, 'Minimum area (blocks²)', n.area, 1, 17180131329) +
        (adv
          ? '<div class="pair">' +
            input('width' + i, 'Min width', n.width, 1, 131073) +
            input('depth' + i, 'Min depth', n.depth, 1, 131073) +
            '</div>'
          : '') +
        '</div>',
    )
    .join('');
  const links = q.edges
    .map(
      (e, i) =>
        '<div class="group"><div class="row"><h3>Boundary ' +
        (i + 1) +
        '</h3><button data-drop="' +
        i +
        '" class="link">Remove</button></div><div class="pair">' +
        select('a' + i, 'First', e.a, names) +
        select('b' + i, 'Second', e.b, names) +
        '</div>' +
        select('relation' + i, 'Relationship', e.type, [
          ['touch', 'Touching'],
          ['near', 'Near each other'],
        ]) +
        (e.type === 'touch'
          ? input('length' + i, 'Shared edge (blocks)', e.shared, 1, 1e10) +
            '<div class="pair">' +
            input('pctA' + i, 'First edge %', e.minA, 0, 100) +
            input('pctB' + i, 'Second edge %', e.minB, 0, 100) +
            '</div>'
          : input('gap' + i, 'Maximum gap (blocks)', e.gap, 0, 131072)) +
        '</div>',
    )
    .join('');
  const presets = [
    [0, 'Custom'],
    [1, 'Nearest ' + F[ids[ow ? 1 : 0]][0]],
    ...(ow
      ? [
          [2, 'Forest by a river'],
          [3, 'Plains near a village'],
          [4, 'Level building site'],
          [5, 'Village cluster'],
          [6, 'Three adjoining biomes'],
          ...(w.version >= 12006 ? [[7, 'Cherry grove seeds']] : []),
          [8, 'Small plains island'],
        ]
      : []),
  ];
  $('locatorPanel').innerHTML =
    '<div class="section"><div class="row"><h2>Seed Locator</h2><button class="link" id="resetQuery">Reset</button></div><div class="segment"><button id="basic" class="' +
    (!adv ? 'active' : '') +
    '">Basic</button><button id="advanced" class="' +
    (adv ? 'active' : '') +
    '">Advanced</button></div>' +
    select('preset', 'Preset', 0, presets) +
    '<div class="pair">' +
    select('target', 'Search from', q.target, [
      ['center', 'Map center'],
      ['origin', 'Origin'],
      ...(ow ? [['spawn', 'Est. spawn']] : []),
    ]) +
    input('radius', 'Radius', w.radius, 8, E.MAX_RADIUS) +
    '</div>' +
    select('searchType', 'Find', q.only ? 1 : 0, [
      [0, 'Biome patches'],
      [1, 'Structures'],
    ]) +
    (!q.only ? regions : '') +
    (adv && !q.only
      ? (q.nodes.length < 5 ? '<button id="addBiome">Add biome</button>' : '') +
        links +
        (q.nodes.length > 1
          ? '<button id="addLink">Add boundary</button>' +
            field('join', 'Match', 'join', [
              ['and', 'All boundaries'],
              ['or', 'Any boundary'],
            ])
          : '') +
        field('rank', 'Sort by', 'rank', [
          ['distance', 'Nearest edge'],
          ['area', 'Largest area'],
          ['shared', 'Most shared edge'],
        ]) +
        fields('maxDistance', 'Max edge distance · 0 for any', 0, 131072) +
        toggle('closed', 'Exclude clipped patches', q.closed) +
        toggle('at', 'Region A contains the target', q.at) +
        fields('variety', 'Min distinct biomes in scan', 1, 40)
      : '') +
    (q.only || adv
      ? field('feature', q.only ? 'Structure' : 'Near region A', 'feature', [
          ...(!q.only ? [[-1, 'No structure required']] : []),
          ...ids.map((i) => [i, F[i][0]]),
        ])
      : '') +
    (adv && q.feature !== -1
      ? '<div class="pair">' +
        fields('count', 'Min count', 1, 20) +
        fields('range', 'Within blocks', 0, 6000) +
        '</div><p>Distances use the center sample of region A or the selected structure, which counts as one.</p>'
      : '') +
    (adv && ow && !q.only
      ? toggle('island', 'Region A on an island', q.island) +
        (q.island
          ? '<div class="pair">' +
            fields('landMin', 'Min land area', 1, 17180131329) +
            fields('landMax', 'Max land area', 1, 17180131329) +
            '</div><p>Estimates enclosed land in blocks² from ocean biome boundaries at this Y. Rivers count as land. Scan edges are excluded.</p>'
          : '')
      : '') +
    (adv && ow
      ? toggle('terrain', 'Estimated terrain limits', q.terrain) +
        (q.terrain
          ? '<div class="pair">' +
            fields('min', 'Min height', -64, 319) +
            fields('max', 'Max height', -64, 319) +
            '</div>' +
            fields('flat', 'Max height spread', 0, 384) +
            '<p>Checks solid base noise at nine points across 32 blocks. Water, trees and surface decoration can differ.</p>'
          : '') +
        field('nether', 'Nether biome at 1:8', 'nether', [
          [-1, 'Any'],
          ...E.biomes(w.version, -1).map((i) => [i, E.LABELS[i]]),
        ])
      : '') +
    (adv && !q.only
      ? field('step', 'Sample spacing', 'step', [
          [0, 'Automatic'],
          ...[1, 2, 4, 8, 16, 32, 64, 128, 256].map((i) => [i, i + ' blocks']),
        ])
      : '') +
    (adv
      ? fields('batch', 'Seeds to check', 1, 128) +
        toggle('randomize', 'Random seeds', q.randomize) +
        '<p>By default, checks consecutive seeds starting here. Stops at 12 matching seeds, 8.5 million samples or 30 seconds.</p>'
      : '') +
    toggle('economy', 'Lower CPU usage', economy) +
    '<p id="estimate"></p><div id="runbar" class="row"><button class="primary" id="scan">Find locations</button><button id="pause" hidden>Pause</button><button id="cancel" hidden>Cancel</button></div><progress id="progress" hidden max="1"></progress><p id="message" role="status"></p><div class="row wrap" id="batchTools" hidden><button id="more">Search more</button><button id="copySeeds">Copy seeds</button></div><div class="flow" id="results"></div></div>';
  const bind = (id, fn) => {
    if ($(id)) on(id, fn);
  };
  bind('basic', () => {
    if (advanced) {
      const base = initial();
      base.nodes = [node(q.nodes[0].id)];
      base.nodes[0].area = q.nodes[0].area;
      base.only = q.only;
      base.feature = q.only ? q.feature : -1;
      query = base;
      advanced = false;
      redrawQuery();
    }
  });
  bind('advanced', () => {
    advanced = true;
    redrawQuery();
  });
  bind('resetQuery', () => {
    query = initial();
    redrawQuery();
  });
  bind('addBiome', () => {
    const j = q.nodes.length;
    const next = opts.find(([id]) => !q.nodes.some((n) => n.id === id));
    if (!next) return;
    q.nodes.push(node(next[0]));
    q.edges.push(edge(j - 1, j));
    redrawQuery();
  });
  bind('addLink', () => {
    for (let i = 0; i < q.nodes.length; i++)
      for (let j = i + 1; j < q.nodes.length; j++)
        if (!q.edges.some((e) => [e.a, e.b].includes(i) && [e.a, e.b].includes(j))) {
          q.edges.push(edge(i, j));
          redrawQuery();
          return;
        }
    toast('All pairs are linked.');
  });
  for (const b of $('locatorPanel').querySelectorAll('[data-remove]'))
    b.onclick = () => {
      const i = +b.dataset.remove;
      q.nodes.splice(i, 1);
      q.edges = q.edges.filter((e) => e.a !== i && e.b !== i);
      for (const e of q.edges) {
        if (e.a > i) e.a--;
        if (e.b > i) e.b--;
      }
      redrawQuery();
    };
  for (const b of $('locatorPanel').querySelectorAll('[data-drop]'))
    b.onclick = () => {
      q.edges.splice(+b.dataset.drop, 1);
      redrawQuery();
    };
  bind('more', () => runSearch(null, true));
  bind('copySeeds', () => copy([...new Set(results.map((r) => r.w.seed))].join('\n')));
  bind('scan', () => runSearch());
  bind('cancel', () => stopScan('Search cancelled.'));
  bind('pause', () => {
    paused = !paused;
    job?.postMessage({ type: paused ? 'pause' : 'resume' });
    $('pause').textContent = paused ? 'Resume' : 'Pause';
    $('message').textContent = paused ? 'Pausing after the current tile…' : 'Resuming…';
  });
  $('locatorPanel').onchange = (e) => {
    const id = e.target.id;
    stopScan();
    clearResults();
    if (id !== 'preset') $('preset').value = 0;
    if (id === 'preset') return preset(+e.target.value);
    if (id === 'searchType') {
      q.only = !!+e.target.value;
      if (q.only) {
        q.island = false;
        q.edges = [];
        q.nodes = [q.nodes[0]];
        q.step = 0;
      }
      q.feature = q.only ? ids[ow ? 1 : 0] : -1;
      return redrawQuery();
    }
    readQuery();
    if (['terrain', 'feature', 'island'].includes(id) || /^(relation|bio)/.test(id)) locatorUI();
    estimateScan();
    remember();
  };
  estimateScan();
}
function estimateScan() {
  try {
    const g = E.plan(w, true, economy).at(-1);
    $('scan').textContent = query.batch > 1 || query.randomize ? 'Find seeds' : 'Find locations';
    $('estimate').textContent = query.only
      ? 'Checks predicted starts inside the square search area.'
      : 'Samples every ' +
        (query.step || g.step) +
        ' blocks at Y ' +
        w.y +
        '. Narrow patches may be missed.';
  } catch (e) {
    $('estimate').textContent = e.message;
  }
}
function readQuery() {
  const q = query;
  for (const k of [
    'target',
    'join',
    'rank',
    'step',
    'feature',
    'count',
    'range',
    'min',
    'max',
    'flat',
    'nether',
    'batch',
    'maxDistance',
    'variety',
    'closed',
    'at',
    'terrain',
    'island',
    'landMin',
    'landMax',
    'randomize',
  ]) {
    const el = $(k);
    if (el && $('locatorPanel').contains(el))
      q[k] =
        el.type === 'checkbox'
          ? el.checked
          : ['target', 'join', 'rank'].includes(k)
            ? el.value
            : +el.value;
  }
  q.nodes.forEach((n, i) => {
    for (const [key, id] of Object.entries({ id: 'bio', area: 'size', width: 'width', depth: 'depth' }))
      if ($(id + i)) n[key] = +$(id + i).value;
  });
  q.edges.forEach((e, i) => {
    for (const [key, id] of Object.entries({
      a: 'a',
      b: 'b',
      type: 'relation',
      shared: 'length',
      minA: 'pctA',
      minB: 'pctB',
      gap: 'gap',
    }))
      if ($(id + i)) e[key] = key === 'type' ? $(id + i).value : +$(id + i).value;
  });
  w.radius = +$('radius').value;
  economy = $('economy').checked;
}
function redrawQuery() {
  stopScan();
  clearResults();
  locatorUI();
  remember();
}
function preset(id) {
  if (!id) return;
  const q = initial();
  advanced = id > 1;
  if (id === 1 || id === 5) {
    q.only = true;
    q.feature = w.dim === 0 ? 5 : types(w)[0];
    if (id === 5) {
      q.count = 3;
      q.range = 800;
    }
  }
  if (id === 2 || id === 6) {
    q.nodes = [node(4), node(7)];
    q.edges = [edge(0, 1)];
    if (id === 6) {
      q.nodes.push(node(1));
      q.edges.push(edge(1, 2));
    }
  }
  if (id === 3) q.feature = 5;
  if (id === 4) {
    q.terrain = true;
    q.nodes[0].area = 8192;
    q.flat = 6;
  }
  if (id === 8) {
    q.island = true;
    q.step = 8;
    q.batch = 8;
    q.landMax = 120000;
  }
  if (id === 7) {
    q.nodes = [node(185)];
    q.batch = 16;
    q.step = 8;
  }
  query = q;
  redrawQuery();
  $('preset').value = id;
}
function clearResults() {
  resumeAt = 0;
  if ($('batchTools')) $('batchTools').hidden = true;
  results = [];
  focusGroup = null;
  resultGeo = null;
  $('resultbar').hidden = true;
  if ($('results')) $('results').innerHTML = '';
  if ($('message')) $('message').textContent = '';
  paint();
}
function stopScan(msg) {
  if (job) job.terminate();
  job = null;
  clearTimeout(watchdog);
  paused = false;
  if ($('scan')) {
    $('scan').disabled = false;
    $('pause').hidden = $('cancel').hidden = $('progress').hidden = true;
    if (msg) $('message').textContent = msg;
  }
}
function runSearch(focus = null, more = false) {
  try {
    readQuery();
    E.validateWorld(w);
    E.validateQuery(query, w);
    if (!focus && !more) {
      searchWorld = structuredClone(w);
      clearResults();
    }
    $('batchTools').hidden = true;
    const then = performance.now();
    if (focus && query.island)
      throw Error('Use single-block spacing over the full island to keep its coastline in view.');
    stopScan();
    remember();
    const sw = focus
      ? { ...searchWorld, seed: results[cursor].w.seed }
      : { ...searchWorld, seed: String(BigInt.asIntN(64, BigInt(searchWorld.seed) + BigInt(resumeAt))) };
    const worker = (job = new Worker('seed-worker.js'));
    $('pause').hidden = $('cancel').hidden = $('progress').hidden = false;
    $('pause').textContent = 'Pause';
    $('scan').disabled = true;
    $('progress').value = 0;
    $('message').textContent = 'Checking this area…';
    watchdog = setTimeout(
      () => stopScan('Time limit reached. Try a smaller radius or larger sample spacing.'),
      33000,
    );
    worker.onerror = (e) => stopScan(e.message || 'Search error.');
    worker.onmessage = ({ data: m }) => {
      if (job !== worker) return;
      if (m.type === 'progress') {
        $('message').textContent = m.phase + ' · ' + num(m.count) + ' samples';
        $('progress').value = m.progress;
      }
      if (m.type === 'paused') $('message').textContent = 'Paused. The time limit stays active.';
      if (m.type === 'error') stopScan(m.message);
      if (m.type === 'hits') {
        if (focus) clearResults();
        for (const match of m.matches) results.push({ w: m.w, g: m.g, match, ids: m.ids });
        if (results.length === m.matches.length) chooseResult(0);
        else showResults();
      }
      if (m.type === 'complete') {
        const text =
          m.scanned +
          ' seed' +
          (m.scanned === 1 ? '' : 's') +
          ' checked · ' +
          num(m.found) +
          (m.found === 1 ? ' match' : ' matches') +
          (m.limited ? ' · Partial results, limit reached.' : '') +
          (m.found ? '' : ' · Broaden the radius or loosen a rule.');
        stopScan(text);
        if (!focus && query.batch > 1) {
          resumeAt += m.scanned;
          const seconds = Math.max(0.001, (performance.now() - then) / 1000);
          $('message').textContent =
            text +
            ' · ' +
            (m.scanned / seconds).toFixed(1) +
            ' seeds/s' +
            (more ? ' · ' + resumeAt + ' total' : '');
          $('batchTools').hidden = false;
          $('more').disabled = results.length >= 120 || !m.scanned;
          $('copySeeds').disabled = !results.length;
        }
        if (results.length) $('results').scrollIntoView({ block: 'nearest' });
      }
    };
    worker.postMessage({ type: 'run', world: sw, query, economy, focus });
  } catch (e) {
    $('message').textContent = e.message;
    toast(e.message);
  }
}
function showResults() {
  $('results').innerHTML = results
    .map(({ match: m, g, w: v }, i) => {
      const p = m.parts[0];
      return (
        '<div class="card ' +
        (cursor === i ? 'sel' : '') +
        '"><button data-index="' +
        i +
        '">' +
        (p.type != null ? F[p.type][0] : m.parts.map((t) => E.LABELS[t.id]).join(' + ')) +
        '<small>X ' +
        p.x +
        ' · Z ' +
        p.z +
        ' · ' +
        num(m.distance) +
        ' m to ' +
        (p.type != null ? 'start' : 'edge') +
        '</small>' +
        (query.batch > 1 || query.randomize ? '<small>Seed ' + esc(v.seed) + '</small>' : '') +
        '</button></div>' +
        (cursor === i
          ? '<div class="flow">' +
            (p.type == null
              ? '<small>' +
                m.parts
                  .map(
                    (t, j) =>
                      'ABCDE'[j] +
                      ' · ' +
                      num(t.area) +
                      ' blocks² · ' +
                      t.width +
                      ' × ' +
                      t.depth +
                      ' · X ' +
                      t.x +
                      ' Z ' +
                      t.z +
                      (t.clipped ? ' · clipped' : '') +
                      (t.border ? ' · border' : ''),
                  )
                  .join('<br>') +
                '<br>Sample spacing ' +
                g.step +
                ' block(s)</small>'
              : '') +
            m.links
              .map(
                (l) =>
                  '<small>' +
                  'ABCDE'[l.a] +
                  ' / ' +
                  'ABCDE'[l.b] +
                  ' · ' +
                  (l.type === 'near'
                    ? l.gap + ' block gap'
                    : l.shared +
                      ' shared blocks · ' +
                      l.pctA.toFixed(2) +
                      '% / ' +
                      l.pctB.toFixed(2) +
                      '%') +
                  (l.pass ? '' : ' · unmet') +
                  '</small>',
              )
              .join('') +
            (p.land ? '<small>Island · ' + num(p.land) + ' blocks²</small>' : '') +
            (p.estimatedY != null
              ? '<small>Estimated Y ' + p.estimatedY + ' · spread ' + p.relief + '</small>'
              : '') +
            (m.feature
              ? '<button id="nearFeature">' +
                F[m.feature.type][0] +
                ' · ' +
                m.feature.x +
                ', ' +
                m.feature.z +
                '</button>'
              : '') +
            (query.batch > 1 || query.randomize
              ? '<div class="row wrap"><button id="copySeed">Copy seed</button><button id="starSeed">' +
                (current() ? 'Saved' : 'Save seed') +
                '</button></div>'
              : '') +
            '<div class="row wrap"><button id="copyResult">Copy X Z</button>' +
            (p.type != null ? '<button id="featureInfo">Details</button>' : '') +
            (p.type == null ? '<button id="edgePoint">Nearest edge</button>' : '') +
            '</div>' +
            (p.type == null && g.step > 1 && !query.island
              ? '<button id="refine">Recheck every block</button>'
              : '') +
            '</div>'
          : '')
      );
    })
    .join('');
  for (const b of $('results').querySelectorAll('[data-index]'))
    b.onclick = () => chooseResult(+b.dataset.index);
  const m = results[cursor].match,
    p = m.parts[0];
  if ($('copySeed')) {
    on('copySeed', () => copy(w.seed));
    on('starSeed', () => {
      if (current()) return nameSeed(current());
      worldRecord();
      storeNotes();
      $('starSeed').textContent = 'Saved';
      toast('Seed saved to this browser');
    });
  }
  on('copyResult', () => copy(p.x + ' ' + p.z));
  if ($('featureInfo')) on('featureInfo', () => inspect(p));
  if ($('edgePoint')) on('edgePoint', () => jump({ x: p.nearX, z: p.nearZ }));
  if ($('nearFeature'))
    on('nearFeature', () => {
      jump(m.feature);
      inspect(m.feature);
    });
  if ($('refine')) on('refine', () => runSearch(m));
  $('resultbar').innerHTML =
    '<button id="prev">Previous</button><span>' +
    (cursor + 1) +
    ' / ' +
    results.length +
    '</span><button id="next">Next</button>';
  $('resultbar').hidden = !!tool;
  on('prev', () => chooseResult(cursor - 1));
  on('next', () => chooseResult(cursor + 1));
}
function chooseResult(i) {
  if (!results.length) return;
  cursor = (i + results.length) % results.length;
  const { match: m, w: v, ids, g } = results[cursor],
    p = m.parts[0];
  focusGroup = m;
  resultGeo = null;
  w.seed = v.seed;
  $('seed').value = v.seed;
  $('save').classList.toggle('active', !!current());
  const f = m.feature || p;
  if (f.type != null && !active.includes(f.type)) {
    active.push(f.type);
    renderFeatures();
  }
  if (ids) {
    const pic = document.createElement('canvas');
    pic.width = g.width;
    pic.height = g.height;
    const co = pic.getContext('2d'),
      data = co.createImageData(g.width, g.height),
      keys = new Set(m.parts.map((t) => t.key));
    for (let j = 0; j < ids.length; j++)
      if (keys.has(ids[j])) {
        const edge = [j - 1, j + 1, j - g.width, j + g.width].some((k) => ids[k] !== ids[j]);
        data.data.set([255, 246, 133, edge ? 245 : 72], j * 4);
      }
    co.putImageData(data, 0, 0);
    resultGeo = { pic, g, key: configKey(w) };
  }
  zoom = clamp(
    Math.min(width, height) /
      Math.max(480, ...m.parts.map((t) => Math.max(t.width || 0, t.depth || 0) * 1.4)),
    0.04,
    3,
  );
  jump({ x: p.x, z: p.z });
  showResults();
}
