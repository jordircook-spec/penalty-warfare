// Scripted moments of the real game for promo captures. rec.adv(n) captures n frames when recording, else skips them.
const FRAME = 32;
const S = {
  click: (rec, sel, text) => rec.page.evaluate(([sel, text]) => {
    const el = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.replace(/\s+/g, ' ').includes(text));
    if (!el) throw new Error('no ' + sel + ' ' + text);
    el.click();
  }, [sel, text]),
  ptr: (rec, sel, type) => rec.page.evaluate(([sel, type]) => {
    const el = document.querySelector(sel); if (!el) throw new Error('no ' + sel);
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
  }, [sel, type]),
  sess: (rec) => rec.page.evaluate(() => { const s = window.__app.session; if (!s) return null; const w = window.__app.world;
    return { phase: s.phase, role: s.cfg.userRole, outcome: s.outcome ?? null, kickTime: s.kickTime, now: w.engine.time, crossing: s.crossing ? [s.crossing.x, s.crossing.y] : null, ttc: w.taker.timeToContact, tstate: w.taker.state, power: s.power, charging: s.charging, locked: !!s.locked }; }),
};
S.adv = async (rec, n) => { if (rec.dir) await rec.frames_(n); else await rec.skip(n * FRAME); };
/** Wait (advancing frames, captured if recording) until fn is true. */
S.wait = async (rec, fn, arg, maxFrames = 600) => {
  for (let i = 0; i < maxFrames; i++) { if (await rec.page.evaluate(fn, arg)) return i; await S.adv(rec, 1); }
  const st = await S.sess(rec); throw new Error('wait timed out: ' + fn.toString().slice(0, 90) + ' ' + JSON.stringify(st));
};

/** Start a Quick Play match from the hub. */
S.quickPlay = async (rec, { first = 'home', diff = null } = {}) => {
  await S.click(rec, '.menu-item', 'Quick Play'); await rec.skip(900);
  if (diff) { await rec.page.evaluate((d) => { const c = [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === d); if (!c) throw new Error('no difficulty ' + d); c.click(); }, diff); await rec.skip(100); }
  if (first) await rec.page.evaluate((first) => { const lab = first === 'home' ? 'Home' : 'Away'; const c = [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === lab && e.closest('.row')?.textContent.includes('Coin toss')); c?.click(); }, first);
  await S.click(rec, 'button', 'Kick Off'); await rec.skip(300);
};

/**
 * Take a penalty like a player would: drag the aim to (x, y) over `aimFrames`, pick a style, hold SHOOT to `power`,
 * then tap again as the boot meets the ball (a timed finish).
 */
S.shoot = async (rec, { x, y, style = 'normal', power = 0.68, curve = 0, aimFrames = 18, settle = 6, timed = true, mark = null } = {}) => {
  const p = rec.page;
  const from = await p.evaluate(() => { const s = window.__app.session; s.kbAim = true; return [s.aimPt.x, s.aimPt.y]; });
  if (style !== 'normal') { await p.evaluate((label) => { const b = [...document.querySelectorAll('.style-btn')].find((e) => e.textContent.includes(label)); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, { normal: 'Driven', power: 'Power', placed: 'Finesse', chip: 'Chip', panenka: 'Panenka' }[style]); }
  if (curve) await p.evaluate((c) => { window.__app.session.curve = c; }, curve);
  for (let i = 1; i <= aimFrames; i++) {
    const k = i / aimFrames, e = 1 - (1 - k) ** 3;
    await p.evaluate(([x, y]) => window.__app.session.aimPt.set(x, y), [from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e]);
    await S.adv(rec, 1);
  }
  await S.adv(rec, settle);
  if (mark) await mark('aim');
  await S.ptr(rec, '.touch-action', 'pointerdown');
  await S.wait(rec, (pw) => window.__app.session.power >= pw, power, 120);
  await S.ptr(rec, '.touch-action', 'pointerup');
  if (mark) await mark('runup');
  if (timed) {
    // tap as the boot meets the ball
    await S.wait(rec, () => { const w = window.__app.world; return w.taker.timeToContact >= 0 && w.taker.timeToContact < 0.05; }, null, 200);
    await S.ptr(rec, '.touch-action', 'pointerdown'); await S.adv(rec, 1); await S.ptr(rec, '.touch-action', 'pointerup');
  }
};

/** In goal: watch the strike, then dive where the ball is going after a human reaction time. */
S.keep = async (rec, { react = 0, miss = false } = {}) => {
  await S.wait(rec, () => window.__app.session.kickTime >= 0 && !!window.__app.session.crossing, null, 400);
  if (react > 0) await S.wait(rec, (r) => { const s = window.__app.session; return window.__app.world.engine.time - s.kickTime >= r; }, react, 40);
  await rec.page.evaluate((miss) => { const s = window.__app.session; const c = s.crossing; s.humanDive({ x: miss ? -c.x : c.x, y: c.y }); }, miss);
};
module.exports = S;
