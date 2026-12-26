// Browser test for Stage 1 (goalkeeping): you in goal with keyboard, mouse, controller and touch,
// and the keeper attribute cards. Run against a served build (see lib.cjs):  node tests/e2e/keeper.e2e.cjs
const { pw, sleep, check, finish, launch, openGame, startDrill, state, waitFor, nextKeeperKick, playOut } = require('./lib.cjs');

const only = (process.env.E2E_ONLY || 'cards,desktop,pad,touch,landscape').split(',');

async function cards(browser) {
  // Standard pace so the first kick has the walk-up with the keeper introduction
  const { ctx, page, errors } = await openGame(browser, { settings: { pace: 'standard' } });
  await page.locator('.menu-item:has-text("Quick Play")').click();
  await page.waitForSelector('.gk-card');
  const read = () => page.evaluate(() => {
    const c = document.querySelector('.gk-card');
    return { name: c.querySelector('.gk-name')?.textContent, sub: c.querySelector('.gk-sub')?.textContent, ovr: c.querySelector('.gk-ovr')?.textContent, rows: [...c.querySelectorAll('.gk-attr')].map((r) => r.textContent), note: c.querySelector('.gk-note')?.textContent };
  });
  const a = await read();
  check('Quick Play shows the opponent keeper with seven attributes', a.rows.length === 7 && !!a.name && /\d+/.test(a.ovr), a);
  check('the card gives age, type and how to beat him', /\d+ · /.test(a.sub) && a.note.length > 20, a);
  const tiles = page.locator('.card:has(h3:has-text("Opponent")) .team-tile');
  const n = await tiles.count();
  let b = a;
  for (let i = 0; i < n && b.name === a.name; i++) { if ((await tiles.nth(i).getAttribute('class')).includes('on')) continue; await tiles.nth(i).click(); await sleep(200); b = await read(); }
  check('the card follows the opponent you pick', b.name !== a.name && b.rows.length === 7, [a.name, b.name]);
  // we shoot first, so the first kick has the walk-up and the keeper introduction
  await page.locator('.chip', { hasText: /^Home$/ }).click();
  await page.evaluate(() => { window.__e2e.intros = []; new MutationObserver(() => { const c = document.querySelector('.intro-card'); if (c) window.__e2e.intros.push(c.textContent); }).observe(document.body, { childList: true, subtree: true }); });
  await page.locator('text=Kick Off').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'our first kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const intros = await page.evaluate(() => window.__e2e.intros);
  const gk = intros.find((t) => t.startsWith('Goalkeeper'));
  check('the walk-up introduces the keeper with age, type and rating', !!gk && /\d+ · .+ · .+ · \d+ OVR/.test(gk), gk ?? intros);
  await page.waitForSelector('.mind .mf-gk');
  const line = await page.locator('.mind .mf-gk').textContent();
  check("the Keeper's File names him with his rating and best attribute", line.includes(b.name.split(' ').pop()) && /\d+/.test(line), line);
  check('no errors in the browser console (cards)', errors.length === 0, errors);
  await ctx.close();
}

