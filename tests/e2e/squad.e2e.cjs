// Browser test: your own team. In the Locker Room's Squad tab you rename a teammate, give them a free shirt number (a
// taken one is refused with the owner's name), change their look (shown on the 3D model), move them up the penalty order
// and edit your keeper; the match then fields that squad in that order. Playing for a nation, the national squad shows
// with only the order to change. Reset puts everything back.
// Run against a served build (see lib.cjs).
const { pw, sleep, check, finish, launch, openGame, state } = require('./lib.cjs');

const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')));
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('.sq-list .sq-row')].map((r) => ({ name: r.querySelector('.sq-name b').textContent, num: r.querySelector('.sq-num').textContent, pos: r.querySelector('.sq-pos').textContent })));
async function openSquad(page) {
  await page.locator('.tab-customise').tap(); await sleep(1200);
  await page.locator('.tab-row .chip:text-is("Squad")').tap(); await sleep(700);
}

async function club(browser) {
  const ip = pw.devices['iPhone 15 Pro'];
  const { ctx, page, errors } = await openGame(browser, { context: { ...ip, deviceScaleFactor: 1 }, settings: { hints: 'off' }, init: () => {
    const s = JSON.parse(localStorage.getItem('penalty-kings-save') || '{}');
    if (!s.__squadSeeded) { s.profile = { ...(s.profile || {}), nation: '', nationAsked: true, name: 'T. Tester', number: 10 }; s.__squadSeeded = true; localStorage.setItem('penalty-kings-save', JSON.stringify(s)); }
  } });
  await openSquad(page);
  let r = await rows(page);
  check('the Squad tab lists your five penalty takers and your keeper', r.length === 6 && r[0].name === 'T. Tester' && r[5].pos === 'GK', r);
  check('no two players share a shirt number', new Set(r.map((x) => x.num)).size === 6, r.map((x) => x.num));
  // edit the second taker
  await page.locator('.sq-row').nth(1).locator('.sq-ed').tap(); await sleep(800);
  const looked = await page.evaluate(() => window.__app.world.taker.model.kitNumber ?? null);
  const name = page.locator('.sq-editor input[aria-label="Name"]');
  await name.fill('Z. Striker'); await name.dispatchEvent('change'); await sleep(400);
  await page.locator('.sq-editor input[aria-label="Shirt number"]').fill('10'); await sleep(300);
  check('a taken number is refused, naming its owner', /T\. Tester/.test(await page.locator('.sq-clash').textContent()) && (await save(page)).profile.squad.mates[0].number !== 10);
  const num = page.locator('.sq-editor input[aria-label="Shirt number"]');
  await num.fill('23'); await num.dispatchEvent('change'); await sleep(500);
  const before = JSON.stringify((await save(page)).profile.squad.mates[0].look);
  await page.locator('.sq-editor .btn:text-is("Random look")').tap(); await sleep(600);
  const s1 = await save(page);
  check('the name, number and a new look are saved', s1.profile.squad.mates[0].name === 'Z. Striker' && s1.profile.squad.mates[0].number === 23 && JSON.stringify(s1.profile.squad.mates[0].look) !== before, s1.profile.squad.mates[0]);
  await page.locator('.sq-editor .btn:text-is("Done")').tap(); await sleep(500);
  // move them to take the first kick
  await page.locator('.sq-row').nth(1).locator('.sq-mv').first().tap(); await sleep(500);
  r = await rows(page);
  check('moving them up puts them first in the penalty order', r[0].name === 'Z. Striker' && r[1].name === 'T. Tester', r.map((x) => x.name));
  // the keeper
  await page.locator('.sq-row.gk .sq-ed').tap(); await sleep(600);
  const kn = page.locator('.sq-editor input[aria-label="Name"]');
  await kn.fill('G. Wall'); await kn.dispatchEvent('change'); await sleep(400);
  check('your keeper can be renamed too', (await save(page)).profile.squad.keeper.name === 'G. Wall');
  await page.locator('.sq-editor .btn:text-is("Done")').tap(); await sleep(400);

  // the match fields that squad in that order
  await page.locator('.tab-home').tap(); await sleep(1200);
  const team = await page.evaluate(() => { const t = window.__app.userTeam; return { takers: t.takers.map((x) => x.name), keeper: t.keeper.name }; });
  check('your team fields the squad in your order, with your keeper', team.takers[0] === 'Z. Striker' && team.takers[1] === 'T. Tester' && team.keeper === 'G. Wall', team);
  await page.locator('.menu-item:has-text("Quick Play")').tap(); await sleep(900);
  await page.locator('.qp-grid .team-tile').first().tap().catch(() => {});
  await page.locator('text=Kick Off').first().tap();
  await page.evaluate(() => { window.__e2e.holdAiWait = true; window.__app.engine.turbo = 6; });
  let first = null;
  for (let i = 0; i < 400 && !first; i++) {
    const s = await state(page);
    if (s && s.phase === 'intro') await page.keyboard.press('r');
    if (s && s.phase === 'aiWait') await page.evaluate(() => { window.__e2e.holdAiWait = false; });
    if (s && s.phase === 'aim' && s.role === 'shooter') first = await page.evaluate(() => window.__app.session.cfg.shooter.name);
    await sleep(150);
  }
  check('in a match, your first penalty is taken by the player you put first', first === 'Z. Striker', first);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  await page.keyboard.press('Escape'); await sleep(700);
  await page.locator('.btn:text-is("Quit match")').first().click(); await sleep(600);
  await page.locator('.modal .btn:text-is("Quit")').last().click(); await sleep(1500);
  // back out to the hub from wherever the quit lands
  for (let i = 0; i < 6 && !(await page.locator('.hub').count()); i++) { await page.locator('[data-back]').first().click().catch(() => {}); await sleep(1200); }

  // reset
  await openSquad(page).catch(() => {});
  if (await page.locator('.btn:text-is("Reset squad")').count()) {
    await page.locator('.btn:text-is("Reset squad")').tap(); await sleep(400);
    await page.locator('.modal .btn:has-text("Reset")').tap(); await sleep(600);
    r = await rows(page);
    check('Reset squad puts the original squad and order back', r[0].name === 'T. Tester' && r[1].name === 'J. Silva' && r[5].name === 'M. Castell', r.map((x) => x.name));
  } else check('Reset squad puts the original squad and order back', false, 'no reset button');
  check('no errors in the browser console (own club)', errors.length === 0, errors);
  await ctx.close();
}

async function nation(browser) {
  const ip = pw.devices['iPhone 15 Pro'];
  const { ctx, page, errors } = await openGame(browser, { context: { ...ip, deviceScaleFactor: 1 } });
  await openSquad(page);
  const r = await rows(page);
  check('playing for a nation, the national squad is listed', r.length === 6 && r[1].name !== 'J. Silva', r.map((x) => x.name));
  check('with no editing of names or looks', (await page.locator('.sq-ed').count()) === 0);
  check('but the order can still be set', (await page.locator('.sq-mv:not([disabled])').count()) >= 8);
  const nums = r.map((x) => x.num);
  check('and no teammate wears your number', nums.filter((n) => n === nums[0]).length === 1, nums);
  check('no errors in the browser console (nation)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  await club(browser);
  await nation(browser);
  await browser.close();
  finish();
})();
