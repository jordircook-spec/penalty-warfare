// node social.cjs <capdir> <outdir> → images for social media, made from real captured frames of the game
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const { CSS, logoMark, CTA } = require('./brand.cjs');
const [CAP, OUT] = process.argv.slice(2);
const meta = (o, c) => JSON.parse(fs.readFileSync(path.join(CAP, o, c, 'meta.json'), 'utf8'));
const frame = (o, c, i) => `file://${path.join(CAP, o, c, String(i).padStart(5, '0') + '.png')}`;
const mark = (o, c, m, d = 0) => frame(o, c, meta(o, c).marks[m] + d);
// the save frame: frames after the replay's mark, where the glove meets the ball (pick it by eye from each capture)
const SAVE_D = process.env.SAVE_D !== undefined ? +process.env.SAVE_D : 14;
const md = (s) => s.replace(/\*(.+?)\*/g, '<em>$1</em>');
const FINE = 'Free to play · Ads and optional in-app purchases · All players, clubs and brands are fictional';
const head = (extra) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{position:relative;overflow:hidden;font-family:var(--body);color:#fff}
.brandbg{position:absolute;inset:0}
.h{font-family:var(--display);font-weight:900;font-style:italic;text-transform:uppercase;line-height:.88;letter-spacing:-.005em;text-shadow:0 8px 30px rgba(0,0,0,.55)}
.h div{white-space:nowrap}
.h em{font-style:italic;color:var(--gold)}
.kick{font-weight:800;letter-spacing:.32em;color:var(--gold);text-transform:uppercase}
.bar{height:12px;width:150px;background:linear-gradient(90deg,var(--gold),#ff8a00);transform:skewX(-20deg);border-radius:2px}
.pill{display:inline-block;white-space:nowrap;flex-shrink:0;font-family:var(--display);font-weight:800;letter-spacing:.12em;color:#0b1630;background:linear-gradient(180deg,#ffe066,#f5a518);border-radius:999px;box-shadow:0 14px 40px rgba(245,165,24,.35)}
.fine{font-weight:600;color:rgba(255,255,255,.7)}
.phone{position:absolute;overflow:hidden;box-shadow:0 50px 140px rgba(0,0,0,.7),0 0 0 3px rgba(255,255,255,.14)}
.phone img{display:block;width:100%;height:100%}
.brand{display:flex;align-items:center;gap:18px}
.brand .wm .a{font-size:20px;margin-bottom:4px}
.brand .wm .b{font-size:64px}
${extra}</style></head><body>`;
const brand = (size = 88, id = 'b') => `<div class="brand"><div>${logoMark(size, id)}</div><div class="wm"><span class="a">PENALTY</span><span class="b"><span>WAR</span>FARE</span></div></div>`;

// a tall story: headline on top, the real screen in the middle, "coming soon" at the bottom
const story = (src, kicker, lines) => head(`
body{width:1080px;height:1920px}
.top{position:absolute;left:72px;top:150px}
.top .kick{font-size:30px;margin:22px 0 14px 4px}
.top .h{font-size:132px}
.phone{left:168px;top:640px;width:744px;height:1323px;border-radius:44px}
.foot{position:absolute;left:0;right:0;bottom:0;height:420px;background:linear-gradient(180deg,rgba(5,10,23,0),rgba(5,10,23,.92) 38%);display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:64px;gap:28px}
.foot .pill{font-size:50px;padding:14px 44px 12px}
.foot .fine{font-size:24px}
.logo{position:absolute;right:66px;top:60px}`) +
  `<div class="brandbg"></div><div class="logo">${logoMark(120, 's')}</div>
  <div class="top"><div class="bar"></div><div class="kick">${kicker}</div><div class="h">${lines.map((l) => `<div>${md(l)}</div>`).join('')}</div></div>
  <div class="phone"><img src="${src}"></div>
  <div class="foot">${brand(84, 'f')}<div class="pill">${CTA}</div><div class="fine">${FINE}</div></div></body></html>`;

// a square: one cinematic frame, cropped (cx, cy = the point to centre on, as fractions; z = zoom)
const square = (src, cx, cy, z, kicker, lines, pos = 'bl', o = {}) => head(`
body{width:1080px;height:1080px;background:#000}
.bg{position:absolute;inset:0;background-image:url('${src}');${o.portTop !== undefined
    ? `background-size:1080px auto;background-position:0 ${-o.portTop}px`
    : `background-size:${z * 100 * 1920 / 1080}% auto;background-position:${cx * 100}% ${cy * 100}%`}}
.shade{position:absolute;inset:0;background:linear-gradient(${pos === 'bl' ? '20deg' : '160deg'},rgba(4,9,22,.92) 0%,rgba(4,9,22,.55) 38%,rgba(4,9,22,0) 62%)}
.shade2{position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(0deg,rgba(4,9,22,.97) 0,rgba(4,9,22,.9) 135px,rgba(4,9,22,0) 260px)}
.txt{position:absolute;left:64px;${pos === 'bl' ? 'bottom:150px' : 'top:90px'}}
.txt .kick{font-size:26px;margin:18px 0 10px 4px}
.txt .h{font-size:118px}
.logo{position:absolute;${o.logoLeft ? 'left' : 'right'}:56px;top:52px}
.foot{position:absolute;left:64px;right:64px;bottom:52px;display:flex;align-items:center;justify-content:space-between;gap:24px}
.foot .pill{font-size:34px;padding:10px 28px 8px}
.foot .fine{font-size:19px;max-width:520px;text-align:right}`) +
  `<div class="bg"></div><div class="shade"></div><div class="shade2"></div><div class="logo">${logoMark(110, 'q')}</div>
  <div class="txt"><div class="bar"></div><div class="kick">${kicker}</div><div class="h">${lines.map((l) => `<div>${md(l)}</div>`).join('')}</div></div>
  <div class="foot"><div class="pill">${CTA}</div><div class="fine">${FINE}</div></div></body></html>`;

// four hairstyles from the creator in a 2x2 grid, as a 4:5 feed image (crop: a square region of the 1080x1920 frame)
const hair = (cells, crop) => { const C = 440, k = C / crop.w; return head(`
body{width:1080px;height:1350px}
.grid{position:absolute;left:93px;top:222px;width:894px;display:grid;grid-template-columns:repeat(2,${C}px);gap:14px}
.cell{position:relative;width:${C}px;height:${C}px;border-radius:24px;overflow:hidden;background:#0b1630;box-shadow:0 20px 50px rgba(0,0,0,.5),0 0 0 2px rgba(255,255,255,.1)}
.cell .img{position:absolute;inset:0;background-size:${1080 * k}px auto;background-repeat:no-repeat;background-position:${-crop.x * k}px ${-crop.y * k}px}
.cell .lab{position:absolute;left:0;right:0;bottom:0;padding:46px 10px 16px;text-align:center;font-family:var(--display);font-weight:800;font-size:34px;letter-spacing:.06em;text-transform:uppercase;background:linear-gradient(180deg,transparent,rgba(4,9,22,.92))}
.top{position:absolute;left:64px;top:74px}
.top .h{font-size:100px}
.logo{position:absolute;right:56px;top:52px}
.foot{position:absolute;left:64px;right:64px;bottom:52px;display:flex;align-items:center;justify-content:space-between;gap:24px}
.foot .pill{font-size:34px;padding:10px 28px 8px}
.foot .fine{font-size:19px;max-width:520px;text-align:right}
.sub{position:absolute;left:0;right:0;top:1150px;text-align:center;font-size:32px;font-weight:600;color:#c9d4ea}`) +
  `<div class="brandbg"></div><div class="logo">${logoMark(110, 'hh')}</div>
  <div class="top"><div class="h"><div>BUILD <em>YOUR</em> PLAYER.</div></div></div>
  <div class="grid">${cells.map(([src, label]) => `<div class="cell"><div class="img" style="background-image:url('${src}')"></div><div class="lab">${label}</div></div>`).join('')}</div>
  <div class="sub">13 haircuts, face shapes, skin, build, kits and boots.</div>
  <div class="foot"><div class="pill">${CTA}</div><div class="fine">${FINE}</div></div></body></html>`; };

// one real UI element (the player card), cropped from a frame and shown large (crop: its box in the 1920x1080 frame)
const cardHero = (src, crop, kicker, lines) => { const Wc = 952, k = Wc / crop.w; return head(`
body{width:1080px;height:1080px}
.top{position:absolute;left:64px;top:64px}
.top .kick{font-size:26px;margin:18px 0 10px 4px}
.top .h{font-size:96px}
.logo{position:absolute;right:56px;top:52px}
.card{position:absolute;left:${(1080 - Wc) / 2}px;top:372px;width:${Wc}px;height:${crop.h * k}px;border-radius:34px;overflow:hidden;
  background-image:url('${src}');background-size:${1920 * k}px auto;background-position:${-crop.x * k}px ${-crop.y * k}px;
  box-shadow:0 0 0 2px rgba(245,197,24,.35),0 30px 90px rgba(0,0,0,.6),0 0 120px rgba(245,197,24,.28)}
.foot{position:absolute;left:64px;right:64px;bottom:52px;display:flex;align-items:center;justify-content:space-between;gap:24px}
.foot .pill{font-size:34px;padding:10px 28px 8px}
.foot .fine{font-size:19px;max-width:520px;text-align:right}`) +
  `<div class="brandbg"></div><div class="logo">${logoMark(110, 'ch')}</div>
  <div class="top"><div class="bar"></div><div class="kick">${kicker}</div><div class="h">${lines.map((l) => `<div>${md(l)}</div>`).join('')}</div></div>
  <div class="card"></div>
  <div class="foot"><div class="pill">${CTA}</div><div class="fine">${FINE}</div></div></body></html>`; };

// a wide image: four real screens in a row, each labelled (the four shooting cameras), headline above
const row4 = (cells, kicker, lines, sub) => head(`
body{width:1920px;height:1080px}
.top{position:absolute;left:110px;top:70px}
.top .kick{font-size:28px;margin:16px 0 10px 4px}
.top .h{font-size:104px}
.logo{position:absolute;right:80px;top:62px}
.cells{position:absolute;left:110px;right:110px;top:330px;display:flex;justify-content:space-between}
.cell{position:relative;width:390px;height:520px;border-radius:26px;overflow:hidden;background:#0b1630;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 2px rgba(255,255,255,.12)}
.cell .img{position:absolute;inset:0;background-size:cover;background-position:50% 40%}
.cell .lab{position:absolute;left:0;right:0;bottom:0;padding:60px 10px 18px;text-align:center;font-family:var(--display);font-weight:800;font-size:38px;letter-spacing:.08em;text-transform:uppercase;background:linear-gradient(180deg,rgba(4,9,22,0),rgba(4,9,22,.92))}
.sub{position:absolute;left:110px;top:880px;font-size:30px;font-weight:600;color:#c9d4ea}
.foot{position:absolute;left:110px;right:110px;bottom:52px;display:flex;align-items:center;justify-content:space-between;gap:24px}
.foot .pill{font-size:34px;padding:10px 28px 8px}
.foot .fine{font-size:19px;max-width:620px;text-align:right}`) +
  `<div class="brandbg"></div><div class="logo">${logoMark(110, 'r4')}</div>
  <div class="top"><div class="bar"></div><div class="kick">${kicker}</div><div class="h">${lines.map((l) => `<div>${md(l)}</div>`).join('')}</div></div>
  <div class="cells">${cells.map(([src, label]) => `<div class="cell"><div class="img" style="background-image:url('${src}')"></div><div class="lab">${label}</div></div>`).join('')}</div>
  <div class="sub">${sub}</div>
  <div class="foot"><div class="pill">${CTA}</div><div class="fine">${FINE}</div></div></body></html>`;

// a wide banner: the logo on the left, three real screens on the right
const wide = (srcs) => head(`
body{width:1920px;height:1080px}
.left{position:absolute;left:110px;top:0;bottom:0;width:720px;display:flex;flex-direction:column;justify-content:center;gap:34px}
.left .brand .wm .a{font-size:34px;margin-bottom:8px}
.left .brand .wm .b{font-size:130px}
.left .h{font-size:76px}
.left .pill{font-size:46px;padding:14px 40px 12px;align-self:flex-start}
.left .fine{font-size:21px}
.phone{width:356px;height:633px;border-radius:30px}`) +
  `<div class="brandbg"></div>
  <div class="left">${brand(170, 'w')}<div class="h"><div>SCORE. SAVE.</div><div><em>WIN THE SHOOTOUT.</em></div></div><div class="pill">${CTA}</div><div class="fine">${FINE}</div></div>
  ${srcs.map((s, i) => `<div class="phone" style="left:${880 + i * 330}px;top:${[250, 170, 250][i]}px;transform:rotate(${[-4, 0, 4][i]}deg);z-index:${[1, 2, 1][i]}"><img src="${s}"></div>`).join('')}
  </body></html>`;

const JOBS = () => [
  ['story-score', 1080, 1920, story(mark('portrait', 'pen', 'runup'), 'PENALTIES', ['PICK YOUR', '*SPOT.*'])],
  ['story-save', 1080, 1920, story(mark('portrait', 'save_replay', 'save_replay', SAVE_D), 'GOALKEEPING', ['THEN *SAVE*', 'THEIRS.'])],
  ['story-crate', 1080, 1920, story(mark('portrait', 'crate', 'crate_open'), 'DAILY CRATE', ['A FREE CRATE', '*EVERY DAY.*'])],
  ['story-build', 1080, 1920, story(mark('portrait', 'creator', 'hair_Dreadlocks', -2), 'PLAYER CREATOR', ['BUILD *YOUR*', 'PLAYER.'])],
  ['square-save', 1080, 1080, square(mark('portrait', 'save_replay', 'save_replay', SAVE_D), 0, 0, 1, 'GOALKEEPING', ['THEN *SAVE*', 'THEIRS.'], 'bl', { portTop: +process.env.SQ_SAVE_TOP || 640 })],
  ['square-free-kick', 1080, 1080, square(mark('landscape', 'fk', 'fk_wall'), +process.env.SQ_FK_X || 0.43, 0.5, 1, 'FREE KICKS', ['CURL IT OVER', '*THE WALL.*'], 'bl', { logoLeft: true })],
  ['square-glow-up', 1080, 1080, cardHero(mark('landscape', 'glow', 'card_gold'), JSON.parse(process.env.CARD_CROP || '{"x":62,"y":268,"w":1110,"h":584}'), 'SKILLS & CARDS', ['TRAIN. LEVEL UP.', '*GLOW UP.*'])],
  ['feed-hairstyles', 1080, 1350, hair(['Cornrows', 'Dreadlocks', 'Boxbraids', 'Fade'].map((k, i) => [mark('portrait', 'creator', 'hair_' + k, -2), ['Cornrows', 'Dreadlocks', 'Box braids', 'Fade'][i]]),
    JSON.parse(process.env.HAIR_CROP || '{"x":290,"y":200,"w":500,"h":500}'))],
  ['wide-cameras', 1920, 1080, row4(['broadcast', 'player', 'low', 'high'].map((v) => [mark('portrait', 'cams', 'cam_' + v), v]), 'CAMERA ANGLES', ['PICK YOUR *ANGLE.*'], 'Four cameras to shoot from, three more in goal. Switch any time while you aim.')],
  ['wide-launch', 1920, 1080, wide([mark('portrait', 'hub', 'hub'), mark('portrait', 'pen', 'runup'), mark('portrait', 'save_replay', 'save_replay', SAVE_D)])],
];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [name, w, h, html] of JOBS()) {
    if (only && !only.includes(name)) continue;
    const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const tmp = path.join(OUT, '_' + name + '.html'); fs.writeFileSync(tmp, html);
    await pg.goto('file://' + tmp);
    await pg.evaluate(async () => { await document.fonts.load('900 italic 100px "Barlow Condensed"'); await document.fonts.load('800 30px "Barlow Condensed"'); await document.fonts.load('700 30px "Barlow Condensed"'); await document.fonts.load('600 20px Inter'); await document.fonts.load('800 20px Inter'); await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); await new Promise((r) => setTimeout(r, 300)); });
    await pg.screenshot({ path: path.join(OUT, name + '.png') });
    fs.unlinkSync(tmp); await pg.close();
    console.log('wrote', name);
  }
  await browser.close();
})().catch((e) => { console.error('FAILED', e.stack || e.message); process.exit(1); });