async function desktop(browser) {
  const { ctx, page, errors } = await openGame(browser);
  await startDrill(page, 'Keeper Practice');
  let s = await nextKeeperKick(page);
  check('Keeper Practice puts you in goal', s.role === 'keeper' && s.phase === 'aiWait');
  const hint = await page.locator('.hint').innerText();
  check('the hint lists the keeper keys', /A\s*D\s*move/.test(hint) && /Space/.test(hint) && /click/.test(hint), hint);
  check('no DIVE button in goal', !(await page.locator('.touch-action').isVisible()));
  check('you start in the middle of your line', Math.abs(s.kx) < 0.05 && Math.abs(s.manualX) < 1e-6, s);
  // move: in this view screen right is world -x
  await page.keyboard.down('KeyD');
  s = await waitFor(page, (x) => x.manualX <= -0.4, 'D to move the keeper', 60000);
  await page.keyboard.up('KeyD');
  s = await waitFor(page, (x) => x.kx <= -0.25, 'the keeper to step across', 60000);
  check('D moves you to your right', s.manualX <= -0.4 && s.kx < -0.2 && s.kState === 'ready', s);
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.keyboard.down('KeyA');
  s = await waitFor(page, (x) => x.manualX >= 1.19, 'A to move to the far left', 60000);
  await sleep(1500);
  await page.keyboard.up('KeyA');
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  s = await state(page);
  check('A moves you left, and no further than 1.2 m from the middle', s.manualX >= 1.19 && s.manualX <= 1.2 + 1e-9, s);
  // dive: ← = your left = world +x
  await page.keyboard.press('ArrowLeft');
  s = await waitFor(page, (x) => x.kState !== 'ready', 'the dive', 60000);
  check('← dives to your left', s.diveSide === 1 && s.kInput.action === 'dive', s);
  check('a dive before the run-up counts as very early', s.kInput.at <= -1, s.kInput);
  let r = await playOut(page);
  check('the result records your dive and where you stood', r.keeperInput?.action === 'dive' && r.keeperSide === 1 && r.keeperInput.standX > 1, r.keeperInput);
  check('an early dive is judged at the strike', ['Early', 'Read'].includes(r.keeperInput?.timing), r.keeperInput);
  const t = await page.evaluate(() => window.__e2e.timings.slice());
  check('the call-out tells you it was early', t.some((x) => /Early guess|Too early/.test(x)), t);
  // stand tall
  s = await nextKeeperKick(page);
  check('every kick starts in the middle again', Math.abs(s.manualX) < 1e-6 && Math.abs(s.kx) < 0.05, s);
  await page.keyboard.press('Space');
  s = await waitFor(page, (x) => x.standTall, 'Space to stand tall', 60000);
  check('Space: stand tall and react', s.kInput.action === 'react' && s.kInput.timing === 'Stood tall', s.kInput);
  const x0 = s.manualX;
  await page.keyboard.down('KeyD'); await sleep(2500); await page.keyboard.up('KeyD');
  s = await state(page);
  check('standing tall sets your feet', s.manualX === x0 && s.kState === 'ready', s);
  r = await playOut(page);
  check('the result records that you stood tall', r.keeperInput?.action === 'react' && r.keeperInput.timing === 'Stood tall', r.keeperInput);
  // mouse: the screen stands for the goal mouth; low on the right = bottom corner to your right
  s = await nextKeeperKick(page);
  const W = 1280, H = 720, px = ((0.7 + 1) / 2) * W, py = ((1 + 0.8) / 2) * H;
  await page.mouse.move(px - 60, py - 20);
  await page.mouse.move(px, py, { steps: 3 });
  await sleep(1500);
  const ring = await page.evaluate(() => { const g = window.__app.session.keeperReticle; return { vis: g.visible, x: g.position.x, y: g.position.y }; });
  check('the blue ring follows the mouse', ring.vis && ring.x < -0.3 && ring.y < 1.9, ring);
  await page.mouse.down(); await sleep(150); await page.mouse.up();
  s = await waitFor(page, (x) => x.kState !== 'ready', 'the click to dive', 60000);
  check('a click low on the right dives low to your right', s.diveSide === -1 && s.kInput.action === 'dive', s);
  await playOut(page);
  check('no errors in the browser console (desktop)', errors.length === 0, errors);
  await ctx.close();
}

async function pad(browser) {
  const init = () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    window.__pad = { id: 'Test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad] });
  };
  const { ctx, page, errors } = await openGame(browser, { init });
  await startDrill(page, 'Keeper Practice');
  let s = await nextKeeperKick(page);
  const hint = await page.locator('.hint').innerText();
  check('with a controller the hint shows the sticks', /Left stick/.test(hint) && /Right stick/.test(hint), hint);
  await page.evaluate(() => { window.__pad.axes[0] = 1; });
  s = await waitFor(page, (x) => x.manualX <= -0.4, 'the left stick to move the keeper', 60000);
  await page.evaluate(() => { window.__pad.axes[0] = 0; });
  check('left stick right moves you to your right', s.manualX <= -0.4, s);
  await page.evaluate(() => { window.__pad.axes[2] = -1; });
  s = await waitFor(page, (x) => x.kState !== 'ready', 'the right stick to dive', 60000);
  await page.evaluate(() => { window.__pad.axes[2] = 0; });
  check('right stick left dives to your left', s.diveSide === 1 && s.kInput.action === 'dive', s);
  await playOut(page);
  s = await nextKeeperKick(page);
  await page.evaluate(() => { window.__pad.axes[3] = -1; });
  s = await waitFor(page, (x) => x.kState !== 'ready', 'right stick up to jump', 60000);
  await page.evaluate(() => { window.__pad.axes[3] = 0; });
  check('right stick up jumps', s.kInput.action === 'jump', s);
  await playOut(page);
  s = await nextKeeperKick(page);
  await page.evaluate(() => { window.__pad.buttons[0] = { pressed: true, touched: true, value: 1 }; });
  s = await waitFor(page, (x) => x.standTall, 'A to stand tall', 60000);
  await page.evaluate(() => { window.__pad.buttons[0] = { pressed: false, touched: false, value: 0 }; });
  check('A: stand tall and react', s.kInput.action === 'react', s.kInput);
  await playOut(page);
  check('no errors in the browser console (controller)', errors.length === 0, errors);
  await ctx.close();
}

