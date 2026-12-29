'use strict';
const $ = (s) => document.getElementById(s),
  on = (id, fn) => ($(id).onclick = fn),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    ),
  num = (n) => Math.round(n).toLocaleString('en-US'),
  option = (id, val, label) =>
    '<option value="' + esc(id) + '" ' + (id == val ? 'selected' : '') + '>' + esc(label) + '</option>';
const toggle = (id, txt, val) =>
  '<label class="toggle">' +
  txt +
  '<input type="checkbox" role="switch" id="' +
  id +
  '" ' +
  (val ? 'checked' : '') +
  '></label>';
const input = (id, label, v, min = -E.LIMIT, max = E.LIMIT) =>
  '<label>' +
  label +
  '<input type="number" id="' +
  id +
  '" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  esc(v) +
  '"></label>';
const select = (id, label, val, list) =>
  '<label>' +
  label +
  '<select id="' +
  id +
  '">' +
  list.map(([v, l]) => option(v, val, l)).join('') +
  '</select></label>';
const biomeList = () => E.biomes(w.version, w.dim).map((id) => [id, E.LABELS[id]]);
const dimensions = { 0: 'Overworld', '-1': 'Nether', 1: 'The End' };
const defaults = { seed: '42', version: 260401, dim: 0, y: 64, x: 0, z: 0, radius: 1024, border: null };
let w = { ...defaults },
  zoom = 1 / 3,
  angle = 0,
  active = [0, 5, 11, 8, 13, 18, 19, 21],
  mode = -1,
  palette = 0,
  slime = false,
  grid = 0,
  high = [],
  notesVisible = true,
  loc = false,
  saved = [],
  recents = [],
  query,
  economy = false,
  advanced = false;
const storageKey = 'msm-settings-v1',
  libKey = 'msm-library-v1';
const current = () => saved.find((s) => configKey(s.w) === configKey(w));
let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3400);
}
function modal(title, body) {
  $('dialogTitle').textContent = title;
  $('content').innerHTML = body;
  if (!$('modal').open) $('modal').showModal();
}
function closeModal() {
  $('modal').close();
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    modal('Copy this text', '<textarea rows="4" readonly>' + esc(text) + '</textarea>');
    $('content').firstChild.select();
  }
}
function remember() {
  try {
    if (!$('remember').checked) {
      localStorage.removeItem(storageKey);
      return;
    }
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        w,
        zoom,
        angle,
        active,
        palette,
        slime,
        mode,
        high,
        grid,
        query,
        economy,
        advanced,
        recents,
      }),
    );
  } catch {
    toast('Settings could not be saved in this browser.');
  }
}
function storeNotes() {
  try {
    validateNotes(saved);
    localStorage.setItem(libKey, JSON.stringify(saved));
  } catch {
    toast('Library could not be saved. Export a backup.');
  }
  $('save').classList.toggle('active', !!current());
}
function worldRecord() {
  let r = current();
  if (!r) {
    r = { name: 'Seed ' + w.seed, w: structuredClone(w), notes: [], done: [] };
    saved.unshift(r);
  }
  return r;
}
const versionId = (s) =>
  E.VERSIONS.find((v) => E.versionName(v) === s || String(v) === s) ||
  E.VERSIONS.filter((v) => E.versionName(v).split('.').slice(0, 2).join('.') === s).at(-1);
