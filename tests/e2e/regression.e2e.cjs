// Browser regression test: the things that worked before Stage 1 still work.
// First run, Quick Play (shooting, look/bluff, pause, a full match), free kicks, a keeper challenge,
// 2-player pass-and-play and a phone in portrait. Run against a served build (see lib.cjs).
const { pw, sleep, check, finish, launch, openGame, waitFor } = require('./lib.cjs');

const only = (process.env.E2E_ONLY || 'first,quick,freekick,challenge,twoplayer,portrait').split(',');
const lastResult = (page) => page.evaluate(() => window.__e2e.results[window.__e2e.results.length - 1]);
const resultCount = (page) => page.evaluate(() => window.__e2e.results.length);

/** Shoot with the keyboard: hold Space to charge, release; then let the kick play out. */
async function shootKeyboard(page) {
  const n = await resultCount(page);
  await page.keyboard.down('Space'); await sleep(400); await page.keyboard.up('Space');
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.waitForFunction((b) => window.__e2e.results.length > b, n, { timeout: 180000 });
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  return lastResult(page);
}

async function first(browser) {
  const { ctx, page, errors } = await openGame(browser, { fresh: true });
  check('a first launch asks for your nation', (await page.locator('.nation-tile').count()) >= 36);
  await page.locator('.nation-tile:has-text("England")').click(); await sleep(1200);
  const notNow = page.locator('text=Not now');
  if (await notNow.count()) await notNow.click();
  await page.waitForSelector('.menu-item'); await sleep(500);
  check('then the main menu, with your profile', (await page.locator('.menu-item').count()) >= 10 && /\w/.test(await page.locator('.profile-chip').innerText()));
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save') || '{}'));
  check('the save holds your nation and the new keeper counter', save.profile?.nation === 'eng' && save.keeperKicks === 0, { nation: save.profile?.nation, keeperKicks: save.keeperKicks });
  check('no errors in the browser console (first run)', errors.length === 0, errors);
  await ctx.close();
}

async function quick(browser) {
  // an old save from before Stage 1 (no keeper counter) must load and play
  const { ctx, page, errors } = await openGame(browser, { settings: { pace: 'quick' } });
  await page.locator('.menu-item:has-text("Quick Play")').click(); await sleep(700);
  await page.locator('.chip', { hasText: /^Home$/ }).click();
  await page.locator('text=Kick Off').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'our first kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  check("the Keeper's File and both LOOK buttons are there", await page.locator('.mind').isVisible() && (await page.locator('.mind .look-btn').count()) === 2);
  await page.keyboard.press('KeyZ'); await sleep(1200);
  check('Z glances left (the bluff)', await page.evaluate(() => window.__app.session.glance) === -1);
  // pause menu and its controls page
  await page.keyboard.press('Escape'); await sleep(1500);
  check('Esc pauses the match', await page.locator('.modal.pause').isVisible());
  await page.locator('.modal.pause .btn:has-text("Controls")').click(); await sleep(800);
  const ctl = await page.locator('.modal.pause').innerText();
  check('the pause Controls page explains goalkeeping', /In goal/.test(ctl), ctl.slice(0, 200));
  await page.keyboard.press('Escape'); await sleep(800);
  await page.keyboard.press('Escape'); await sleep(1500);
  check('Esc twice: back to the match', !(await page.locator('.modal.pause').count()) && await page.evaluate(() => window.__app.session?.phase) === 'aim');
  const r = await shootKeyboard(page);
  check('your penalty is struck and decided', ['goal', 'saved', 'missed', 'post', 'bar'].includes(r.outcome) && r.speedKmh > 20 && r.keeperInput === undefined, { outcome: r.outcome, speed: r.speedKmh });
  // the rest of the shootout at speed, both roles; the taker waits at the spot until you have dived
  await page.evaluate(() => { window.__e2e.holdAiWait = true; window.__app.engine.turbo = 6; });
  for (let i = 0; i < 3000; i++) {
    const s = await page.evaluate(() => ({ ph: window.__app.session?.phase, role: window.__app.session?.cfg.userRole, res: !!document.querySelector('.result-hero') }));
    if (s.res) break;
    if (s.ph === 'aim' && s.role === 'shooter') { await page.keyboard.down('Space'); await sleep(120); await page.keyboard.up('Space'); }
    else if (s.ph === 'aiWait' && s.role === 'keeper') {
      await page.keyboard.press(Math.random() < 0.5 ? 'ArrowLeft' : 'ArrowRight');
      await page.waitForFunction(() => window.__app.world.keeper.state !== 'ready', null, { timeout: 60000 });
      await page.evaluate(() => { window.__e2e.holdAiWait = false; });
      await page.waitForFunction(() => window.__app.session?.phase !== 'aiWait', null, { timeout: 60000 });
      await page.evaluate(() => { window.__e2e.holdAiWait = true; });
    } else await page.keyboard.press('r');
    await sleep(120);
  }
  await page.evaluate(() => { window.__e2e.holdAiWait = false; window.__app.engine.turbo = 1; });
  check('a full shootout reaches the result screen', await page.locator('.result-hero').isVisible());
  const kept = await page.evaluate(() => window.__e2e.results.filter((x) => x.keeperInput).map((x) => x.keeperInput.action));
  check('your kicks in goal were recorded as dives', kept.length >= 3 && kept.every((a) => a === 'dive'), kept);
  await page.locator('.page-foot .btn:has-text("Main Menu")').click(); await sleep(1500);
  check('back to the main menu', await page.locator('.menu-item').count() > 0);
  check('no errors in the browser console (Quick Play)', errors.length === 0, errors);
  await ctx.close();
}

