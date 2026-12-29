const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_BIN });
  try {
    const p = await b.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    await p.goto('http://127.0.0.1:49316/');
    p.setDefaultTimeout(8000);
    const ready = () => p.waitForFunction(() => scene.ready && scene.id === request);
    const cd = await p.context().newCDPSession(p);
    const touch = (type, ...s) =>
      cd.send('Input.dispatchTouchEvent', { type, touchPoints: s.map(([x, y], id) => ({ x, y, id })) });
    await ready();
    await p.tap('#drawer');
    await ready();
    await touch('touchStart', [100, 300]);
    await touch('touchMove', [150, 351]);
    await touch('touchMove', [180, 390]);
    await touch('touchEnd');
    await ready();
    const center = await p.evaluate(() => [w.x, w.z]);
    assert(center[0] !== 0);
    console.log('pan', center);
    await touch('touchStart', [90, 330], [240, 330]);
    await touch('touchMove', [50, 380], [305, 270]);
    await touch('touchEnd');
    await ready();
    const after = await p.evaluate(() => [zoom, angle]);
    console.log('pinch+rotate', after);
    assert(after[0] > 0.4 && after[1] !== 0);
    await p.touchscreen.tap(165, 401);
    assert(await p.isVisible('#popup'));
    await p.tap('#mark');
    await p.fill('#noteName', 'Camp');
    await p.tap('#saveNote');
    await p.tap('#locatorTab');
    await p.selectOption('#preset', '6');
    await p.tap('#scan');
    await p.waitForFunction(() => !job);
    await ready();
    await p.screenshot({ path: 'touch.png' });
    console.log('search', await p.locator('#message').textContent());
    assert.equal(await p.evaluate(() => document.querySelector('aside').scrollWidth), 390);
    await p.tap('#mapTab');
    await p.tap('#library');
    console.log('local marker', await p.locator('#content').textContent());
    await p.tap('#close');
    await p.tap('#expand');
    await ready();
    assert.equal(await p.evaluate(() => canvas.clientHeight), 844);
    await p.tap('#expand');
    await ready();
    await p.setViewportSize({ width: 844, height: 390 });
    await ready();
    await p.screenshot({ path: 'landscape.png' });
    console.log('landscape', await p.evaluate(() => [width, height]));
  } finally {
    await b.close();
  }
})();
