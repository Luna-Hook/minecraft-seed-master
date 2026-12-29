const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_BIN });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 850 } });
    p.setDefaultTimeout(18000);
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('ERROR', e.message);
    });
    const click = (k) => p.click('#' + k),
      choose = (k, v) => p.selectOption('#' + k, String(v)),
      field = (k, v) => p.fill('#' + k, String(v));
    const ready = () => p.waitForFunction(() => scene.ready && scene.id === request);
    const run = async () => {
      let start = Date.now();
      await click('scan');
      await p.waitForFunction(() => !job);
      console.log(Date.now() - start, await p.locator('#message').textContent());
    };
    await p.goto(
      'http://127.0.0.1:49316/#locator?version=26.4.1&seed=42&dimension=overworld&radius=4096',
    );
    await ready();
    await choose('preset', 1);
    await choose('feature', 27);
    await run();
    await ready();
    await click('featureInfo');
    console.log('portal', await p.locator('#popup').textContent());
    assert((await p.locator('#popup').textContent()).includes('portal room'));
    await p.screenshot({ path: 'room.png' });
    await click('popClose');
    await choose('preset', 8);
    await field('radius', 800);
    await run();
    assert((await p.locator('#message').textContent()).includes('checked'));
    await click('more');
    await p.waitForFunction(() => !job);
    assert((await p.locator('#message').textContent()).includes('16 total'));
    await choose('preset', 6);
    await field('radius', 512);
    await field('batch', 4);
    await p.check('#randomize');
    await run();
    console.log('random', await p.evaluate(() => results.map((r) => r.w.seed)));
    assert((await p.locator('#message').textContent()).includes('4 seeds'));
    await click('mapTab');
    await choose('version', 260400);
    await ready();
    await click('random');
    await ready();
    await choose('dim', -1);
    await ready();
    await field('seed', '-134205906978');
    await p.press('#seed', 'Enter');
    await ready();
    await p.locator('#worldSettings summary').click();
    await field('y', 46);
    await p.press('#y', 'Tab');
    await ready();
    await field('x', 12936);
    await field('z', -2204);
    await p.press('#z', 'Enter');
    await ready();
    const box = await p.locator('#canvas').boundingBox();
    await p.locator('#canvas').click({ position: { x: box.width / 2, y: box.height / 2 } });
    console.log('nether biome', await p.locator('#popup').textContent());
    assert((await p.locator('#popup').textContent()).includes('Warped Forest'));
    await click('popClose');
    await choose('version', 12111);
    await ready();
    await choose('dim', 0);
    await ready();
    const upload = async (file) => {
      await click('share');
      const f = p.waitForEvent('filechooser');
      await click('import');
      await (await f).setFiles(file);
    };
    await upload({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify([
          {
            name: 'Example',
            w: { seed: '123', dim: 0, version: 12111, y: 60, x: 14, z: -18, border: null, radius: 1024 },
            notes: [],
            done: [],
          },
        ]),
      ),
    });
    await p.waitForSelector('[data-world]');
    await click('close');
    const old = {
      world: {
        seed: '-92384838233724',
        dim: 0,
        version: 12111,
        y: 60,
        x: 14,
        z: -18,
        border: { x: 0, z: 0, radius: 3200 },
        radius: 1024,
      },
      query: {
        nodes: [
          { id: 1, area: 2000, width: 1, depth: 1 },
          { id: 4, area: 300, width: 1, depth: 1 },
        ],
        edges: [{ a: 0, b: 1, minA: 3, minB: 7, type: 'touch', shared: 15, gap: 30 }],
        rank: 'area',
        join: 'and',
        closed: false,
        maxDistance: 0,
      },
      economy: true,
      advanced: true,
    };
    await upload({
      name: 'settings.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(old)),
    });
    await p.waitForSelector('#pctA0');
    assert.equal(await p.inputValue('#pctB0'), '7');
    await run();
    console.log('legacy settings', await p.inputValue('#seed'));
    assert(!errors.length);
  } finally {
    await b.close();
  }
})();