async function freekick(browser) {
  const { ctx, page, errors } = await openGame(browser);
  await page.locator('.menu-item:has-text("Free Kicks")').click(); await sleep(800);
  await page.locator('.event-card:has-text("Practice a Spot")').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim', 'the free kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  check('the wall is set', await page.evaluate(() => !!window.__app.session.wall));
  check("no Keeper's File on free kicks", !(await page.locator('.mind').isVisible()));
  const r = await shootKeyboard(page);
  check('the free kick is struck and decided', r.freeKick === true && r.speedKmh > 20, { outcome: r.outcome, fk: r.freeKick, d: r.distance });
  check('no errors in the browser console (free kicks)', errors.length === 0, errors);
  await ctx.close();
}

async function challenge(browser) {
  const { ctx, page, errors } = await openGame(browser);
  await page.locator('.menu-item:has-text("Training")').click(); await sleep(800);
  await page.locator('.chip:has-text("Aggressive")').click();
  await page.locator('.event-card:has-text("Goalkeeper Challenge")').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'the challenge', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const card = await page.locator('.player-card').innerText();
  check('the keeper you chose is recast as a Gambler (aggressive)', /Gambler/.test(card), card);
  const k = await page.evaluate(() => window.__app.session.cfg.keeperTeam.keeper);
  check('recast keepers keep their seven attributes', k.attrs && Object.keys(k.attrs).length === 7 && k.personality === 'aggressive', k.attrs);
  const r = await shootKeyboard(page);
  check('the challenge kick is decided', !!r.outcome, r.outcome);
  check('no errors in the browser console (keeper challenge)', errors.length === 0, errors);
  await ctx.close();
}

async function twoplayer(browser) {
  const { ctx, page, errors } = await openGame(browser);
  await page.locator('.menu-item:has-text("2 Players")').click(); await sleep(1000);
  await page.locator('text=Kick Off').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.waitForSelector('.handoff', { timeout: 240000 });
  await page.locator('.ho-go').click(); await sleep(500);
  await page.locator('.ho-zone:has-text("Top left")').click(); await sleep(500);
  await page.locator('.ho-go').click();
  await waitFor(page, (s) => s.phase === 'aim', 'the 2-player kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  check('2 players: both kicks are taken by people (no goalkeeping controls)', await page.evaluate(() => window.__app.session.cfg.userRole) === 'shooter');
  const r = await shootKeyboard(page);
  check('the picked dive was carried out (Top left)', r.keeperSide !== 0, { keeperSide: r.keeperSide, outcome: r.outcome });
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.waitForSelector('.handoff', { timeout: 240000 });
  check('then the device is handed over for the next kick', /Pass the device/.test(await page.locator('.handoff').innerText()));
  await page.locator('.ho-quit').click(); await sleep(2500);
  // quitting returns you to the screen you started from: the 2-player setup
  check('quitting goes back to the 2-player setup', await page.locator('text=Kick Off').isVisible());
  check('no errors in the browser console (2 players)', errors.length === 0, errors);
  await ctx.close();
}

async function portrait(browser) {
  const { ctx, page, errors } = await openGame(browser, { context: { ...pw.devices['iPhone 14'] } });
  const cdp = await ctx.newCDPSession(page);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await page.locator('.menu-item:has-text("Quick Play")').tap(); await sleep(800);
  await page.locator('.chip', { hasText: /^Home$/ }).tap();
  await page.locator('text=Kick Off').tap();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'our kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const shoot = page.locator('.touch-action');
  check('portrait: the SHOOT button is there', await shoot.isVisible() && /SHOOT/.test(await shoot.innerText()));
  // drag to aim, then hold and release SHOOT
  const vp = page.viewportSize();
  const before = await page.evaluate(() => ({ x: window.__app.session.aimPt.x, y: window.__app.session.aimPt.y }));
  await finger('touchStart', vp.width * 0.5, vp.height * 0.55);
  for (let i = 1; i <= 5; i++) { await finger('touchMove', vp.width * 0.5 - i * 14, vp.height * 0.55 - i * 6); await sleep(60); }
  await sleep(800); await finger('touchEnd'); await sleep(800);
  const after = await page.evaluate(() => ({ x: window.__app.session.aimPt.x, y: window.__app.session.aimPt.y }));
  check('portrait: dragging on the pitch moves the aim', Math.hypot(after.x - before.x, after.y - before.y) > 0.2, { before, after });
  const b = await shoot.boundingBox();
  const n = await resultCount(page);
  await finger('touchStart', b.x + b.width / 2, b.y + b.height / 2); await sleep(500); await finger('touchEnd');
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.waitForFunction((c) => window.__e2e.results.length > c, n, { timeout: 180000 });
  const r = await lastResult(page);
  check('portrait: the penalty is struck with the SHOOT button', r.speedKmh > 20 && !!r.outcome, { outcome: r.outcome, speed: r.speedKmh });
  check('no errors in the browser console (portrait)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  for (const [name, fn] of Object.entries({ first, quick, freekick, challenge, twoplayer, portrait })) {
    if (!only.includes(name)) continue;
    try { await fn(browser); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
  }
  await browser.close();
  finish();
})();
