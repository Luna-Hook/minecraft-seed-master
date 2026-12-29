const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  { gzipSync } = require('node:zlib');
(async () => {
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_BIN });
  const url = 'http://127.0.0.1:49316/';
  const errors = [],
    urls = new Set();
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    p.setDefaultTimeout(11000);
    const click = (x) => p.locator('#' + x).click(),
      field = (x, v) => p.fill('#' + x, String(v)),
      choose = (x, v) => p.selectOption('#' + x, String(v)),
      status = () => p.locator('#message').textContent(),
      ready = async () => {
        await p.waitForFunction(
          () =>
            (scene.ready && scene.id === request) ||
            document.querySelector('#status').textContent.includes('unavailable'),
        );
        assert(await p.evaluate(() => scene.ready && scene.id === request));
      };
    p.on('request', (r) => {
      if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) urls.add(r.url());
    });
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on('dialog', (d) => d.dismiss());
    await p.goto(url);
    await ready();
    console.log('map ready');
    await p.locator('#features label').filter({ hasText: 'Village' }).click();
    await ready();
    assert(!(await p.evaluate(() => active.includes(5))));
    await click('none');
    await ready();
    assert.equal(await p.evaluate(() => scene.spots.length), 0);
    await click('all');
    await ready();
    console.log('all features', await p.evaluate(() => [scene.spots.length, scene.omitted]));
    await click('none');
    await p.locator('[data-type="5"]').check();
    await ready();
    const spot = await p.evaluate(
      () => hit.filter((h) => h.x > 65 && h.x < width - 100 && h.y > 65 && h.y < height - 65)[0],
    );
    console.log('village', spot?.p);
    if (spot) {
      await p.locator('#canvas').click({ position: { x: spot.x, y: spot.y } });
      await click('complete');
      await click('mark');
      await field('noteName', 'Village 1');
      await click('saveNote');
    }
    await click('area');
    for (const [x, y] of [
      [390, 280],
      [440, 250],
      [490, 370],
    ])
      await p.locator('#canvas').click({ position: { x, y } });
    await click('done');
    await click('saveNote');
    await click('measure');
    for (const [x, y] of [
      [340, 230],
      [390, 280],
    ])
      await p.locator('#canvas').click({ position: { x, y } });
    await click('metric');
    console.log('distance', await p.locator('#toolbar').textContent());
    await click('endTool');
    await click('grid');
    await choose('gridMode', 128);
    await click('rotate');
    await ready();
    await click('north');
    await click('expand');
    await p.keyboard.press('Escape');
    await click('share');
    const dl = p.waitForEvent('download');
    await click('png');
    assert((await dl).suggestedFilename().endsWith('.png'));
    await click('share');
    const json = p.waitForEvent('download');
    await click('json');
    const data = await json;
    await data.saveAs('backup.json');
    await click('close');
    await click('remember');
    await p.reload();
    await ready();
    console.log('saved', await p.evaluate(() => [current().notes.length, current().done.length, grid]));
    for (const mode of [4, 0, 7, -1]) {
      let t = Date.now();
      await p.locator('[data-mode="' + mode + '"]').click();
      await ready();
      console.log(
        'layer',
        mode,
        Date.now() - t,
        await p.evaluate(() => [scene.values?.length, scene.l?.step]),
      );
      if (mode === 4) {
        await choose('choice', 6);
        await ready();
        console.log('solid', Date.now() - t);
      }
    }
    await choose('dim', -1);
    await ready();
    await p.locator('[data-mode="7"]').click();
    await ready();
    console.log('nether', await p.evaluate(() => scene.values.length));
    await choose('dim', 1);
    await ready();
    await choose('dim', 0);
    await ready();
    await field('seed', 'Minecraft');
    await p.press('#seed', 'Enter');
    await ready();
    assert.equal(await p.inputValue('#seed'), '-1595926131');
    const seed = Buffer.alloc(8);
    seed.writeBigInt64BE(-9223372036854775808n);
    const head = Buffer.from([
      10,
      0,
      0,
      10,
      0,
      4,
      ...Buffer.from('Data'),
      10,
      0,
      16,
      ...Buffer.from('WorldGenSettings'),
      4,
      0,
      4,
      ...Buffer.from('seed'),
    ]);
    const fc = p.waitForEvent('filechooser');
    await click('load');
    await (
      await fc
    ).setFiles({
      name: 'level.dat',
      mimeType: 'application/octet-stream',
      buffer: gzipSync(Buffer.concat([head, seed, Buffer.alloc(3)])),
    });
    await p.waitForFunction(() => document.querySelector('#seed').value === '-9223372036854775808');
    await ready();
    console.log('text + .dat OK');
    await p.goto(url + '?reload=1#locator?version=26.3&seed=42&dimension=overworld&x=0&z=0&radius=512');
    await ready();
    const run = async () => {
      await click('scan');
      await p.waitForFunction(() => !document.querySelector('#scan').disabled);
      console.log('locator', await status());
      assert((await status()).includes('checked'));
    };
    for (const preset of [1, 2, 3, 4, 5, 6, 7]) {
      await choose('preset', preset);
      if (preset === 7) await field('batch', 4);
      await run();
      if (preset === 6) {
        await p.screenshot({ path: 'trio.png' });
        if (await p.locator('#next').isVisible()) await click('next');
      }
    }
    await choose('preset', 6);
    await field('pctA0', 10);
    await p.press('#pctA0', 'Tab');
    const link = await p.evaluate(() => shareLink());
    await p.goto(url + '?reload=2');
    await p.goto(link);
    await ready();
    assert.equal(await p.inputValue('#pctA0'), '10');
    console.log('deep link OK');
    await field('batch', 128);
    await field('radius', 512);
    await click('scan');
    await click('pause');
    const t = Date.now();
    await click('cancel');
    assert.equal(await status(), 'Search cancelled.');
    console.log('cancel ms', Date.now() - t);
    await click('mapTab');
    await p.locator('#worldSettings summary').click();
    await field('border', 250);
    await p.press('#border', 'Enter');
    await p.press('#border', 'Tab');
    await ready();
    console.log('border', await p.evaluate(() => w.border));
    console.log('external requests', Array.from(urls), 'errors', errors);
    assert.equal(errors.length + urls.size, 0);
  } finally {
    await b.close();
  }
})();
