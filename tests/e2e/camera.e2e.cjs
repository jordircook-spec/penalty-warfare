// Browser test: the penalty cameras. Each of the four shooting views and the three views in goal keeps what you need
// in shot (both posts and the crossbar while you aim; the ball and the taker while you wait in goal), the camera button
// and V switch views mid-kick and name the new one, the choice is saved for later kicks and shown in Settings, and a
// kick taken from a non-default view plays out normally.
// Run against a served build (see lib.cjs).
const { pw, sleep, check, finish, launch, openGame, state } = require('./lib.cjs');

/** stop at your next kick as shooter or in goal, skipping intros; kicks on the way are played out quickly */
async function toKick(page, role) {
  await page.evaluate(() => { window.__e2e.holdAiWait = true; window.__app.engine.turbo = 6; });
  const t0 = Date.now();
  for (;;) {
    const s = await state(page);
    if (s && ((role === 'shooter' && s.phase === 'aim' && s.role === 'shooter') || (role === 'keeper' && s.phase === 'aiWait' && s.role === 'keeper'))) break;
    if (Date.now() - t0 > 180000) throw new Error('no kick: ' + JSON.stringify(s));
    if (s && s.phase === 'intro') await page.keyboard.press('r');
    if (s && role === 'keeper' && s.phase === 'aim' && s.role === 'shooter') { await page.keyboard.down('Space'); await sleep(450); await page.keyboard.up('Space'); }
    if (s && role === 'shooter' && s.phase === 'aiWait' && s.role === 'keeper') await page.evaluate(() => { window.__e2e.holdAiWait = false; });
    await sleep(150);
  }
  await page.evaluate(() => { window.__app.engine.turbo = 1; window.__e2e.holdAiWait = true; });
}
/** wait for the camera blend to finish (software WebGL renders a few frames a second) */
const settle = async (page) => { for (let i = 0; i < 40; i++) { if (await page.evaluate(() => window.__app.world.director.t > 1.2)) return; await sleep(250); } };
/** on-screen positions of world points, as fractions of the viewport */
const onScreen = (page, pts) => page.evaluate((pts) => {
  const cam = window.__app.engine.camera, V = cam.position.constructor;
  return pts.map(([x, y, z]) => { const v = new V(x, y, z).project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, front: v.z < 1 }; });
}, pts);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).settings);

async function run(browser, name, dev) {
  const { ctx, page, errors } = await openGame(browser, { context: { ...dev, deviceScaleFactor: 1 }, settings: { hints: 'off' } });
  await page.locator('.menu-item:has-text("Quick Play")').tap(); await sleep(900);
  await page.locator('text=Kick Off').first().tap();
  await toKick(page, 'shooter');
  check(`the camera button shows while you aim (${name})`, await page.locator('.hud-cam').isVisible());
  const views = [];
  for (let i = 0; i < 4; i++) {
    await settle(page);
    const s = await saved(page), view = s.camShoot ?? 'broadcast';
    const [pl, pr, bl, br] = await onScreen(page, [[-3.66, 2.44, 0], [3.66, 2.44, 0], [-3.66, 0, 0], [3.66, 0, 0]]);
    const inView = [pl, pr, bl, br].every((p) => p.front && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1);
    check(`shooting, ${view}: both posts and the crossbar are in shot (${name})`, inView, { pl, pr, bl, br });
    views.push(view);
    if (i < 3) {
      if (i % 2) await page.keyboard.press('v'); else await page.locator('.hud-cam').tap();
      await sleep(400);
      check(`switching names the new view (${name}, ${i + 1})`, /Camera: /.test(await page.locator('.cam-tag').textContent()));
    }
  }
  check(`the four shooting views are Broadcast, Player, Low and High (${name})`, views.join(',') === 'broadcast,player,low,high', views);
  // take the kick from the High view and let it play out
  const before = await page.evaluate(() => window.__e2e.results.length);
  await page.keyboard.down('Space'); await sleep(600); await page.keyboard.up('Space');
  await page.waitForFunction(() => ['flight', 'react'].includes(window.__app.session?.phase), null, { timeout: 60000 }).catch(() => {});
  check(`the camera button hides once the ball is struck (${name})`, !(await page.locator('.hud-cam').isVisible()));
  await page.evaluate(() => { window.__app.engine.turbo = 3; });
  await page.waitForFunction((b) => window.__e2e.results.length > b, before, { timeout: 120000 }).catch(() => {});
  check(`a kick from the High view plays out (${name})`, await page.evaluate((b) => window.__e2e.results.length > b, before));
  check(`your choice is kept for the next kick (${name})`, (await saved(page)).camShoot === 'high');

  await toKick(page, 'keeper');
  const kv = [];
  for (let i = 0; i < 3; i++) {
    await settle(page);
    const view = (await saved(page)).camKeep ?? 'behind';
    const [ball, head] = await onScreen(page, [[0, 0.11, 11], [0, 1.8, 13]]);
    const ok = [ball, head].every((p) => p.front && p.x > 0.05 && p.x < 0.95 && p.y > 0.05 && p.y < 0.95);
    check(`in goal, ${view}: the ball and the taker are in shot (${name})`, ok, { ball, head });
    kv.push(view);
    if (i < 2) { await page.locator('.hud-cam').tap(); await sleep(400); }
  }
  check(`the three views in goal are Behind, Eye level and Behind the net (${name})`, kv.join(',') === 'behind,eye,net', kv);
  await page.evaluate(() => { window.__e2e.holdAiWait = false; window.__app.engine.turbo = 3; });
  const b2 = await page.evaluate(() => window.__e2e.results.length);
  await page.waitForFunction((b) => window.__e2e.results.length > b, b2, { timeout: 120000 }).catch(() => {});
  check(`a kick faced from behind the net plays out (${name})`, await page.evaluate((b) => window.__e2e.results.length > b, b2));
  check(`no errors in the browser console (${name})`, errors.length === 0, errors);
  await ctx.close();
}

async function settings(browser) {
  const { ctx, page, errors } = await openGame(browser, { settings: { camShoot: 'low', camKeep: 'net' } });
  await page.locator('.hub-gear').click(); await sleep(900);
  const txt = await page.locator('.page').first().innerText();
  check('Settings lists the cameras with your choice selected', /cameras/i.test(txt) && (await page.locator('.chip.on:has-text("Low")').count()) === 1 && (await page.locator('.chip.on:has-text("Behind the net")').count()) === 1);
  await page.locator('.chip:has-text("Player")').first().click(); await sleep(300);
  check('and a new pick is saved', (await saved(page)).camShoot === 'player');
  check('no errors in the browser console (settings)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  const ip = pw.devices['iPhone 15 Pro'];
  await run(browser, 'iPhone portrait', { ...ip, viewport: { width: 393, height: 852 } });
  await run(browser, 'iPhone landscape', { ...ip, viewport: { width: 852, height: 393 } });
  await settings(browser);
  await browser.close();
  finish();
})();
