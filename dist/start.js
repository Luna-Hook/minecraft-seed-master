'use strict';
for (const b of document.querySelectorAll('[data-i]')) {
  b.setAttribute('aria-label', b.title || b.textContent.trim());
  b.insertAdjacentHTML('afterbegin', icon(b.dataset.i));
}
$('version').innerHTML =
  '<optgroup label="Java Edition">' +
  E.VERSIONS.map((v) => option(v, w.version, 'Java ' + E.versionName(v))).join('') +
  '</optgroup><option disabled>Bedrock · unavailable</option>';
on('close', closeModal);
on('library', library);
on('save', () => nameSeed());
on('load', () => upload(false));
for (const page of ['map', 'locator', 'file']) {
  on(page + 'Tab', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    navigate(page);
  });
}
on('linkLookup', () => copy(shareLink()));
function useMapPosition({ x, z }) {
  window.lookupPosition({ x, y: w.y, z, dim: w.dim, version: w.version });
}
on('region-center', () => useMapPosition(w));
on('drawer', () => {
  document.body.classList.toggle('closed');
  tabUI();
});
$('seedForm').onsubmit = (e) => {
  e.preventDefault();
  setSeed($('seed').value);
};
on('random', () => setSeed(String(crypto.getRandomValues(new BigInt64Array(1))[0])));
for (const id of ['version', 'dim', 'y', 'border', 'bx', 'bz']) $(id).onchange = applySettings;
$('remember').onchange = () => {
  remember();
  toast($('remember').checked ? 'Settings saved locally' : 'Automatic settings storage off');
};
$('filter').oninput = renderBiomes;
$('biomes').onchange = (e) => {
  const v = +e.target.value;
  high = e.target.checked ? [...high, v] : high.filter((i) => i !== v);
  $('count').textContent = high.length ? '(' + high.length + ')' : '';
  mode = -1;
  layerUI();
  refresh();
};
on('clearHighlights', () => {
  high = [];
  $('filter').value = '';
  renderBiomes();
  refresh();
});
for (const id of ['all', 'none'])
  on(id, () => {
    active = active.filter((i) => !types(w).includes(i));
    if (id === 'all') active.push(...types(w));
    if (w.dim === 0) slime = id === 'all';
    renderFeatures();
    refresh();
  });
