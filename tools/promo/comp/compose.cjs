// node compose.cjs <edl.json> <outdir> [from] [to]   → JPEG frames 00000.jpg … of the trailer edit
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const { CSS, logoMark, CTA } = require('./brand.cjs');
const [edlPath, OUT, fromA, toA] = process.argv.slice(2);
const EDL = JSON.parse(fs.readFileSync(edlPath, 'utf8'));
const W = EDL.W, H = EDL.H, PORT = H > W;
const total = EDL.total;
const from = fromA ? +fromA : 0, to = toA ? +toA : total;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
#stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:#000}
#shot{position:absolute;overflow:hidden;background:#000}
#shot img{position:absolute;inset:0;width:100%;height:100%;display:block}
#hl{position:absolute;display:none;border:5px solid #f5c518;box-sizing:border-box;pointer-events:none;transform-origin:center}
#shot.framed{box-shadow:0 50px 140px rgba(0,0,0,.7),0 0 0 3px rgba(255,255,255,.14),0 0 0 9px rgba(245,197,24,.0)}
#vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(${PORT ? '120% 75%' : '90% 110%'} at 50% 48%,transparent 55%,rgba(0,0,0,.42) 100%)}
#flash{position:absolute;inset:0;background:#fff;opacity:0;mix-blend-mode:screen}
#fade{position:absolute;inset:0;background:#000;opacity:0}
.cap{position:absolute;display:none;font-family:var(--display);color:#fff;text-transform:uppercase}
.cap .ln{overflow:visible;line-height:.9}
.cap .ln span{display:inline-block;font-weight:900;font-style:italic;letter-spacing:-.005em;text-shadow:0 6px 26px rgba(0,0,0,.65),0 2px 0 rgba(0,0,0,.35);white-space:nowrap;padding-right:.12em}
.cap em{font-style:italic;color:var(--gold)}
.cap .kick{font-family:var(--body);font-weight:800;font-size:${PORT ? 30 : 26}px;letter-spacing:.32em;color:var(--gold);margin:0 0 10px 4px;text-shadow:0 2px 12px rgba(0,0,0,.6)}
.cap .bar{height:${PORT ? 12 : 10}px;background:linear-gradient(90deg,var(--gold),#ff8a00);margin:0 0 18px 6px;border-radius:2px;transform:skewX(-20deg);width:0}
.cap .band{position:absolute;z-index:-1}
.cap.band,.cap.bandR{top:${PORT ? 488 : 178}px}
.cap.band{left:64px}
.cap.bandR{right:64px;text-align:right}
.cap.bandR .bar{margin-left:auto;margin-right:6px}
.cap.bandR .kick{margin-right:4px}
.cap.band .band{left:-64px;top:-36px;bottom:-30px;width:${PORT ? W : W * 0.62}px;background:linear-gradient(90deg,rgba(4,9,22,.82) 0%,rgba(4,9,22,.55) 55%,rgba(4,9,22,0) 92%)}
.cap.bandR .band{right:-64px;top:-36px;bottom:-30px;width:${PORT ? W : W * 0.62}px;background:linear-gradient(270deg,rgba(4,9,22,.82) 0%,rgba(4,9,22,.55) 55%,rgba(4,9,22,0) 92%)}
.cap.top{left:64px;top:${PORT ? 118 : 120}px}
.cap.top .band,.cap.left .band{display:none}
.cap.left{left:80px;top:${PORT ? 150 : 330}px}
#end{position:absolute;inset:0;display:none}
#end .inner{position:absolute;left:0;right:0;top:${PORT ? 560 : 250}px;display:flex;flex-direction:column;align-items:center;text-align:center}
#end .mark{filter:drop-shadow(0 20px 50px rgba(0,0,0,.6))}
#end .wm{margin-top:${PORT ? 40 : 22}px;position:relative;overflow:hidden;padding:0 30px}
#end .wm .a{font-size:${PORT ? 52 : 40}px;margin-bottom:10px}
#end .wm .b{font-size:${PORT ? 178 : 150}px}
#end .sweep{position:absolute;top:0;bottom:0;left:0;width:30%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);mix-blend-mode:overlay}
#end .soon{margin-top:${PORT ? 70 : 44}px;font-family:var(--display);font-weight:800;font-size:${PORT ? 58 : 46}px;letter-spacing:.12em;color:#0b1630;background:linear-gradient(180deg,#ffe066,#f5a518);padding:${PORT ? '16px 46px 14px' : '12px 38px 10px'};border-radius:999px;box-shadow:0 14px 40px rgba(245,165,24,.35)}
#end .fine{position:absolute;left:0;right:0;bottom:${PORT ? 120 : 56}px;text-align:center;font-family:var(--body);font-weight:600;font-size:${PORT ? 26 : 22}px;line-height:1.55;color:rgba(255,255,255,.72);letter-spacing:.02em}
</style></head><body><div id="stage">
<div class="brandbg"></div>
<div id="shot"><img><div id="hl"></div></div>
<div id="vig"></div>
<div id="cap" class="cap"></div>
<div id="end"><div class="brandbg"></div><div class="inner">
  <div class="mark">${logoMark(PORT ? 300 : 230, 'end')}</div>
  <div class="wm"><span class="a">PENALTY</span><span class="b"><span>WAR</span>FARE</span><div class="sweep"></div></div>
  <div class="soon">${CTA}</div></div>
  <div class="fine">${EDL.fine.map((l) => `<div>${l}</div>`).join('')}</div>
</div>
<div id="flash"></div><div id="fade"></div>
</div><script>const EDL = ${JSON.stringify(EDL)};</script><script src="file://${__dirname}/page.js"></script></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const pagePath = path.join(OUT, '_page.html'); fs.writeFileSync(pagePath, html);
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + pagePath);
  await page.evaluate(async () => { for (const f of ['900 italic 100px "Barlow Condensed"', '800 100px "Barlow Condensed"', '700 100px "Barlow Condensed"', '800 20px Inter', '600 20px Inter']) await document.fonts.load(f); await document.fonts.ready; });
  const t0 = Date.now();
  for (let f = from; f < to; f++) {
    await page.evaluate((f) => window.renderFrame(f), f);
    await page.screenshot({ path: path.join(OUT, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 95 });
    if (f % 60 === 0) console.log('frame', f, '/', to, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  if (errs.length) console.log('PAGE ERRORS', errs);
  await browser.close();
})().catch((e) => { console.error('FAILED', e.stack || e.message); process.exit(1); });
