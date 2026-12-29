'use strict';
const canvas = $('canvas'),
  ctx = canvas.getContext('2d'),
  tau = Math.PI * 2;
let width = 1,
  height = 1,
  dpr = 1,
  scene = {},
  request = 0,
  worker,
  inspectEngine,
  cacheKey = '',
  timer,
  frame,
  hover,
  selected,
  tool = '',
  points = [],
  taxi = false,
  donePath = false,
  hit = [],
  resultGeo,
  focusGroup;
const icons = {};
for (const i in F) {
  const img = new Image();
  icons[i] = img;
  img.onload = paint;
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(symbol(i));
}
function screen(p) {
  const x = (p.x - w.x) * zoom,
    z = (p.z - w.z) * zoom,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: width / 2 + x * c - z * s, y: height / 2 + z * c + x * s };
}
function world(p) {
  const x = (p.x - width / 2) / zoom,
    y = (p.y - height / 2) / zoom,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: Math.round(w.x + x * c + y * s), z: Math.round(w.z + y * c - x * s) };
}
function constrain(p) {
  for (const k of ['x', 'z']) {
    let r = clamp(Math.round(p[k]), -E.LIMIT, E.LIMIT);
    if (w.border) r = clamp(r, w.border[k] - w.border.radius, w.border[k] + w.border.radius);
    p[k] = r;
  }
  return p;
}
function syncCoords() {
  for (const k of ['x', 'z']) if (document.activeElement !== $(k)) $(k).value = w[k];
}
function viewport() {
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle));
  const rx = Math.ceil(((width * c + height * s) * 0.535) / zoom),
    rz = Math.ceil(((width * s + height * c) * 0.535) / zoom);
  const a = constrain({ x: w.x - rx, z: w.z - rz }),
    b = constrain({ x: w.x + rx, z: w.z + rz });
  const target = economy ? 350 : 590;
  let step = Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(b.x - a.x + 1, b.z - a.z + 1) / target)));
  if (w.dim === 1)
    step = Math.max(step, 2 ** Math.ceil(Math.log2(Math.max(b.x - a.x + 1, b.z - a.z + 1) / 340)));
  return E.grid({ x0: a.x, z0: a.z, x1: b.x, z1: b.z }, step);
}
function refresh(delay = 0) {
  if ($('workspace').hidden) return;
  clearTimeout(timer);
  syncCoords();
  paint();
  const id = ++request;
  timer = setTimeout(() => {
    const key = configKey(w) + '/' + w.y;
    if (!worker || key !== cacheKey || !scene.ready) {
      worker?.terminate();
      worker = new Worker('map-worker.js');
      worker.onerror = (e) => {
        $('status').textContent = 'Map unavailable. ' + e.message;
      };
      worker.onmessage = receive;
    }
    if (key !== cacheKey) scene = {};
    cacheKey = key;
    scene.ready = false;
    const g = viewport();
    $('status').textContent = 'Drawing map…';
    worker.postMessage({
      id,
      w,
      g,
      mode,
      slime: slime && w.dim === 0,
      layers: active.filter((t) => types(w).includes(t)),
    });
    remember();
  }, delay);
}
function receive({ data: m }) {
  if (m.id !== request) return;
  if (m.error) {
    $('status').textContent = m.error;
    return;
  }
  if (m.g) {
    scene = { ...m, spots: [], chunks: [], pic: colorize(m.g, m.data, -1) };
    if (mode !== -1) $('status').textContent = 'Sampling layer…';
  }
  if (m.spots) Object.assign(scene, m);
  if (m.l) {
    scene.pic = colorize(m.l, m.values, mode);
    scene.l = m.l;
    scene.values = m.values;
  }
  if (m.ready) {
    scene.ready = true;
    $('status').textContent =
      scene.omitted?.length || scene.dense
        ? 'Zoom in for dense features'
        : mode !== -1
          ? 'Estimated · ' + scene.l.step + ' block samples'
          : '';
  }
  paint();
}
function rgb(id) {
  const val = parseInt(E.COLORS[id] || '383c42', 16);
  const a = [val >> 16, (val >> 8) & 255, val & 255];
  if (palette) {
    const mid = a.reduce((x, y) => x + y) / 3;
    return a.map((v) => clamp((v - mid) * 1.55 + mid, 0, 255));
  }
  return a;
}
function ramp(colors, t) {
  const u = clamp(t, 0, 0.999999) * (colors.length - 1),
    i = Math.floor(u);
  return colors[i].map((v, k) => v + (colors[i + 1][k] - v) * (u - i));
}
function colorize(g, data, style) {
  const off = document.createElement('canvas');
  off.width = g.width;
  off.height = g.height;
  const co = off.getContext('2d'),
    pixels = co.createImageData(g.width, g.height),
    px = pixels.data;
  const colors = Array.from({ length: 256 }, (_, i) => rgb(i));
  for (let i = 0; i < data.length; i++) {
    const id = data[i],
      p = i * 4;
    let a = colors[id],
      light = 1;
    if (style === -1) {
      if (high.length && !high.includes(id)) light = 0.28;
      if (!palette) {
        const x = g.x0 + (i % g.width) * g.step,
          z = g.z0 + Math.floor(i / g.width) * g.step;
        light *= 1 + ((Math.imul(x >> 3, 91573) ^ Math.imul(z >> 3, 4954771)) % 19) / 620;
        if (i >= g.width && data[i - g.width] !== id) light *= 1.07;
        if (data[i + g.width] !== id) light *= 0.94;
      }
    } else if (style === 7) a = id ? [34, 40, 56] : [162, 211, 220];
    else if (style === 4 || style === 6)
      a = ramp(
        [
          [23, 51, 91],
          [46, 135, 175],
          [206, 218, 164],
          [113, 168, 109],
          [151, 126, 88],
          [188, 171, 159],
          [246, 248, 255],
        ],
        id < 63 ? clamp((id + 32) / 95, 0, 1) * 0.31 : 0.34 + clamp((id - 63) / 125, 0, 1) * 0.66,
      );
    else
      a = ramp(
        [
          [43, 67, 140],
          [58, 170, 203],
          [239, 225, 157],
          [239, 149, 69],
          [169, 41, 47],
        ],
        0.5 + id / 20500,
      );
    px[p] = a[0] * light;
    px[p + 1] = a[1] * light;
    px[p + 2] = a[2] * light;
    px[p + 3] = 255;
  }
  co.putImageData(pixels, 0, 0);
  return off;
}
function paint() {
  if ($('workspace').hidden) return;
  if (!frame) frame = requestAnimationFrame(draw);
}
function textAt(txt, x, y, color = '#fff') {
  ctx.font = '600 12px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0b1923cc';
  ctx.strokeText(txt, x, y);
  ctx.fillStyle = color;
  ctx.fillText(txt, x, y);
}
function path(pts, color, close, labels) {
  const ps = pts.map(screen);
  ctx.beginPath();
  for (const p of ps) ctx.lineTo(p.x, p.y);
  if (close) {
    ctx.closePath();
    ctx.fillStyle = color + '40';
    ctx.fill();
  }
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#172229';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (i && labels)
      textAt(num(dist(pts[i], pts[i - 1], taxi)), (p.x + ps[i - 1].x) / 2, (p.y + ps[i - 1].y) / 2 - 6);
  }
}
function draw() {
  frame = 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  hit = [];
  const g = scene.g,
    rec = current();
  if (g && scene.pic) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    ctx.scale(zoom, zoom);
    ctx.translate(-w.x, -w.z);
    ctx.beginPath();
    ctx.rect(g.x0, g.z0, g.x1 - g.x0 + 1, g.z1 - g.z0 + 1);
    ctx.clip();
    const pic = scene.pic;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic, g.x0, g.z0, pic.width * (scene.l || g).step, pic.height * (scene.l || g).step);
    if (slime && w.dim === 0) {
      ctx.fillStyle = '#85ff42a0';
      ctx.strokeStyle = '#21502b';
      ctx.lineWidth = 0.7 / zoom;
      for (const [x, z] of scene.chunks) {
        ctx.fillRect(x, z, 16, 16);
        ctx.strokeRect(x, z, 16, 16);
      }
    }
    if (grid) {
      let s = grid === -1 ? 16 : grid;
      while (s * zoom < (grid === -1 ? 86 : 5)) s *= 2;
      ctx.strokeStyle = '#10182766';
      ctx.lineWidth = 0.85 / zoom;
      ctx.beginPath();
      for (let x = Math.ceil(g.x0 / s) * s; x <= g.x1; x += s) {
        ctx.moveTo(x, g.z0);
        ctx.lineTo(x, g.z1);
      }
      for (let z = Math.ceil(g.z0 / s) * s; z <= g.z1; z += s) {
        ctx.moveTo(g.x0, z);
        ctx.lineTo(g.x1, z);
      }
      ctx.stroke();
    }
    if (resultGeo && resultGeo.key === configKey(w)) {
      const { g: r, pic } = resultGeo;
      ctx.drawImage(pic, r.x0, r.z0, r.width * r.step, r.height * r.step);
    }
    if (w.border) {
      const b = w.border;
      ctx.lineWidth = 4 / zoom;
      ctx.strokeStyle = '#a1effd';
      ctx.setLineDash([10 / zoom, 5 / zoom]);
      ctx.strokeRect(b.x - b.radius, b.z - b.radius, 2 * b.radius + 1, 2 * b.radius + 1);
    }
    ctx.restore();
    if (notesVisible) for (const n of rec?.notes || []) if (n.pts.length > 1) path(n.pts, n.color, true);
    const seen = new Set();
    for (const p of scene.spots || []) {
      const { x, y } = screen(p);
      if (x < 0 || y < 0 || x > width || y > height) continue;
      const cell = Math.floor(x / 26) + ',' + Math.floor(y / 26);
      if (seen.has(cell)) continue;
      seen.add(cell);
      const done = rec?.done.includes(featuresKey(p));
      ctx.globalAlpha = done ? 0.38 : 1;
      const img = icons[p.type];
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.shadowColor = '#10213399';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, tau);
      ctx.fillStyle = '#162028f5';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#ffffffa0';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (img?.naturalWidth) ctx.drawImage(img, -12, -12, 24, 24);
      ctx.restore();
      ctx.globalAlpha = 1;
      hit.push({ x, y, p });
    }
  }
  if (notesVisible)
    for (const n of rec?.notes || []) {
      const p = n.pts[0],
        { x, y } = screen(p);
      if (n.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, tau);
        ctx.fillStyle = n.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
      textAt(n.name, x, y - 13, n.color);
      hit.unshift({ x, y, p: { ...p, note: n } });
    }
  if (selected?.room) {
    const [x, z, x1, z1] = selected.room;
    path(
      [
        { x, z },
        { x: x1 + 1, z },
        { x: x1 + 1, z: z1 + 1 },
        { x, z: z1 + 1 },
      ],
      '#f7ff9d',
      true,
    );
  }
  if (points.length) path(points, '#ffe36c', !!editing, tool === 'measure');
  if (focusGroup)
    focusGroup.parts.forEach((p, i) => {
      const a = screen(p);
      textAt(
        p.type != null ? F[p.type][0] : 'ABCDE'[i] + ' · ' + E.LABELS[p.id],
        a.x,
        a.y - 15,
        '#f9ffa0',
      );
    });
  const p = selected ? screen(selected) : { x: width / 2, y: height / 2 };
  ctx.strokeStyle = '#152128cc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y);
  ctx.lineTo(p.x + 8, p.y);
  ctx.moveTo(p.x, p.y - 8);
  ctx.lineTo(p.x, p.y + 8);
  ctx.stroke();
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const s = 2 ** Math.floor(Math.log2(83 / zoom));
  $('scale').innerHTML = '<i style="width:' + s * zoom + 'px"></i>' + num(s) + ' m';
  $('north').style.transform = 'rotate(' + angle + 'rad)';
  showHover(hover || w);
}
function nearest(p) {
  return hit.find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 16)?.p;
}
function showHover(p) {
  const g = scene.g;
  if (!g) return;
  const i = E.offset(g, p.x, p.z),
    id = scene.data[i];
  if (i < 0) {
    $('info').textContent = 'Outside map';
    return;
  }
  const val = scene.l ? scene.values[E.offset(scene.l, p.x, p.z)] : null;
  const label = p.type != null ? F[p.type][0] : p.note ? esc(p.note.name) : E.LABELS[id];
  const extra =
    val == null
      ? ''
      : mode === 7
        ? val
          ? ' · Solid'
          : ' · Open'
        : mode === 4 || mode === 6
          ? ' · ~Y ' + val
          : ' · ' + (val / 10000).toFixed(3);
  $('info').innerHTML =
    '<i class="swatch" style="background:#' +
    E.COLORS[id] +
    '"></i>' +
    label +
    extra +
    '<span>X ' +
    p.x +
    ' &nbsp; Z ' +
    p.z +
    '</span>';
}
function resize() {
  if ($('workspace').hidden || !canvas.clientWidth || !canvas.clientHeight) return;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  refresh(40);
}
function jump(p, mark = true) {
  const v = constrain({ ...p });
  if (v.x !== p.x || v.z !== p.z) toast('Moved to the nearest point inside the border.');
  w.x = v.x;
  w.z = v.z;
  closePop();
  if (mark) selected = v;
  hover = null;
  refresh();
}
function scaleBy(n, p = { x: width / 2, y: height / 2 }, rot = 0) {
  const a = world(p);
  zoom = clamp(zoom * n, 1 / 100, 32);
  angle = (angle + rot) % tau;
  const b = world(p);
  w.x += a.x - b.x;
  w.z += a.z - b.z;
  constrain(w);
  refresh(105);
}
function closePop() {
  selected = null;
  $('popup').hidden = true;
  paint();
}
function inspect(p) {
  const safe = constrain({ ...p });
  if (p.x !== safe.x || p.z !== safe.z) {
    toast('Outside this world border.');
    return;
  }
  if (p.note) {
    editNote(p.note.pts, p.note);
    return;
  }
  selected = p;
  paint();
  const isFeat = p.type != null,
    k = featuresKey(p),
    done = current()?.done.includes(k);
  let id = scene.g ? scene.data[E.offset(scene.g, p.x, p.z)] : undefined,
    qualifier = 'Sampled';
  if (inspectEngine) {
    inspectEngine.configure(w.version, w.dim, BigInt(w.seed));
    const ptr = inspectEngine.tile(p.x, w.y, p.z, 1, 1, 1, p.x, p.z);
    if (ptr) {
      id = new Uint8Array(inspectEngine.memory.buffer)[ptr];
      qualifier = 'Block';
    }
  }
  let desc = '';
  if (isFeat) {
    desc =
      p.type === 0
        ? 'Estimated spawn'
        : p.type === 27
          ? 'Predicted stronghold start'
          : 'Predicted start chunk';
    if (p.type === 27 && p.room)
      desc +=
        '<br>Predicted portal room<br>X ' +
        p.room[0] +
        ' to ' +
        p.room[2] +
        ' · Z ' +
        p.room[1] +
        ' to ' +
        p.room[3];
    if (p.type === 5 && p.bio)
      desc += ' · ' + E.LABELS[p.bio] + (p.flag && (p.flag - 1) & 1 ? ' · Abandoned' : '');
    if (p.type === 4 && p.flag)
      desc += (p.flag - 1) & 2 ? ' · Basement predicted' : ' · No basement predicted';
    if ([11, 12].includes(p.type) && p.flag && (p.flag - 1) & 4) desc += ' · Giant variant';
  }
  if (slime && w.dim === 0 && scene.chunks && !scene.dense && scene.g && inside(p, scene.g)) {
    const yes = scene.chunks.some(([x, z]) => x === (p.x & ~15) && z === (p.z & ~15));
    desc += (desc ? '<br>' : '') + (yes ? 'Slime chunk' : 'Regular chunk');
  }
  const box = $('popup');
  box.hidden = false;
  box.innerHTML =
    '<div class="row"><h3>' +
    (isFeat ? F[p.type][0] : E.LABELS[id]) +
    '</h3><button id="popClose" title="Close">' +
    icon('x') +
    '</button></div><strong>X ' +
    p.x +
    ' &nbsp; Z ' +
    p.z +
    '</strong><small>' +
    qualifier +
    ' at Y ' +
    w.y +
    ' · ' +
    E.LABELS[id] +
    '<br>Chunk ' +
    (p.x >> 4) +
    ', ' +
    (p.z >> 4) +
    ' · Region ' +
    (p.x >> 9) +
    ', ' +
    (p.z >> 9) +
    (w.dim === 1
      ? ''
      : '<br>' +
        (w.dim === 0 ? 'Nether' : 'Overworld') +
        ' ' +
        Math.floor(p.x * (w.dim === 0 ? 0.125 : 8)) +
        ', ' +
        Math.floor(p.z * (w.dim === 0 ? 0.125 : 8))) +
    '</small>' +
    (desc ? '<p>' + desc + '</p>' : '') +
    (isFeat ? toggle('complete', 'Completed', done) : '') +
    '<div class="row wrap"><button id="copy">Copy X Z</button><button id="mark">Add marker</button><button id="toFile">Find file</button></div>';
  on('popClose', closePop);
  on('toFile', () => {
    useMapPosition(p);
    navigate('file');
    $('region-x').focus({ preventScroll: true });
  });
  on('copy', () => copy(p.x + ' ' + p.z));
  on('mark', () => editNote([{ x: p.x, z: p.z }]));
  if (isFeat)
    $('complete').onchange = (e) => {
      const r = worldRecord();
      r.done = e.target.checked ? [...r.done, k] : r.done.filter((v) => v !== k);
      storeNotes();
      paint();
    };
}
function editNote(pts, n) {
  const area = pts.length > 1;
  modal(
    (n ? 'Edit ' : 'Save ') + (area ? 'area' : 'marker'),
    '<label>Name<input id="noteName" maxlength="60" value="' +
      esc(n?.name || (area ? 'Area' : 'Marker') + ' ' + ((current()?.notes.length || 0) + 1)) +
      '"></label><label>Color<input type="color" id="color" value="' +
      (n?.color || '#ffda59') +
      '"></label><p>' +
      pts.map((p) => p.x + ', ' + p.z).join(' · ') +
      '</p><button class="primary" id="saveNote">Save</button>' +
      (n ? '<button id="removeNote">Remove</button>' : ''),
  );
  on('saveNote', () => {
    const r = worldRecord();
    const item = { name: $('noteName').value.trim() || 'Untitled', pts, color: $('color').value };
    if (n) Object.assign(n, item);
    else r.notes.push(item);
    storeNotes();
    closeModal();
    closePop();
    finishTool();
  });
  if (n && area) {
    const edit = document.createElement('button');
    edit.textContent = 'Reshape area';
    $('content').insertBefore(edit, $('removeNote'));
    edit.onclick = () => {
      closeModal();
      closePop();
      tool = 'area';
      points = structuredClone(pts);
      editing = n;
      toolbar();
      paint();
    };
  }
  if (n)
    on('removeNote', () => {
      const r = current();
      r.notes = r.notes.filter((t) => t !== n);
      storeNotes();
      closeModal();
      paint();
    });
}
let editing = null,
  vertex = null;