$('jump').onsubmit = (e) => {
  e.preventDefault();
  const p = { x: +$('x').value, z: +$('z').value };
  document.activeElement.blur();
  jump(p);
};
on('plus', () => scaleBy(1.6));
on('minus', () => scaleBy(1 / 1.6));
on('rotate', () => scaleBy(1, undefined, Math.PI / 4));
on('north', () => scaleBy(1, undefined, -angle));
on('home', () => jump({ x: 0, z: 0 }, false));
on('expand', () => {
  document.body.classList.toggle('full');
  $('expand').title = document.body.classList.contains('full') ? 'Exit expanded map' : 'Expand map';
});
on('grid', () => {
  modal(
    'Grid lines',
    select('gridMode', 'Spacing', grid, [
      [0, 'Off'],
      [-1, 'Automatic'],
      [16, 'Chunks · 16 blocks'],
      [128, '128 blocks'],
      [512, 'Regions · 512 blocks'],
    ]) + '<p>The grid adapts when zoomed out to keep lines readable.</p>',
  );
  $('gridMode').onchange = (e) => {
    grid = +e.target.value;
    $('grid').classList.toggle('active', !!grid);
    paint();
    remember();
    closeModal();
  };
});
for (const id of ['area', 'measure', 'pin']) on(id, () => chooseTool(id));
on('share', () => {
  modal(
    'Share & export',
    '<p>Anyone with the link can see your seed, version, map view and active locator query. Saved notes and file lookup inputs stay in this browser.</p><button class="primary" id="copyLink">Copy view link</button><button id="png">Download map PNG</button><button id="json">Export saved worlds</button><button id="exportSettings">Export seed settings</button><button id="import">Import library or settings</button>',
  );
  on('copyLink', () => {
    closeModal();
    copy(shareLink());
  });
  on('png', () => {
    canvas.toBlob((b) => saveAs(b, 'seed-' + w.seed + '.png'));
    closeModal();
  });
  on('json', () =>
    saveAs(new Blob([JSON.stringify(saved)], { type: 'application/json' }), 'seed-master.json'),
  );
  on('exportSettings', () =>
    saveAs(
      new Blob([JSON.stringify({ world: w, query, advanced, economy }, null, 2)], {
        type: 'application/json',
      }),
      'seed-settings.json',
    ),
  );
  on('import', () => upload(true));
});
function help() {
  modal(
    'Using Seed Master',
    '<h3>Move around</h3><p>Drag to pan, scroll or pinch to zoom, and twist two fingers to rotate. Shift-drag zooms to a box. Shift-Alt-drag rotates. Select the compass to face north.</p><p>Click a point and choose Find file to see its Java region paths. Click a feature to inspect its chunk or mark it complete. Right-click or hold to add a marker. Select a saved area’s first corner to edit its name or color, or reshape its corners.</p><h3>Shortcuts</h3><p>Use arrow keys to pan, + and − to zoom, T to expand and R for a random seed. / opens the locator. N and P cycle results. Enter finishes a drawing, Ctrl-Z undoes a point and Escape closes it.</p><h3>What you can rely on</h3><p>Signed 64-bit Java seeds and chunk math are exact. Text uses Java’s UTF-16 hash. The slime rule matched all 3,072 vanilla probes on each of 26.3, 26.4 and 26.4.1. A marked chunk does not guarantee a spawn.</p><p>Biomes represent the selected block height. Zoomed-out views and searches sample a grid. A single-block recheck removes grid sampling, though rare climate ties can differ from Java. One tie differed in 55,296 vanilla biome checks on six releases. Both 26.4 versions matched all 9,216 checks each.</p><p>Use the version that generated the chunks. The thirteen listed Java versions use standard generation. Structure starts and variants are predictions. On tested 26.3+ versions, stronghold details include estimated portal room bounds. Vertical placement and frame contents are unknown. Tested placement offsets do not guarantee a building, loot, an entrance or a precise spawn.</p><p>Elevation and cave openings estimate base terrain. Cave slices omit carvers, fluid state and ore veins. Bedrock, other Java versions, custom generation, geodes, dungeons, chest counts and portal eyes are unavailable.</p><h3>Privacy & credits</h3><p>Calculations and .dat parsing run in your browser. Bookmarks, completed features and notes use local storage. Enable Remember settings to keep your latest seed and query too.</p><p>Independent fan project. Not affiliated with Mojang or Microsoft. Includes MIT-licensed <a href="CUBIOMES-LICENSE.txt" target="_blank">Cubiomes</a> and <a href="WORKBENCH-LICENSE.txt" target="_blank">Blockview Workbench</a> code.</p>',
  );
}
on('help', help);
on('accuracy', help);
window.onkeydown = (e) => {
  if (!$('lookup').hidden || $('modal').open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'Escape') {
    if (tool) finishTool();
    else if (!$('popup').hidden) closePop();
    else document.body.classList.remove('full');
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && tool) {
    e.preventDefault();
    $('undo')?.click();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const actions = {
    '+': 'plus',
    '=': 'plus',
    '-': 'minus',
    r: 'random',
    t: 'expand',
    '/': 'locatorTab',
    s: 'locatorTab',
    n: 'next',
    p: 'prev',
  };
  if (actions[e.key.toLowerCase()]) {
    e.preventDefault();
    $(actions[e.key.toLowerCase()])?.click();
  }
  if (e.key === 'Enter' && tool && e.target === canvas) $('done')?.click();
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0,
      dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    jump(world({ x: width / 2 + dx * 96, y: height / 2 + dy * 96 }), false);
  }
};
// Use real links for keyboard and new-tab navigation. Tool changes retain the
// current world in memory. No implicit seed or filesystem data goes in a link.
let started = false;
function startMap() {
  started = true;
  fetch('biomes.wasm')
    .then((r) => r.arrayBuffer())
    .then((b) => WebAssembly.instantiate(b, {}))
    .then((r) => (inspectEngine = r.instance.exports))
    .catch(() => {});
  new ResizeObserver(resize).observe(canvas);
}
function navigate(page, fromUrl = false) {
  const file = page === 'file';
  const wasFile = !$('lookup').hidden;
  const deep = fromUrl && !file && location.hash.includes('?');
  if (file && (location.hash !== '#file' || location.search)) {
    // A lookup URL always denotes the tool itself. Strip any pasted query.
    history[fromUrl ? 'replaceState' : 'pushState'](null, '', location.pathname + '#file');
  } else if (!fromUrl && location.hash !== '#' + page) {
    history.pushState(null, '', '#' + page);
  }
  document.body.classList.remove('closed', 'full');
  $('mapActions').hidden = $('workspace').hidden = file;
  $('fileActions').hidden = $('lookup').hidden = !file;
  if (file) {
    if (job) stopScan('Search cancelled.');
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    request++;
    if (started) closePop();
    $('region-center').hidden = !started;
    $('toast').hidden = true;
    $('lookup').scrollTop = 0;
    tabUI();
    return;
  }
  if (!started || deep) {
    if (started) {
      stopScan();
      clearResults();
      closePop();
      finishTool();
    } else startMap();
    restoreWorld();
    updateUI();
    $('grid').classList.toggle('active', !!grid);
  }
  loc = page === 'locator';
  tabUI();
  $('sidebar').scrollTop = loc ? $('locatorPanel').offsetTop - $('sidebar').offsetTop : 0;
  if (wasFile || deep) resize();
}
function openRoute() {
  const name = location.hash.slice(1).split('?')[0];
  const page = ['file', 'lookup', 'file-lookup', 'seed-file-lookup'].includes(name)
    ? 'file'
    : name === 'locator' ? 'locator' : 'map';
  navigate(page, true);
}
openRoute();
window.addEventListener('hashchange', openRoute);
