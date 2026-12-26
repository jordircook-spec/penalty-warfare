// node store.cjs <stillsdir> <outdir>  → 10 App Store screenshots, 1290 × 2796, from real 1290 × 2328 game captures + a caption band
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const { CSS, logoMark } = require('./brand.cjs');
const [STILLS, OUT] = process.argv.slice(2);
const SHOTS = [
  ['1-score', 'runup', 'PICK YOUR SPOT.', '*SCORE.*', 'Aim, charge, then time your strike.'],
  ['2-save-it', 'save_replay_60', 'THEN *SAVE* THEIRS.', '', 'Read the taker. Dive, jump or stand tall.'],
  ['3-main-menu', 'hub', 'YOUR PLAYER.', '*CENTRE STAGE.*', 'Tap to celebrate. Drag to turn.'],
  ['4-camera-angles', 'cam_low', 'PICK YOUR', '*ANGLE.*', 'Four cameras to shoot from, three in goal.'],
  ['5-daily-crate', 'crate_open', 'A FREE CRATE', '*EVERY DAY.*', 'Coins, XP and Season XP. Odds shown. Never sold.'],
  ['6-free-kicks', 'fk_aim', 'CURL IT OVER', '*THE WALL.*', 'Seven free-kick spots, 18 to 28 metres out.'],
  ['7-player-creator', 'hair_Dreadlocks', 'BUILD *YOUR* PLAYER.', '', '13 haircuts, face shapes, kits and boots.'],
  ['8-your-squad', 'squad_list', 'YOUR CLUB.', '*YOUR SQUAD.*', 'Name your teammates and set the penalty order.'],
  ['9-level-up', 'card_gold', 'TRAIN. LEVEL UP.', '*GLOW UP.*', 'Skill points, traits and card glow-ups.'],
  ['10-season-pass', 'season', 'A NEW SEASON', '*EVERY MONTH.*', '30 tiers of free rewards every season.'],
];
const md = (s) => s.replace(/\*(.+?)\*/g, '<em>$1</em>');
const page = (still, a, b, sub) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1290px;height:2796px;position:relative;font-family:var(--body)}
.top{position:absolute;left:0;top:0;width:1290px;height:468px;overflow:hidden}
.top .brandbg{position:absolute;inset:0}
.mark{position:absolute;right:58px;top:58px;opacity:.95}
.h{position:absolute;left:78px;top:${b ? 74 : 112}px;font-family:var(--display);font-weight:900;font-style:italic;text-transform:uppercase;color:#fff;line-height:.9;font-size:128px;letter-spacing:-.005em;text-shadow:0 8px 30px rgba(0,0,0,.5)}
.h div{white-space:nowrap}
.h em{font-style:italic;color:var(--gold)}
.bar{position:absolute;left:84px;top:${b ? 46 : 84}px;width:150px;height:12px;background:linear-gradient(90deg,var(--gold),#ff8a00);transform:skewX(-20deg);border-radius:2px}
.sub{position:absolute;left:82px;right:200px;bottom:48px;font-size:40px;font-weight:600;line-height:1.25;color:#c9d4ea}
.shot{position:absolute;left:0;top:468px;width:1290px;height:2328px;display:block}
.edge{position:absolute;left:0;right:0;top:460px;height:8px;background:linear-gradient(90deg,var(--gold),#ff8a00 60%,var(--red))}
</style></head><body>
<div class="top"><div class="brandbg"></div><div class="mark">${logoMark(150, 'st')}</div><div class="bar"></div>
<div class="h"><div>${md(a)}</div>${b ? `<div>${md(b)}</div>` : ''}</div><div class="sub">${sub}</div></div>
<img class="shot" src="file://${still}"><div class="edge"></div></body></html>`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const pg = await browser.newPage({ viewport: { width: 1290, height: 2796 }, deviceScaleFactor: 1 });
  for (const [name, still, a, b, sub] of SHOTS) {
    const f = path.join(STILLS, `store-${still}.png`);
    if (!fs.existsSync(f)) { console.log('missing', f); continue; }
    const tmp = path.join(OUT, '_' + name + '.html'); fs.writeFileSync(tmp, page(f, a, b, sub));
    await pg.goto('file://' + tmp);
    await pg.evaluate(async () => { await document.fonts.load('900 italic 100px "Barlow Condensed"'); await document.fonts.load('600 20px Inter'); await document.fonts.ready; await document.querySelector('.shot').decode(); });
    // the headline must fit beside the logo
    const w = await pg.evaluate(() => Math.max(...[...document.querySelectorAll('.h div')].map((d) => d.getBoundingClientRect().right)));
    if (w > 1290 - 230) await pg.evaluate((w) => { const h = document.querySelector('.h'); h.style.fontSize = Math.floor(128 * (1290 - 230 - 78) / (w - 78)) + 'px'; }, w);
    await pg.screenshot({ path: path.join(OUT, name + '.png') });
    fs.unlinkSync(tmp);
    console.log('wrote', name);
  }
  await browser.close();
})().catch((e) => { console.error('FAILED', e.stack || e.message); process.exit(1); });