function finishTool() {
  editing = null;
  vertex = null;
  tool = '';
  points = [];
  donePath = false;
  toolbar();
  paint();
}
function chooseTool(v) {
  editing = null;
  vertex = null;
  closePop();
  points = [];
  donePath = false;
  tool = tool === v ? '' : v;
  toolbar();
  paint();
}
function toolbar() {
  for (const k of ['pin', 'area', 'measure']) $(k).classList.toggle('active', tool === k);
  canvas.classList.toggle('tool', !!tool);
  const el = $('toolbar');
  el.hidden = !tool;
  $('resultbar').hidden = !!tool || !focusGroup;
  if (!tool) return;
  const len = points.reduce((v, p, i) => (i ? v + dist(p, points[i - 1], taxi) : 0), 0);
  el.innerHTML =
    '<strong>' +
    (tool === 'measure'
      ? num(len) + ' blocks'
      : tool === 'area'
        ? editing
          ? 'Drag corners'
          : 'Tap corners'
        : 'Tap a location') +
    '</strong>' +
    (tool === 'measure'
      ? '<button id="metric">' + (taxi ? 'Manhattan' : 'Straight') + '</button>'
      : '') +
    (tool === 'pin'
      ? ''
      : '<button id="undo">Undo</button><button id="done">' +
        (donePath ? 'Restart' : 'Done') +
        '</button>') +
    '<button id="endTool">Close</button>';
  if (tool === 'measure')
    on('metric', () => {
      taxi = !taxi;
      toolbar();
      paint();
    });
  if (tool !== 'pin') {
    on('undo', () => {
      points.pop();
      donePath = false;
      toolbar();
      paint();
    });
    on('done', () => {
      if (tool === 'area') {
        if (points.length < 3) return toast('Select at least three corners.');
        editNote(points.slice(), editing);
      } else {
        if (points.length < 2) return toast('Select two points to measure.');
        if (donePath) points = [];
        donePath = !donePath;
        toolbar();
        paint();
      }
    });
  }
  on('endTool', finishTool);
}
function tap(s) {
  const p = world(s);
  if (!scene.g || !inside(p, scene.g)) return;
  if (tool === 'pin') editNote([p]);
  else if (tool && !donePath) {
    if (tool === 'area' && points.length > 2 && dist(p, points[0]) * zoom < 13) {
      $('done').click();
      return;
    }
    if (points.length >= 200) return toast('Up to 200 points per shape.');
    points.push(p);
    toolbar();
    paint();
  } else inspect(nearest(s) || p);
}
const local = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
const pointers = new Map();
let moving = false,
  startPoint,
  longPress,
  gesture;