async function touch(browser, device, label) {
  const { ctx, page, errors } = await openGame(browser, { context: { ...pw.devices[device] } });
  const cdp = await ctx.newCDPSession(page);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  // a quick gesture is sent in one go, the way a real finger produces it (software rendering here manages 1-2 fps)
  const gesture = (steps) => Promise.all(steps.map(([type, x, y]) => finger(type, x, y)));
  await startDrill(page, 'Keeper Practice', true);
  let s = await nextKeeperKick(page);
  const vp = page.viewportSize(), cx = vp.width / 2, cy = vp.height * 0.6;
  if (label === 'portrait') {
    const hint = await page.locator('.hint').innerText();
    check(`${label}: the hint explains drag, swipe and tap`, /Drag/.test(hint) && /Swipe/.test(hint) && /Tap/.test(hint), hint);
    check(`${label}: no DIVE button in goal`, !(await page.locator('.touch-action').isVisible()));
    // drag slowly to the right: you shuffle to your right, nothing else
    await finger('touchStart', cx, cy);
    for (let i = 1; i <= 6; i++) { await finger('touchMove', cx + i * 15, cy); await sleep(80); }
    s = await waitFor(page, (x) => x.manualX <= -0.5, 'the drag to move the keeper', 60000);
    await sleep(900);
    await finger('touchEnd');
    await sleep(1500);
    s = await state(page);
    check(`${label}: dragging moves you along your line without diving`, s.manualX <= -0.5 && s.kState === 'ready' && !s.standTall, s);
  }
  // a quick flick to the left: dive to your left
  await gesture([['touchStart', cx + 60, cy], ...[1, 2, 3, 4].map((i) => ['touchMove', cx + 60 - i * 40, cy - i * 4]), ['touchEnd']]);
  s = await waitFor(page, (x) => x.kState !== 'ready', 'the swipe to dive', 60000);
  check(`${label}: a flick left dives to your left`, s.diveSide === 1 && s.kInput.action === 'dive', s);
  await playOut(page);
  // a flick straight up: jump
  s = await nextKeeperKick(page);
  await gesture([['touchStart', cx, cy + 40], ...[1, 2, 3, 4].map((i) => ['touchMove', cx + 2, cy + 40 - i * 40]), ['touchEnd']]);
  s = await waitFor(page, (x) => x.kState !== 'ready', 'the swipe up', 60000);
  check(`${label}: a flick up jumps`, s.kInput.action === 'jump', s);
  await playOut(page);
  // a tap: stand tall
  s = await nextKeeperKick(page);
  await gesture([['touchStart', cx, cy], ['touchEnd']]);
  s = await waitFor(page, (x) => x.standTall, 'the tap to stand tall', 60000);
  check(`${label}: a tap stands tall`, s.kInput.action === 'react' && s.kState === 'ready', s);
  await playOut(page);
  check(`no errors in the browser console (${label})`, errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  try {
    if (only.includes('cards')) await cards(browser);
    if (only.includes('desktop')) await desktop(browser);
    if (only.includes('pad')) await pad(browser);
    if (only.includes('touch')) await touch(browser, 'iPhone 14', 'portrait');
    if (only.includes('landscape')) await touch(browser, 'iPhone 14 landscape', 'landscape');
  } catch (e) {
    check('the test ran to the end', false, e.message.split('\n')[0]);
  }
  await browser.close();
  finish();
})();
