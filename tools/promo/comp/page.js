// The trailer compositor, run inside the browser: renderFrame(f) draws output frame f of the edit (EDL) with real captured frames.
/* global EDL */
const W = EDL.W, H = EDL.H, PORT = H > W;
const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeIO = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = (x) => { x = clamp(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const lerp = (a, b, t) => a + (b - a) * t;
const pad = (n) => String(n).padStart(5, '0');
// framed (menu) shots: where the phone-sized recording sits
const FRAMED = PORT ? { w: 1080 * 0.74, h: 1920 * 0.74, x: (1080 - 1080 * 0.74) / 2, y: 438, r: 46 }
                    : { w: 1920 * 0.64, h: 1080 * 0.64, x: 1920 - 1920 * 0.64 - 70, y: (1080 - 1080 * 0.64) / 2 + 20, r: 30 };

function shotAt(f) { return EDL.shots.find((s) => f >= s.from && f < s.to); }
function markup(line) { return line.replace(/\*(.+?)\*/g, '<em>$1</em>'); }

let lastSrc = '';
async function setImg(src) {
  const img = $('#shot img');
  if (src === lastSrc) return;
  lastSrc = src; img.src = src;
  await img.decode().catch(() => {});
}

function placeShot(s, f) {
  const box = $('#shot');
  const k = f - s.from, n = s.to - s.from;
  let x = 0, y = 0, w = W, h = H, r = 0, sc = 1;
  if (s.layout === 'framed') {
    const enter = s.enter === 'shrink' ? easeIO(k / 10) : 1;
    x = lerp(0, FRAMED.x, enter); y = lerp(0, FRAMED.y, enter); w = lerp(W, FRAMED.w, enter); h = lerp(H, FRAMED.h, enter); r = lerp(0, FRAMED.r, enter);
    y += Math.sin((f / 30) * 1.6) * 5 * enter; // a gentle float
  } else {
    const z = s.zoom || [1, 1.04];
    sc = lerp(z[0], z[1], k / Math.max(1, n - 1));
    for (const p of EDL.punches || []) if (f >= p.at && f < p.at + p.len) sc *= 1 + p.amt * Math.pow(1 - (f - p.at) / p.len, 2);
  }
  Object.assign(box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: r + 'px' });
  box.classList.toggle('framed', s.layout === 'framed');
  $('#shot img').style.transform = `scale(${sc})`;
  $('#shot img').style.transformOrigin = s.origin || '50% 45%';
  $('#vig').style.opacity = s.layout === 'framed' ? 0 : 1;
  // an outline that points at a real element of the recorded screen (fractions of the recording)
  const hl = $('#hl'), o = s.hl, t = o ? (f - o.from) / 8 : 0;
  if (!o || t <= 0 || f >= o.to) { hl.style.display = 'none'; return; }
  const glow = 0.55 + 0.45 * Math.sin(((f - o.from) / 30) * Math.PI * 2);
  Object.assign(hl.style, {
    display: 'block', left: o.x * 100 + '%', top: o.y * 100 + '%', width: o.w * 100 + '%', height: o.h * 100 + '%',
    borderRadius: o.r * w + 'px', opacity: clamp(t * 1.5) * clamp((o.to - f) / 4),
    transform: `scale(${lerp(1.35, 1, back(t))})`,
    boxShadow: `0 0 0 ${3 + 3 * glow}px rgba(245,197,24,${0.18 + 0.12 * glow}), 0 0 ${26 + 22 * glow}px rgba(245,197,24,${0.45 + 0.3 * glow}), inset 0 0 22px rgba(245,197,24,.3)`,
  });
}

function drawCaption(f) {
  const el = $('#cap');
  const c = (EDL.captions || []).find((c) => f >= c.from && f < c.to);
  if (!c) { el.style.display = 'none'; el.dataset.id = ''; return; }
  el.style.display = 'block';
  const id = c.from + ':' + c.lines.join('|');
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.className = 'cap ' + c.pos;
    el.style.top = c.top !== undefined ? c.top + 'px' : '';
    el.innerHTML = `<div class="band"></div><div class="bar"></div>${c.kicker ? `<div class="kick">${c.kicker}</div>` : ''}` +
      c.lines.map((l) => `<div class="ln"><span>${markup(l)}</span></div>`).join('');
    // fit every line inside the caption's width
    const maxW = c.pos === 'left' ? 540 : PORT ? W - 2 * 64 : W * 0.5;
    for (const ln of el.querySelectorAll('.ln span')) {
      let size = c.size || (PORT ? 118 : 104);
      ln.style.fontSize = size + 'px';
      while (ln.getBoundingClientRect().width > maxW && size > 40) { size -= 2; ln.style.fontSize = size + 'px'; }
    }
  }
  const k = f - c.from, left = c.to - f;
  const out = clamp(1 - left / 7), dir = c.pos === 'bandR' ? -1 : 1;
  const lines = el.querySelectorAll('.ln span');
  lines.forEach((ln, i) => {
    const p = ease((k - 2 - i * 3) / 9);
    ln.style.opacity = String(p * (1 - out));
    ln.style.transform = `translateX(${dir * ((1 - p) * -90 + out * 40)}px) skewX(-6deg)`;
    ln.style.clipPath = dir > 0 ? `inset(-20% ${100 - p * 100}% -20% -10%)` : `inset(-20% -10% -20% ${100 - p * 100}%)`;
  });
  const kick = el.querySelector('.kick');
  if (kick) { const p = ease(k / 8); kick.style.opacity = String(p * (1 - out)); kick.style.transform = `translateY(${(1 - p) * 14}px)`; }
  el.querySelector('.bar').style.width = (ease(k / 10) * (PORT ? 150 : 130) * (1 - out)) + 'px';
  el.querySelector('.band').style.opacity = String(ease(k / 8) * (1 - out));
}

