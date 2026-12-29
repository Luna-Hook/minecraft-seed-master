'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

// Each direct entry uses a fresh browser context. No user profile or system
// clipboard is ever read. Local test doubles capture only copy button output.
async function check(siteBase, label = 'local') {
  const origin = new URL(siteBase).origin;
  siteBase = siteBase.replace(/\/$/, '');
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_BIN });
  const issues = [];
  try {
    for (const width of [1366, 390]) {
      for (const page of ['file', 'map', 'locator']) {
        const small = width < 500;
        const c = await b.newContext({
          viewport: { width, height: small ? 844 : 864 }, isMobile: small, hasTouch: small,
          serviceWorkers: 'block',
        });
        const calls = [];
        await c.route('**/*', route => {
          const req = route.request(), u = new URL(req.url());
          if (u.origin !== origin || u.search || req.method() !== 'GET') {
            issues.push('Unexpected request ' + u.pathname.slice(0, 80));
            return route.abort();
          }
          calls.push(u.pathname);
          return route.continue();
        });
        await c.addInitScript(() => {
          Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: async value => { window.copied = value; } },
          });
        });
        const p = await c.newPage();
        p.setDefaultTimeout(18000);
        p.on('pageerror', e => issues.push(e.message));
        p.on('response', res => {
          if (res.status() >= 400) issues.push([res.status(), new URL(res.url()).pathname]);
        });
        const click = id => small ? p.tap('#' + id) : p.click('#' + id);
        const read = id => p.textContent('#' + id);
        const val = id => p.inputValue('#region-' + id);
        const fill = (id, v) => p.fill('#region-' + id, String(v));
        const mode = id => p.locator('#region-modes label').filter({ hasText: id }).click();
        const paste = (id, v) => p.locator('#region-' + id).evaluate((input, value) => {
          const d = new DataTransfer();
          d.setData('text/plain', value);
          input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
        }, v);
        const ready = () => p.waitForFunction(() => scene.ready && scene.id === request);
        const copied = () => p.evaluate(() => window.copied);
        const fits = async () => {
          assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll(
            'body,header,nav,main,.lookup-panel,.lookup-breakdown,.lookup-actions,.lookup-title,#region-paths'
          )].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.id || n.className || n.tagName)), []);
        };
        const start = Date.now();
        const r = await p.goto(siteBase + '/#' + page);
        assert.equal(r.status(), 200);
        await p.waitForSelector('#' + page + 'Tab[aria-current="page"]');
        assert.equal(await p.locator('nav a').count(), 3);
        assert.equal(await p.locator('main:visible').count(), 1);
        await fits();
        if (page === 'file') {
          assert.equal(await read('region-name'), 'r.-1.1.mca');
          assert(!calls.some(s => s.endsWith('.wasm') || s.includes('-worker')));
          assert.equal(await p.evaluate(() => localStorage.length), 0);
          assert(!await p.isVisible('#mapActions'));
          await p.screenshot({ path: label + '-file-' + width + '.png' });
          const count = calls.length;
          await paste('x', '-0.01, -16.01, -512.1');
          assert.equal(await read('region-name'), 'r.-1.-2.mca');
          assert.match(await read('region-section'), /slot 1023 .*Y -17 is section -2, local Y 15/);
          await click('region-copy-chunk');
          assert.equal(await copied(), '-1 -33');
          await mode('Chunk');
          assert.equal(await val('x'), '-1');
          assert.equal(await val('z'), '-33');
          await mode('Region');
          assert.equal(await val('z'), '-2');
          await mode('File');
          assert.equal(await val('file'), 'r.-1.-2.mca');
          assert.match(await read('region-table'), /-1024 … -513/);
          for (const bad of ['r.1.2.mca.bak', 'r.-.2.mca', 'r.4194304.0.mca', 'r.0.0.mcr']) {
            await fill('file', bad);
            assert(await p.isVisible('#region-error'));
            assert(!await p.isVisible('#region-result'));
          }
          await paste('file', 'r.1.1.mca\nr.2.2.mca');
          assert.match(await read('region-error'), /one region/);
          await fill('file', '"D:\\SensitiveFolder\\DIM-1\\poi\\r.-1.0.mca"');
          assert.equal(await val('dimension'), 'the_nether');
          assert.equal(await val('layout'), 'legacy');
          assert.match(await read('region-paths'), /DIM-1\/region\/r\.-1\.0\.mca/);
          await click('region-copy-all');
          const summary = await copied();
          assert(!summary.includes('SensitiveFolder'));
          assert.match(summary, /DIM-1\/poi\/r\.-1\.0\.mca/);
          await fill('file', '/SensitiveFolder/dimensions/minecraft/the_end/entities/r.5.-3.mca');
          assert.equal(await val('dimension'), 'the_end');
          assert.equal(await val('layout'), 'modern');
          await p.getByRole('button', { name: 'Copy entities path' }).click();
          assert.equal(await copied(), 'dimensions/minecraft/the_end/entities/r.5.-3.mca');
          await p.selectOption('#region-dimension', 'overworld');
          assert.match(await read('region-warning'), /override/);
          await p.selectOption('#region-layout', 'legacy');
          assert.equal(await p.locator('#region-paths code').first().textContent(), 'region/r.5.-3.mca');
          await p.focus('#region-grid');
          await p.keyboard.press('ArrowRight');
          await p.keyboard.press('ArrowDown');
          await p.keyboard.press('Enter');
          assert.equal(await val('x'), '161');
          assert.equal(await val('z'), '-95');
          assert.match(await read('region-section'), /slot 33 /);
          const grid = p.locator('#region-grid');
          await grid.scrollIntoViewIfNeeded();
          const rect = await grid.boundingBox();
          if (small) await p.touchscreen.tap(rect.x + rect.width - 3, rect.y + rect.height - 3);
          else await grid.click({ position: { x: rect.width - 3, y: rect.height - 3 } });
          assert.match(await read('region-section'), /slot 1023 /);
          await mode('Block');
          assert.equal(await val('x'), '3056');
          assert.equal(await val('z'), '-1040');
          await fill('x', '-2147483648');
          await fill('z', '2147483647');
          assert.equal(await read('region-name'), 'r.-4194304.4194303.mca');
          assert.match(await read('region-warning'), /beyond/);
          await fits();
          await p.locator('#region-form button[type=submit]').click();
          assert.equal(await p.evaluate(() => document.activeElement.id), 'region-result');
          await paste('x', '/SensitiveFolder/DIM1/region/r.-3.7.mca');
          assert.equal(await val('dimension'), 'the_end');
          await click('linkLookup');
          assert.equal(await copied(), siteBase + '/#file');
          assert.equal(p.url(), siteBase + '/#file');
          assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0);
          assert.equal(calls.length, count);
          await click('region-example');
          assert.equal(await read('region-name'), 'r.-1.1.mca');
          console.log(width, '#file', r.status(), 'round trips, paths, validation, grid, private link, no additional requests');
          await click('mapTab');
          await ready();
          assert.equal(await p.inputValue('#seed'), '42');
        } else {
          await ready();
          const ms = Date.now() - start;
          assert(await p.evaluate(() => scene.data.length > 0 && scene.spots.length > 0));
          await p.screenshot({ path: label + '-' + page + '-' + width + '.png' });
          if (page === 'locator') {
            await p.selectOption('#preset', '6');
            await click('scan');
            await p.waitForFunction(() => !job && results.length > 0);
            const result = await read('message');
            const matches = await p.evaluate(() => results.length);
            await click('fileTab');
            await click('locatorTab');
            await ready();
            assert.equal(await p.evaluate(() => results.length), matches);
            console.log(width, '#locator', r.status(), ms + 'ms', result);
          } else {
            await p.goto(siteBase + '/#map?seed=-91827364550617283&dimension=nether&version=1.21.11&x=-513&z=512');
            await p.waitForFunction(() => w.seed === '-91827364550617283');
            await ready();
            await click('fileTab');
            assert.equal(p.url(), siteBase + '/#file');
            await click('region-center');
            assert.equal(await read('region-name'), 'r.-2.1.mca');
            assert.equal(await val('layout'), 'legacy');
            assert.equal(await val('dimension'), 'the_nether');
            await click('region-copy-all');
            assert(!(await copied()).includes('91827364550617283'));
            await click('linkLookup');
            assert.equal(await copied(), siteBase + '/#file');
            await click('mapTab');
            await ready();
            assert.equal(await p.inputValue('#seed'), '-91827364550617283');
            const box = await p.locator('#canvas').boundingBox();
            await p.locator('#canvas').click({ position: { x: box.width / 2, y: box.height / 2 } });
            await click('toFile');
            assert.equal(await val('dimension'), 'the_nether');
            assert.equal(p.url(), siteBase + '/#file');
            await p.goBack();
            await p.waitForSelector('#mapTab.active');
            await p.goForward();
            await p.waitForSelector('#fileTab.active');
            assert(!calls.some(s => /SensitiveFolder|91827364550617283/.test(s)));
            console.log(width, '#map', r.status(), ms + 'ms', 'map selection, history, seed isolation');
          }
        }
        await c.close();
        assert.deepEqual(issues, []);
      }
    }
  } finally { await b.close(); }
}
module.exports = check;
if (require.main === module) check(process.argv[2] || 'http://127.0.0.1:49316', process.argv[3] || 'local');
