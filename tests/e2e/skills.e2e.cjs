// Version 1.3 player upgrades in the real game: skill points, traits, resets, the card glow-up, the rating
// chart and the drills that build skills. Run against the production build (see lib.cjs).
const { sleep, check, finish, launch, openGame } = require('./lib.cjs');

/** A save from version 1.2 (no skills yet) at level 8 with some results. */
function seed() {
  if (sessionStorage.getItem('pw-seeded')) return; // only once: reloads keep what the test did
  sessionStorage.setItem('pw-seeded', '1');
  localStorage.setItem('penalty-warfare-seen-version', '1.4.0');
  localStorage.setItem('penalty-kings-save', JSON.stringify({
    v: 2,
    settings: { quality: 'low', pace: 'quick', replays: 'off', autoFullscreen: false },
    profile: { nation: 'eng', nationAsked: true, name: 'T. Tester' },
    missions: { tutorialOffered: true, tutorialDone: true },
    career: { started: true, xp: 150 * 7 * 8 + 100, level: 8, coins: 900, reputation: 820,
      stats: { taken: 40, scored: 30, missed: 6, savedAgainst: 4, facedAsKeeper: 20, savesMade: 6, shootoutsWon: 5, shootoutsPlayed: 8, tournamentWins: 1, streak: 2, bestStreak: 9, woodwork: 1, panenkas: 0 } },
  }));
}
const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).career.skills);
const tab = (page, name) => page.locator(`.tab-row .chip:has-text("${name}")`).click();

(async () => {
  const browser = await launch();
  const { page, errors } = await openGame(browser, { context: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }, init: seed });
  await page.waitForSelector('.hub .mi-player');
  await sleep(1500);

  // ── the hub: the old save is set up, levels became points ──
  const sk = await save(page);
  check('a 1.2 save is set up with skills on the first visit', sk && sk.v === 1, sk);
  check('its 8 levels became 28 skill points', sk && sk.points === 28, sk && sk.points);
  check('the card shows the points to spend', (await text(page, '.mi-player .pm-sp')) === '+28 SP');
  const ovr0 = +(await text(page, '.mi-player .pm-ovr b'));
  check('the card rating is at least 50', ovr0 >= 50, ovr0);

  // ── My Player: Skills ──
  await page.locator('.mi-player').click(); await sleep(1200);
  check('My Player has Card, Skills, Traits and Stats tabs', (await page.locator('.tab-row .chip').allTextContents()).join('|') === 'Card|Skills · 28 pts|Traits 0/2|Stats');
  check('the Card tab has the rating chart', (await page.locator('.ovr-chart svg').count()) === 1);
  await tab(page, 'Skills'); await sleep(300);
  check('Skills lists six skills', (await page.locator('.sk-row').count()) === 6);
  check('and the points to spend', (await text(page, '.sk-pts b')) === '28');
  const fin0 = +(await text(page, '.sk-row:nth-child(1) .sk-v'));
  await page.locator('.sk-row:nth-child(1) .sk-plus').click(); await sleep(250);
  const fin1 = +(await text(page, '.sk-row:nth-child(1) .sk-v'));
  check('+1 raises Finishing by one', fin1 === fin0 + 1, [fin0, fin1]);
  check('and spends the points it costs', +(await text(page, '.sk-pts b')) === 28 - (fin0 < 70 ? 1 : fin0 < 85 ? 2 : 3));
  for (let i = 0; i < 6; i++) { await page.locator('.sk-row:nth-child(1) .sk-plus').click(); await sleep(120); }
  const after = await save(page);
  check('the save keeps what was bought', after.val.FIN === fin0 + 7 && after.bought.FIN === 7, after);
  check('the Skills tab shows the points left', (await page.locator('.tab-row .chip').nth(1).textContent()).includes(`${after.points} pts`));
  // reset: the first is free
  check('Reset is offered once points are spent', (await page.locator('.sk-head button:has-text("Reset (free)")').count()) === 1);
  await page.locator('.sk-head button:has-text("Reset")').click(); await sleep(300);
  await page.locator('.modal.dialog .btn:has-text("Reset")').click(); await sleep(300);
  const reset = await save(page);
  check('a reset gives every point back', reset.points === 28 && reset.val.FIN === fin0 && reset.resets === 1, reset);
  check('the next reset costs coins', (await page.locator('.sk-head button').count()) === 0 || (await page.locator('.sk-head button').innerText()).includes('500'));
  // spend again so the hub has a rise to celebrate
  for (let i = 0; i < 8; i++) { await page.locator('.sk-row:nth-child(2) .sk-plus').click(); await sleep(100); }

  // ── Traits ──
  await tab(page, 'Traits'); await sleep(300);
  check('nine traits, two slots', (await page.locator('.tr-item').count()) === 9 && (await page.locator('.tr-slot').count()) === 2);
  check('traits above your level are locked', (await page.locator('.tr-item.locked').count()) === 4, await page.locator('.tr-item.locked').count());
  await page.locator('.tr-item:has-text("Metronome")').click(); await sleep(200);
  await page.locator('.tr-item:has-text("Cannon")').click(); await sleep(200);
  check('two traits equip', (await page.locator('.tr-item.on').count()) === 2 && (await save(page)).traits.join() === 'metronome,cannon');
  await page.locator('.tr-item:has-text("Ice Veins")').click(); await sleep(300);
  check('a third does not fit (and says why)', (await page.locator('.tr-item.on').count()) === 2 && (await page.locator('.toast').last().textContent()).includes('full'));
  await page.locator('.tr-item:has-text("Ice-Cold Chip")').click(); await sleep(300);
  check('a locked one says what unlocks it', (await page.locator('.toast').last().textContent()).includes('Level 10'));
  await page.locator('.tr-item:has-text("Cannon")').click(); await sleep(200);
  check('tap again to take one off', (await save(page)).traits.join() === 'metronome');

  // ── the glow-up on the hub ──
  await page.locator('.page-foot .btn:has-text("Back")').click(); await sleep(1500);
  check('back on the hub the card glows up', (await page.locator('.mi-player.glow-up').count()) === 1 && (await page.locator('.mi-player .pm-up').count()) === 1);
  await sleep(2500);
  const ovr1 = +(await text(page, '.mi-player .pm-ovr b'));
  check('and counts up to the new rating', ovr1 > ovr0, [ovr0, ovr1]);
  await page.reload(); await page.waitForSelector('.hub .mi-player'); await sleep(1500);
  check('the glow-up happens once', (await page.locator('.mi-player.glow-up').count()) === 0);

  // ── the chart has a line once the rating has changed ──
  await page.locator('.mi-player').click(); await sleep(1200);
  check('the rating chart draws the rise', (await page.locator('.ovr-chart .oc-line').count()) === 1);

  // ── Training: every drill says what it builds ──
  await page.locator('.page-foot .btn:has-text("Back")').click(); await sleep(1200);
  await page.locator('.menu-item:has-text("Training")').click(); await sleep(1200);
  const builds = await page.locator('.dr-skill').allInnerTexts();
  check('each drill shows the skill it builds', builds.length === 8 && builds.map((b) => b.toLowerCase()).includes('builds placement'), builds);
  check('and how much drill practice is left today', (await page.locator('.card.muted:has-text("practice a day")').count()) === 1);

  check('no errors on the page', errors.length === 0, errors);
  await browser.close();
  finish();
})();