function drawEnd(f) {
  const e = EDL.end, el = $('#end');
  if (!e || f < e.from) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  const k = f - e.from;
  el.style.opacity = String(ease(k / 6));
  const m = $('#end .mark');
  const p = k < 4 ? 0 : back((k - 4) / 14);
  m.style.transform = `scale(${lerp(1.6, 1, p)}) rotate(${(1 - p) * -8}deg)`; m.style.opacity = String(clamp((k - 4) / 5));
  const a = ease((k - 12) / 10), b = ease((k - 15) / 12);
  $('#end .a').style.cssText = `opacity:${a};transform:translateY(${(1 - a) * 20}px);letter-spacing:${lerp(0.7, 0.38, a)}em`;
  $('#end .b').style.cssText = `opacity:${b};transform:translateX(${(1 - b) * -60}px) skewX(${(1 - b) * -10}deg)`;
  const s = ease((k - 30) / 10);
  $('#end .soon').style.cssText = `opacity:${s};transform:translateY(${(1 - s) * 24}px) scale(${lerp(0.94, 1, s)})`;
  const fine = ease((k - 40) / 12);
  $('#end .fine').style.opacity = String(fine * 0.9);
  // a light sweep across the wordmark
  const sw = clamp((k - 26) / 18);
  $('#end .sweep').style.transform = `translateX(${lerp(-120, 220, sw)}%) skewX(-20deg)`;
  $('#end .sweep').style.opacity = sw > 0 && sw < 1 ? '1' : '0';
  // fade to black at the very end
  $('#fade').style.opacity = String(clamp((f - (e.to - 12)) / 12));
}

window.renderFrame = async (f) => {
  const s = shotAt(f);
  if (s) {
    const n = s.n || 1e9;
    const src = Math.max(0, Math.min(n - 1, s.srcIn + Math.floor((f - s.from) * (s.rate || 1))));
    await setImg(`file://${s.dir}/${pad(src)}.png`);
    $('#shot').style.display = 'block';
    placeShot(s, f);
  } else $('#shot').style.display = 'none';
  // flashes
  let fl = 0;
  for (const x of EDL.flashes || []) if (f >= x.at && f < x.at + x.len) fl = Math.max(fl, (x.max ?? 0.9) * Math.pow(1 - (f - x.at) / x.len, 1.6));
  $('#flash').style.opacity = String(fl);
  drawCaption(f);
  drawEnd(f);
  await new Promise((r) => requestAnimationFrame(() => r()));
  return s ? s.clip : 'end';
};