function pair() {
  const [a, b] = [...pointers.values()];
  return {
    d: Math.hypot(b.x - a.x, b.y - a.y) || 1,
    r: Math.atan2(b.y - a.y, b.x - a.x),
    p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  };
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(e.pointerId);
  const s = local(e);
  pointers.set(e.pointerId, s);
  clearTimeout(longPress);
  if (pointers.size > 1) {
    moving = true;
    gesture = pair();
    return;
  }
  moving = false;
  startPoint = s;
  if (editing) {
    const i = points.findIndex((p) => dist(world(s), p) * zoom <= 14);
    if (i !== -1) {
      vertex = i;
      return;
    }
  }
  if (e.pointerType === 'touch' && !tool)
    longPress = setTimeout(() => {
      moving = true;
      const p = world(s);
      if (scene.g && inside(p, scene.g)) editNote([p]);
    }, 600);
};
canvas.onpointermove = (e) => {
  const s = local(e),
    old = pointers.get(e.pointerId);
  hover = nearest(s) || world(s);
  if (!old) {
    showHover(hover);
    return;
  }
  if (vertex !== null && pointers.size === 1) {
    points[vertex] = constrain(world(s));
    moving = true;
    paint();
    return;
  }
  if (!moving && Math.hypot(s.x - startPoint.x, s.y - startPoint.y) < 4) return;
  moving = true;
  clearTimeout(longPress);
  closePop();
  pointers.set(e.pointerId, s);
  if (pointers.size === 2) {
    const next = pair(),
      a = world(gesture.p);
    zoom = clamp((zoom * next.d) / gesture.d, 0.01, 32);
    angle += next.r - gesture.r;
    const b = world(next.p);
    w.x += a.x - b.x;
    w.z += a.z - b.z;
    gesture = next;
  } else if (e.shiftKey && e.altKey) angle += (s.x - old.x) / 140;
  else if (!e.shiftKey) {
    const a = world(old),
      b = world(s);
    w.x += a.x - b.x;
    w.z += a.z - b.z;
  }
  constrain(w);
  refresh(105);
};
canvas.onpointerup = (e) => {
  clearTimeout(longPress);
  if (!pointers.delete(e.pointerId)) return;
  if (vertex !== null) {
    vertex = null;
    return;
  }
  if (!moving) tap(local(e));
  else if (e.shiftKey && !e.altKey) {
    const a = local(e),
      dx = Math.abs(startPoint.x - a.x),
      dy = Math.abs(startPoint.y - a.y);
    if (Math.max(dx, dy) > 8) {
      jump(world({ x: (startPoint.x + a.x) / 2, y: (startPoint.y + a.y) / 2 }), false);
      scaleBy(Math.min(width / dx, height / dy));
    }
  }
};
canvas.onpointercancel = (e) => {
  vertex = null;
  pointers.delete(e.pointerId);
  clearTimeout(longPress);
};
canvas.onpointerleave = () => {
  hover = null;
  paint();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  scaleBy(Math.exp(-clamp(e.deltaY, -220, 220) * 0.0032), local(e));
};
canvas.ondblclick = (e) => {
  if (!tool) {
    closePop();
    scaleBy(e.shiftKey ? 0.5 : 2, local(e));
  }
};
canvas.oncontextmenu = (e) => {
  e.preventDefault();
  const p = world(local(e));
  if (scene.g && inside(p, scene.g)) editNote([p]);
};