function restoreWorld() {
  try {
    saved = validateNotes(JSON.parse(localStorage.getItem(libKey) || '[]'));
  } catch {
    toast('Local library unavailable.');
  }
  try {
    const old = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (old) {
      E.validateWorld(old.w);
      w = old.w;
      zoom = clamp(+old.zoom || zoom, 1 / 100, 32);
      angle = +old.angle || 0;
      active = old.active.filter((i) => F[i]);
      palette = +old.palette || 0;
      slime = !!old.slime;
      mode = old.mode;
      grid = old.grid;
      high = old.high;
      query = old.query;
      economy = old.economy;
      advanced = old.advanced;
      recents = old.recents || [];
      $('remember').checked = true;
    }
  } catch {
    w = { ...defaults };
  }
  const [page, search] = location.hash.slice(1).split('?');
  loc = page === 'locator';
  if (!search) return;
  try {
    const a = new URLSearchParams(search),
      v = { ...defaults };
    if (a.has('seed')) v.seed = normalizeSeed(a.get('seed'));
    if (a.has('version')) v.version = versionId(a.get('version'));
    if (a.has('dimension')) {
      const d = a.get('dimension').toLowerCase();
      v.dim = { nether: -1, end: 1, overworld: 0, 'the end': 1 }[d] ?? Number(d);
    }
    for (const key of ['x', 'z', 'y', 'radius']) if (a.has(key)) v[key] = +a.get(key);
    if (a.has('border')) v.border = { x: +a.get('bx'), z: +a.get('bz'), radius: +a.get('border') };
    E.validateWorld(v);
    if (a.get('edition') && a.get('edition') !== 'java')
      throw Error('This link requires a different edition.');
    w = v;
    zoom = clamp(+a.get('zoom') || 1 / 3, 1 / 100, 32);
    angle = Number.isFinite(+a.get('angle')) ? +a.get('angle') % 6.283185 : 0;
    high = [];
    mode = -1;
    query = null;
    if (a.has('view')) {
      const p = JSON.parse(a.get('view'));
      active = p.active.filter((k) => Number.isInteger(k) && F[k]).slice(0, 30);
      slime = !!p.slime;
      palette = +!!p.palette;
      high = p.high
        .filter((k) => Number.isInteger(k) && E.biomes(w.version, w.dim).includes(k))
        .slice(0, 70);
      if ([0, 16, 128, 512, -1].includes(p.grid)) grid = p.grid;
      if (Number.isInteger(p.mode)) mode = p.mode;
    }
    if (a.has('q')) {
      const q = JSON.parse(a.get('q'));
      E.validateQuery(q, w);
      query = q;
      advanced = true;
    }
  } catch (e) {
    toast('Could not apply all link settings. ' + e.message);
  }
}
function shareLink() {
  if (!$('lookup').hidden) return location.origin + location.pathname + '#file';
  const p = new URLSearchParams({
    seed: w.seed,
    dimension: w.dim,
    version: E.versionName(w.version),
    x: w.x,
    y: w.y,
    z: w.z,
    radius: w.radius,
    zoom,
    angle,
    view: JSON.stringify({ active, slime, palette, high, grid, mode }),
  });
  if (w.border) {
    p.set('border', w.border.radius);
    p.set('bx', w.border.x);
    p.set('bz', w.border.z);
  }
  if (loc && query) p.set('q', JSON.stringify(query));
  return location.origin + location.pathname + '#' + (loc ? 'locator' : 'map') + '?' + p;
}
function changeWorld(next, keepQuery = false) {
  E.validateWorld(next);
  stopScan();
  clearResults();
  finishTool();
  closePop();
  if (configKey(next) !== configKey(w)) {
    recents = [structuredClone(w), ...recents.filter((r) => configKey(r) !== configKey(w))].slice(0, 8);
  }
  if (next.dim !== w.dim || next.version !== w.version) {
    mode = -1;
    high = [];
    if (!keepQuery) query = null;
  }
  w = structuredClone(next);
  updateUI();
  refresh();
  remember();
}
function setSeed(value, v = w.version) {
  try {
    const seed = normalizeSeed(value);
    changeWorld({ ...w, version: v, seed });
    if (seed !== value) toast('Java seed ' + seed);
  } catch (e) {
    toast(e.message);
  }
}
function renderFeatures() {
  const ids = types(w);
  if (w.dim === 0) ids.push(-1);
  $('features').innerHTML =
    ids
      .map(
        (id) =>
          '<label class="feature">' +
          symbol(id) +
          (id === -1 ? 'Slime chunks' : F[id][0]) +
          '<input role="switch" type="checkbox" data-type="' +
          id +
          '" ' +
          ((id === -1 ? slime : active.includes(id)) ? 'checked' : '') +
          '></label>',
      )
      .join('') + toggle('showNotes', 'Markers &amp; areas', notesVisible);
  $('features').onchange = (e) => {
    const id = Number(e.target.dataset.type);
    if (e.target.id === 'showNotes') {
      notesVisible = e.target.checked;
      paint();
      return;
    }
    if (id === -1) slime = e.target.checked;
    else active = e.target.checked ? [...active, id] : active.filter((i) => i !== id);
    refresh();
    remember();
  };
}
function renderBiomes() {
  const f = $('filter').value.toLowerCase();
  $('biomes').innerHTML = biomeList()
    .filter(([, l]) => l.toLowerCase().includes(f))
    .map(
      ([i, l]) =>
        '<label class="feature"><i class="swatch" style="background:#' +
        E.COLORS[i] +
        '"></i>' +
        l +
        '<input type="checkbox" value="' +
        i +
        '" ' +
        (high.includes(i) ? 'checked' : '') +
        '></label>',
    )
    .join('');
  $('count').textContent = high.length ? '(' + high.length + ')' : '';
}
const climates = [
  [0, 'Temperature'],
  [1, 'Humidity'],
  [2, 'Continentalness'],
  [3, 'Erosion'],
  [5, 'Weirdness'],
];
function layerUI() {
  const list = [
    [-1, 'Biomes', ['#3888ae', '#72b663', '#275943', '#cee48f']],
    [4, 'Elevation', ['#326784', '#93a880', '#a48658', '#e3dec7']],
    [0, 'Climate', ['#a83e30', '#e79146', '#efca70', '#7dd0bf']],
    [7, 'Caves', ['#121f31', '#4c5574', '#8e97b5', '#263248']],
  ].filter(([i]) => i === -1 || w.dim === 0 || (w.dim === -1 && i === 7));
  const sel = mode === 6 ? 4 : climates.some(([i]) => i === mode) ? 0 : mode;
  if (!list.some(([i]) => i === sel)) mode = -1;
  $('layers').innerHTML = list
    .map(
      ([id, name, c]) =>
        '<button data-mode="' +
        id +
        '" class="' +
        (id === sel ? 'active' : '') +
        '"><svg viewBox="0 0 60 40" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="60" height="40" fill="' +
        c[0] +
        '"/><path d="M0 0H52V7H44V16H49V23H40V33H32V40H0Z" fill="' +
        c[1] +
        '"/><path d="M0 20H8V15H19V11H25V6H34V14H40V19H34V24H27V32H20V37H0Z" fill="' +
        c[2] +
        '"/><path fill="' +
        c[3] +
        '" d="M0 0H15V6H10V10H0ZM60 25H54V31H49V40H60ZM29 8h5v5h-5z"/></svg>' +
        name +
        '</button>',
    )
    .join('');
  $('layers').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
      mode = +b.dataset.mode;
      if (mode === 7 && w.dim === 0 && w.y > 32) {
        w.y = -16;
        $('y').value = w.y;
        $('height').textContent = 'Y ' + w.y;
        clearResults();
        stopScan();
      }
      layerUI();
      refresh();
      remember();
    }
  };
  $('layerOptions').innerHTML =
    mode === -1
      ? select('choice', 'Palette', palette, [
          [0, 'Atlas'],
          [1, 'Vivid'],
        ])
      : sel === 0
        ? select('choice', 'Noise', mode, climates)
        : sel === 4
          ? select('choice', 'Estimate', mode, [
              [4, 'Climate relief'],
              [6, 'Solid column'],
            ])
          : input('caveY', 'Slice Y', w.y, w.dim === 0 ? -64 : 0, w.dim === 0 ? 319 : 127);
  $('layerOptions').onchange = (e) => {
    if (mode === -1) palette = +e.target.value;
    else if (mode === 7) {
      $('y').value = e.target.value;
      applySettings();
      return;
    } else mode = +e.target.value;
    layerUI();
    refresh();
    remember();
  };
  $('layerNote').textContent =
    mode === 7
      ? 'Estimated openings at this height. Includes open sky and water. Carvers and ore veins are omitted.'
      : mode === 4
        ? 'Estimated relief from climate depth. Local peaks, water and caves can differ.'
        : mode === 6
          ? 'Sampled highest solid block in base noise. Water and surface decoration are excluded.'
          : mode === -1
            ? ''
            : 'Cool colors show lower noise values. Warm colors show higher values.';
}
function updateUI() {
  $('seed').value = w.seed;
  $('version').value = w.version;
  $('dim').value = w.dim;
  $('y').value = w.y;
  $('border').value = w.border?.radius ?? '';
  $('bx').value = w.border?.x ?? 0;
  $('bz').value = w.border?.z ?? 0;
  $('bounds').hidden = !w.border;
  $('save').classList.toggle('active', !!current());
  $('height').textContent = 'Y ' + w.y;
  syncCoords();
  renderBiomes();
  renderFeatures();
  layerUI();
  locatorUI();
  tabUI();
}
function applySettings() {
  let dim = +$('dim').value,
    border = $('border').value
      ? { radius: +$('border').value, x: +$('bx').value, z: +$('bz').value }
      : null;
  try {
    const next = {
      ...w,
      dim,
      version: +$('version').value,
      y: dim === w.dim ? $('y').valueAsNumber : 64,
      border,
    };
    if (border)
      for (const k of ['x', 'z'])
        next[k] = clamp(next[k], border[k] - border.radius, border[k] + border.radius);
    changeWorld(next);
  } catch (e) {
    toast(e.message);
    updateUI();
  }
}
function tabUI() {
  const page = !$('lookup').hidden ? 'file' : loc ? 'locator' : 'map';
  for (const name of ['map', 'locator', 'file']) {
    const link = $(name + 'Tab');
    link.classList.toggle('active', name === page);
    if (name === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = $(page + 'Tab').textContent + ' · Minecraft Seed Master';
  $('locatorPanel').hidden = !loc;
  $('mapPanel').hidden = loc;
  $('drawer').lastChild.textContent = document.body.classList.contains('closed')
    ? 'Settings'
    : 'Hide panel';
}
function switchTab(v) {
  navigate(v ? 'locator' : 'map');
}
function library() {
  const rows = saved
    .map(
      (s, i) =>
        '<div class="card"><button data-world="' +
        i +
        '">' +
        esc(s.name) +
        '<small>' +
        esc(s.w.seed) +
        ' · ' +
        dimensions[s.w.dim] +
        ' · ' +
        E.versionName(s.w.version) +
        '</small><small>' +
        s.notes.length +
        ' notes · ' +
        s.done.length +
        ' completed</small></button><button data-manage="' +
        i +
        '">Edit</button></div>',
    )
    .join('');
  modal(
    'Saved worlds',
    (rows || '<p>Bookmark a seed, add a marker or complete a feature to save a world here.</p>') +
      '<button class="primary" id="nameSeed">Save current view</button><div class="pair"><button id="jsonOut">Export JSON</button><button id="jsonIn">Import JSON</button></div><p>Your library stays on this device. Export it before clearing browser data.</p>' +
      (recents.length
        ? '<h3>Recently viewed</h3>' +
          recents
            .map(
              (r, i) =>
                '<button data-recent="' +
                i +
                '">' +
                esc(r.seed) +
                ' · ' +
                dimensions[r.dim] +
                '</button>',
            )
            .join('')
        : ''),
  );
  for (const b of $('content').querySelectorAll('[data-world]'))
    b.onclick = () => {
      changeWorld(saved[b.dataset.world].w);
      closeModal();
    };
  for (const b of $('content').querySelectorAll('[data-recent]'))
    b.onclick = () => {
      changeWorld(recents[b.dataset.recent]);
      closeModal();
    };
  for (const b of $('content').querySelectorAll('[data-manage]'))
    b.onclick = () => nameSeed(saved[b.dataset.manage]);
  on('nameSeed', () => nameSeed());
  on('jsonOut', () =>
    saveAs(new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' }), 'seed-master.json'),
  );
  on('jsonIn', () => upload(true));
}
function nameSeed(record) {
  const r = record || current();
  modal(
    record ? 'Manage world' : 'Save world',
    '<label>Name<input id="worldName" maxlength="70" value="' +
      esc(r?.name || 'Seed ' + w.seed) +
      '"></label><button class="primary" id="nameOk">Save</button>' +
      (r
        ? r.notes
            .map(
              (n, i) =>
                '<button data-note="' +
                i +
                '">' +
                esc(n.name) +
                ' · ' +
                n.pts[0].x +
                ', ' +
                n.pts[0].z +
                '</button>',
            )
            .join('') +
          r.done
            .map(
              (s, i) =>
                '<button data-finished="' +
                i +
                '">' +
                esc(F[s.split('@')[0]]?.[0] || 'Feature') +
                ' · ' +
                esc(s.split('@')[1]) +
                '</button>',
            )
            .join('') +
          '<button id="deleteWorld">Delete world and notes</button>'
        : ''),
  );
  on('nameOk', () => {
    const row = r || worldRecord();
    row.name = $('worldName').value.trim() || 'Seed ' + row.w.seed;
    if (!record) row.w = structuredClone(w);
    storeNotes();
    closeModal();
    toast('World saved');
  });
  if (r) {
    on('deleteWorld', () => {
      if ($('deleteWorld').textContent !== 'Confirm deletion') {
        $('deleteWorld').textContent = 'Confirm deletion';
        return;
      }
      saved = saved.filter((s) => s !== r);
      storeNotes();
      paint();
      library();
    });
    for (const b of $('content').querySelectorAll('[data-note]'))
      b.onclick = () => {
        const n = r.notes[b.dataset.note];
        changeWorld(r.w);
        jump(n.pts[0]);
        editNote(n.pts, n);
      };
    for (const b of $('content').querySelectorAll('[data-finished]'))
      b.onclick = () => {
        const [id, p] = r.done[b.dataset.finished].split('@'),
          [x, z] = p.split(',').map(Number);
        changeWorld(r.w);
        jump({ x, z });
        closeModal();
        inspect({ x, z, type: +id });
      };
  }
}
function upload(json) {
  const file = $('file');
  file.accept = json ? '.json' : '.dat';
  file.value = '';
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      if (json) {
        if (f.size > 5e6) throw Error('Choose a backup smaller than 5 MB.');
        const data = JSON.parse(await f.text());
        if (data?.world && data.query) {
          E.validateWorld(data.world);
          E.validateQuery(data.query, data.world);
          query = data.query;
          advanced = !!data.advanced || query.nodes.length > 1;
          economy = !!data.economy;
          changeWorld(data.world, true);
          switchTab(true);
          closeModal();
          return;
        }
        const incoming = validateNotes(data);
        const next = saved.slice();
        for (const r of incoming) if (!next.some((s) => configKey(s.w) === configKey(r.w))) next.push(r);
        validateNotes(next);
        const n = next.length - saved.length;
        saved = next;
        storeNotes();
        library();
        paint();
        toast(n + ' worlds imported. Existing worlds kept.');
        return;
      }
      const data = await readLevel(f);
      const id = E.VERSIONS.find((v) => E.versionName(v) === data.version);
      setSeed(data.seed, id || w.version);
      toast(
        id
          ? 'Loaded Java ' + data.version
          : 'Seed loaded. Check the generating version' +
              (data.version ? ' (' + data.version + ')' : '') +
              '.',
      );
    } catch (e) {
      closeModal();
      toast(e.message);
    }
  };
  file.click();
}
