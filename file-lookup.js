'use strict';
(() => {
  const A = window.BlockviewAnvil;
  const el = (id) => document.getElementById('region-' + id);
  const form = el('form'),
    canvas = el('grid'),
    ctx = canvas.getContext('2d');
  const labels = { overworld: 'Overworld', the_nether: 'Nether', the_end: 'End' };
  const locations = { region: 'Terrain', entities: 'Entities', poi: 'Points of interest' };
  const pair = (x, z) => x + ' ' + z;
  const text = (name, content) => {
    const e = document.createElement(name);
    e.textContent = content;
    return e;
  };
  const set = (id, v) => {
    el(id).value = v;
  };
  const hide = (id, flag) => {
    el(id).hidden = flag;
  };
  const mode = () => form.elements.namedItem('mode').value;
  const ind = (x, z) => [x, z].map((n) => Math.max(0, Math.min(31, n)));
  const range = (v) => (Array.isArray(v) ? v[0] + ' … ' + v[1] : String(v));
  const defaults = { x: -1, y: 64, z: 512 };
  let current = null,
    probe = [0, 0],
    copyTimer = 0,
    summary = '',
    example = true;
  function fields() {
    const type = mode();
    hide('nums', type === 'file');
    hide('y-wrap', type !== 'block');
    hide('file-wrap', type !== 'file');
    el('hint').textContent =
      type === 'file'
        ? 'Use r.X.Z.mca or paste a path. Standard dimension folders are recognized.'
        : type === 'block'
          ? 'Paste X Z or X Y Z into the X field. Fractions round down.'
          : 'Enter whole ' + type + ' coordinates or paste X Z into the X field.';
  }
  function switchMode(next, values = null) {
    form.elements.namedItem('mode').value = next;
    fields();
    if (next === 'file') {
      set('file', current?.file || 'r.-1.1.mca');
    } else {
      const previous = values || current;
      for (const k of ['x', 'z']) {
        const axis = previous?.[k];
        if (!axis) continue;
        const n =
          axis[next] ??
          (next === 'block' ? (axis.chunkBlocks || axis.regionBlocks)[0] : axis.regionChunks[0]);
        set(k, n);
      }
      if (next === 'block' && previous) set('y', previous.y ?? '');
    }
    update();
  }
  function draw() {
    if (!current || !ctx) return;
    const { x, z } = current,
      w = 16;
    ctx.fillStyle = '#101d23';
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 32; row++)
      for (let col = 0; col < 32; col++) {
        const i = col * w,
          j = row * w;
        ctx.fillStyle = ((row >> 3) + (col >> 3)) % 2 ? '#2f424a' : '#3a5058';
        if (x.localChunk === col || z.localChunk === row) ctx.fillStyle = '#618167';
        ctx.fillRect(i, j, w - 2, w - 2);
      }
    if (x.localChunk !== null) {
      ctx.fillStyle = '#bbf68c';
      ctx.fillRect(x.localChunk * w, z.localChunk * w, w - 1, w - 1);
    }
    const [u, v] = probe;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(u * w + 1.5, v * w + 1.5, w - 3, w - 3);
    el('probe').textContent =
      'Local ' + u + ', ' + v + ' · Chunk ' + (x.regionChunks[0] + u) + ', ' + (z.regionChunks[0] + v);
  }
  function at(event) {
    const r = canvas.getBoundingClientRect();
    return ind(
      Math.floor((32 * (event.clientX - r.left)) / r.width),
      Math.floor((32 * (event.clientY - r.top)) / r.height),
    );
  }
  function inspect() {
    if (!current) return;
    const value = {};
    for (const [i, k] of ['x', 'z'].entries())
      value[k] = { chunk: current[k].regionChunks[0] + probe[i] };
    example = false;
    switchMode('chunk', value);
  }
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const p = at(event);
    if (p[0] !== probe[0] || p[1] !== probe[1]) {
      probe = p;
      draw();
    }
  });
  canvas.addEventListener('click', (event) => {
    if (event.detail) probe = at(event);
    inspect();
  });
  canvas.addEventListener('keydown', (event) => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      inspect();
      return;
    }
    const diff = arrows[event.key];
    if (!diff) return;
    event.preventDefault();
    probe = ind(probe[0] + diff[0], probe[1] + diff[1]);
    draw();
  });
  async function copy(button, value) {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = 'Copied';
      el('feedback').textContent = 'Copied to clipboard.';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        el('feedback').textContent = '';
      }, 2400);
      button.disabled = true;
      setTimeout(() => {
        button.textContent = label;
        button.disabled = false;
      }, 1250);
    } catch {
      const box = document.createElement('textarea');
      box.setAttribute('aria-label', 'Copy this text manually');
      box.readOnly = true;
      box.value = value;
      el('feedback').replaceChildren('Select and copy this text.', box);
      box.focus();
      box.select();
    }
  }
  function display(result) {
    current = result;
    const { x, z, slot, y, localY, section, files, file, dimension, layout, detected } = result;
    hide('result', false);
    hide('error', true);
    el('name').textContent = file;
    el('kicker').textContent =
      (example ? 'Example · ' : '') +
      labels[dimension] +
      ' · ' +
      (layout === 'modern' ? 'Java 26.1+' : 'Legacy Java') +
      ' · ' +
      (detected?.store ? locations[detected.store] : 'Region file');
    const table = el('table');
    table.replaceChildren();
    const lines = [
      file,
      labels[dimension] + ' · ' + (layout === 'modern' ? 'Java 26.1+' : 'Java through 1.21.11'),
    ];
    const row = (name, key, highlight = false) => {
      const tr = document.createElement('tr'),
        heading = text('th', name);
      heading.scope = 'row';
      if (highlight) tr.className = 'lookup-strong';
      tr.append(heading, text('td', range(x[key])), text('td', range(z[key])));
      table.append(tr);
      lines.push(name + '  X ' + range(x[key]) + '  Z ' + range(z[key]));
    };
    if (x.block !== null) row('Block', 'block');
    if (x.chunk !== null) row('Chunk', 'chunk', true);
    row('Region', 'region', x.chunk === null);
    if (x.localBlock !== null) {
      row('Block in chunk', 'localBlock');
      row('Block in region', 'localRegionBlock');
    }
    if (x.localChunk !== null) row('Chunk in region', 'localChunk');
    if (x.chunkBlocks) row('Chunk blocks', 'chunkBlocks');
    row('Region chunks', 'regionChunks');
    row('Region blocks', 'regionBlocks');
    const note = ['Both ends of each range are included.'];
    if (slot !== null) note.push('Chunk slot ' + slot + ' of 0–1023.');
    if (y !== null) note.push('Y ' + y + ' is section ' + section + ', local Y ' + localY + '.');
    el('section').textContent = note.join(' ');
    lines.push(note.join(' '));
    const warnings = [];
    if (result.outside) warnings.push('These coordinates extend beyond ordinary Java play limits.');
    if (detected?.dimension && (detected.dimension !== dimension || detected.layout !== layout))
      warnings.push('The selected folders override the dimension or layout in the pasted path.');
    else if (detected && !detected.dimension)
      warnings.push(
        'No dimension marker found. The selected dimension and layout determine these paths.',
      );
    el('warning').textContent = warnings.join(' ');
    hide('warning', warnings.length === 0);
    hide('copy-chunk', slot === null);
    const paths = el('paths');
    paths.replaceChildren();
    for (const [kind, name] of Object.entries(locations)) {
      const wrap = document.createElement('div'),
        inner = document.createElement('div');
      inner.append(text('strong', name), text('code', files[kind]));
      const button = text('button', 'Copy');
      button.type = 'button';
      button.setAttribute('aria-label', 'Copy ' + name.toLowerCase() + ' path');
      button.onclick = () => copy(button, files[kind]);
      wrap.append(inner, button);
      paths.append(wrap);
      lines.push(name + '  ' + files[kind]);
    }
    summary = lines.join('\n');
    probe = slot === null ? [0, 0] : [x.localChunk, z.localChunk];
    draw();
  }
  // Reject multiline pastes before the browser's text field can silently strip line breaks.
  el('file').addEventListener('paste', (event) => {
    const input = event.clipboardData?.getData('text/plain')?.trim();
    if (!input || (!/[\r\n]/.test(input) && input.length <= 4096)) return;
    event.preventDefault();
    set('file', '');
    update();
    el('error').textContent = 'Paste just one region filename or path.';
  });
  function update(detect = false) {
    el('feedback').replaceChildren();
    try {
      const file = el('file').value;
      if (detect && mode() === 'file') {
        const found = A.parseFile(file);
        if (found.dimension) {
          set('dimension', found.dimension);
          set('layout', found.layout);
        }
      }
      display(
        A.convert({
          mode: mode(),
          x: el('x').value,
          y: el('y').value,
          z: el('z').value,
          file,
          dimension: el('dimension').value,
          layout: el('layout').value,
        }),
      );
    } catch (error) {
      current = null;
      hide('result', true);
      el('error').textContent = error.message;
      hide('error', false);
    }
  }
  el('copy-name').onclick = (e) => copy(e.currentTarget, current.file);
  el('copy-chunk').onclick = (e) => copy(e.currentTarget, pair(current.x.chunk, current.z.chunk));
  el('copy-all').onclick = (e) => copy(e.currentTarget, summary);
  el('example').onclick = () => {
    form.reset();
    set('file', '');
    example = true;
    for (const [k, v] of Object.entries(defaults)) set(k, v);
    fields();
    update();
  };
  form.addEventListener('input', (event) => {
    example = false;
    if (event.target.name === 'mode') {
      switchMode(mode());
      return;
    }
    update(event.target === el('file'));
  });
  el('x').addEventListener('paste', (event) => {
    const input = event.clipboardData?.getData('text/plain')?.trim();
    if (!input) return;
    if (/\.mca["']?$/i.test(input)) {
      event.preventDefault();
      form.elements.namedItem('mode').value = 'file';
      fields();
      example = false;
      if (/[\r\n]/.test(input) || input.length > 4096) {
        set('file', '');
        update();
        el('error').textContent = 'Paste just one region filename or path.';
        el('file').focus();
        return;
      }
      set('file', input);
      update(true);
      el('file').focus();
      return;
    }
    const parts = input.split(/[\s,]+/);
    if (parts.length !== 2 && !(mode() === 'block' && parts.length === 3)) return;
    event.preventDefault();
    example = false;
    set('x', parts[0]);
    set('z', parts.at(-1));
    set('y', parts.length === 3 ? parts[1] : '');
    update();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    update();
    if (current) {
      el('result').focus({ preventScroll: true });
      el('result').scrollIntoView({ block: 'nearest' });
    }
  });
  // The map passes coordinates only on explicit request. Never pass a seed or notes.
  window.lookupPosition = ({ x, y, z, dim, version }) => {
    example = false;
    set('dimension', ({ 0: 'overworld', '-1': 'the_nether', 1: 'the_end' })[dim]);
    set('layout', version >= 260100 ? 'modern' : 'legacy');
    set('file', '');
    switchMode('block', { x: { block: x }, z: { block: z }, y });
  };
  fields();
  update();
})();
