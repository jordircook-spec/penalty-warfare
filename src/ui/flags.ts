import { star } from '../stadium/textures';

/**
 * Simplified national flags drawn on a canvas (w × h, origin top-left).
 * Flags themselves are public symbols; no federation crests or logos are drawn anywhere.
 */
type G = CanvasRenderingContext2D;

const hz = (g: G, w: number, h: number, cols: string[], ratios?: number[]) => {
  const r = ratios ?? cols.map(() => 1), tot = r.reduce((a, b) => a + b, 0);
  let y = 0;
  cols.forEach((c, i) => { const hh = (h * r[i]) / tot; g.fillStyle = c; g.fillRect(0, y, w, hh + 0.5); y += hh; });
};
const vt = (g: G, w: number, h: number, cols: string[], ratios?: number[]) => {
  const r = ratios ?? cols.map(() => 1), tot = r.reduce((a, b) => a + b, 0);
  let x = 0;
  cols.forEach((c, i) => { const ww = (w * r[i]) / tot; g.fillStyle = c; g.fillRect(x, 0, ww + 0.5, h); x += ww; });
};
const nordic = (g: G, w: number, h: number, bg: string, cross: string, inner?: string) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const t = h * (inner ? 0.26 : 0.2), cx = w * 0.36;
  g.fillStyle = cross; g.fillRect(cx - t / 2, 0, t, h); g.fillRect(0, h / 2 - t / 2, w, t);
  if (inner) { const t2 = t * 0.5; g.fillStyle = inner; g.fillRect(cx - t2 / 2, 0, t2, h); g.fillRect(0, h / 2 - t2 / 2, w, t2); }
};
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const starC = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; star(g, x, y, r); };
const saltire = (g: G, w: number, h: number, c: string, t: number) => {
  g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
};
function unionJack(g: G, w: number, h: number) {
  g.fillStyle = '#012169'; g.fillRect(0, 0, w, h);
  saltire(g, w, h, '#ffffff', h * 0.2);
  saltire(g, w, h, '#c8102e', h * 0.07);
  g.fillStyle = '#ffffff'; g.fillRect(w / 2 - h * 0.17, 0, h * 0.34, h); g.fillRect(0, h * 0.33, w, h * 0.34);
  g.fillStyle = '#c8102e'; g.fillRect(w / 2 - h * 0.1, 0, h * 0.2, h); g.fillRect(0, h * 0.4, w, h * 0.2);
}

export const FLAGS: Record<string, (g: G, w: number, h: number) => void> = {
  eng: (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ce1124'; g.fillRect(w / 2 - h * 0.1, 0, h * 0.2, h); g.fillRect(0, h * 0.4, w, h * 0.2); },
  fra: (g, w, h) => vt(g, w, h, ['#0055a4', '#ffffff', '#ef4135']),
  ger: (g, w, h) => hz(g, w, h, ['#000000', '#dd0000', '#ffce00']),
  esp: (g, w, h) => { hz(g, w, h, ['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]); g.fillStyle = '#aa151b'; g.fillRect(w * 0.26, h * 0.36, w * 0.09, h * 0.28); },
  ita: (g, w, h) => vt(g, w, h, ['#009246', '#ffffff', '#ce2b37']),
  por: (g, w, h) => { vt(g, w, h, ['#006600', '#ff0000'], [2, 3]); disc(g, w * 0.4, h / 2, h * 0.22, '#ffcc00'); g.fillStyle = '#ffffff'; g.fillRect(w * 0.4 - h * 0.09, h / 2 - h * 0.11, h * 0.18, h * 0.22); g.fillStyle = '#ff0000'; g.fillRect(w * 0.4 - h * 0.06, h / 2 - h * 0.08, h * 0.12, h * 0.16); },
  ned: (g, w, h) => hz(g, w, h, ['#ae1c28', '#ffffff', '#21468b']),
  bel: (g, w, h) => vt(g, w, h, ['#000000', '#fdda24', '#ef3340']),
  cro: (g, w, h) => {
    hz(g, w, h, ['#ff0000', '#ffffff', '#171796']);
    const s = h * 0.075, x0 = w / 2 - s * 2.5, y0 = h * 0.28;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#ff0000'; g.fillRect(x0 + i * s, y0 + j * s, s + 0.3, s + 0.3); }
  },
  den: (g, w, h) => nordic(g, w, h, '#c60c30', '#ffffff'),
  swe: (g, w, h) => nordic(g, w, h, '#006aa7', '#fecc00'),
  nor: (g, w, h) => nordic(g, w, h, '#ba0c2f', '#ffffff', '#00205b'),
  sui: (g, w, h) => { g.fillStyle = '#da291c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; const a = h * 0.18, b = h * 0.6; g.fillRect(w / 2 - a / 2, h / 2 - b / 2, a, b); g.fillRect(w / 2 - b / 2, h / 2 - a / 2, b, a); },
  pol: (g, w, h) => hz(g, w, h, ['#ffffff', '#dc143c']),
  sco: (g, w, h) => { g.fillStyle = '#005eb8'; g.fillRect(0, 0, w, h); saltire(g, w, h, '#ffffff', h * 0.2); },
  irl: (g, w, h) => vt(g, w, h, ['#169b62', '#ffffff', '#ff883e']),
  aut: (g, w, h) => hz(g, w, h, ['#ed2939', '#ffffff', '#ed2939']),
  ukr: (g, w, h) => hz(g, w, h, ['#0057b7', '#ffd700']),
  tur: (g, w, h) => { g.fillStyle = '#e30a17'; g.fillRect(0, 0, w, h); disc(g, w * 0.36, h / 2, h * 0.25, '#fff'); disc(g, w * 0.4, h / 2, h * 0.2, '#e30a17'); starC(g, w * 0.55, h / 2, h * 0.12, '#fff'); },
  bra: (g, w, h) => {
    g.fillStyle = '#009c3b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(w * 0.08, h / 2); g.lineTo(w / 2, h * 0.1); g.lineTo(w * 0.92, h / 2); g.lineTo(w / 2, h * 0.9); g.closePath(); g.fill();
    disc(g, w / 2, h / 2, h * 0.24, '#002776');
    g.strokeStyle = '#fff'; g.lineWidth = h * 0.04; g.beginPath(); g.arc(w / 2 + h * 0.05, h * 0.95, h * 0.5, Math.PI * 1.22, Math.PI * 1.62); g.stroke();
  },
  arg: (g, w, h) => { hz(g, w, h, ['#74acdf', '#ffffff', '#74acdf']); disc(g, w / 2, h / 2, h * 0.11, '#f6b40e'); },
  uru: (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0038a8'; for (let i = 1; i < 9; i += 2) g.fillRect(0, (i * h) / 9, w, h / 9 + 0.3);
    g.fillStyle = '#fff'; g.fillRect(0, 0, (h * 5) / 9, (h * 5) / 9);
    disc(g, (h * 2.5) / 9, (h * 2.5) / 9, h * 0.13, '#fcd116');
  },
  col: (g, w, h) => hz(g, w, h, ['#fcd116', '#003893', '#ce1126'], [2, 1, 1]),
  mex: (g, w, h) => { vt(g, w, h, ['#006847', '#ffffff', '#ce1126']); disc(g, w / 2, h / 2, h * 0.12, '#8c5a2b'); },
  usa: (g, w, h) => {
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, (i * h) / 13, w, h / 13 + 0.3); }
    const cw = w * 0.42, ch = (h * 7) / 13;
    g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(cw * (i + 0.5) / 6, ch * (j + 0.5) / 5, h * 0.022, 0, Math.PI * 2); g.fill(); }
  },
  can: (g, w, h) => {
    vt(g, w, h, ['#d52b1e', '#ffffff', '#d52b1e'], [1, 2, 1]);
    const cx = w / 2, cy = h / 2, s = h * 0.32;
    const pts = [[0, -1], [0.18, -0.62], [0.42, -0.72], [0.34, -0.25], [0.8, -0.42], [0.66, -0.08], [0.9, 0.06], [0.42, 0.36], [0.5, 0.56], [0.05, 0.5], [0.05, 0.95]];
    g.fillStyle = '#d52b1e'; g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(cx + x * s, cy + y * s));
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(cx - pts[i][0] * s, cy + pts[i][1] * s);
    g.closePath(); g.fill();
  },
  chi: (g, w, h) => { hz(g, w, h, ['#ffffff', '#d52b1e']); g.fillStyle = '#0039a6'; g.fillRect(0, 0, h / 2, h / 2); starC(g, h / 4, h / 4, h * 0.13, '#fff'); },
  mar: (g, w, h) => {
    g.fillStyle = '#c1272d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#006233'; g.lineWidth = h * 0.04; g.beginPath();
    for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; g.lineTo(w / 2 + Math.cos(a) * h * 0.25, h / 2 + Math.sin(a) * h * 0.25); }
    g.stroke();
  },
  sen: (g, w, h) => { vt(g, w, h, ['#00853f', '#fdef42', '#e31b23']); starC(g, w / 2, h / 2, h * 0.15, '#00853f'); },
  nga: (g, w, h) => vt(g, w, h, ['#008751', '#ffffff', '#008751']),
  gha: (g, w, h) => { hz(g, w, h, ['#ce1126', '#fcd116', '#006b3f']); starC(g, w / 2, h / 2, h * 0.15, '#000000'); },
  egy: (g, w, h) => { hz(g, w, h, ['#ce1126', '#ffffff', '#000000']); disc(g, w / 2, h / 2, h * 0.09, '#c09300'); },
  cmr: (g, w, h) => { vt(g, w, h, ['#007a5e', '#ce1126', '#fcd116']); starC(g, w / 2, h / 2, h * 0.15, '#fcd116'); },
  civ: (g, w, h) => vt(g, w, h, ['#f77f00', '#ffffff', '#009e60']),
  jpn: (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); disc(g, w / 2, h / 2, h * 0.3, '#bc002d'); },
  kor: (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, r = h * 0.25, rot = -0.6;
    g.save(); g.translate(cx, cy); g.rotate(rot);
    g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(0, 0, r, Math.PI, 0); g.fill();
    g.fillStyle = '#0047a0'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI); g.fill();
    disc(g, -r / 2, 0, r / 2, '#cd2e3a'); disc(g, r / 2, 0, r / 2, '#0047a0');
    g.restore();
    g.fillStyle = '#000';
    const bars = (x: number, y: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); for (let i = -1; i <= 1; i++) g.fillRect(-h * 0.08, i * h * 0.05 - h * 0.015, h * 0.16, h * 0.03); g.restore(); };
    bars(w * 0.2, h * 0.22, -0.98); bars(w * 0.8, h * 0.78, -0.98); bars(w * 0.8, h * 0.22, 0.98); bars(w * 0.2, h * 0.78, 0.98);
  },
  aus: (g, w, h) => {
    g.fillStyle = '#012169'; g.fillRect(0, 0, w, h);
    g.save(); g.beginPath(); g.rect(0, 0, w / 2, h / 2); g.clip(); unionJack(g, w / 2, h / 2); g.restore();
    starC(g, w * 0.25, h * 0.75, h * 0.13, '#fff');
    for (const [x, y, r] of [[0.75, 0.2, 0.07], [0.62, 0.48, 0.07], [0.88, 0.42, 0.07], [0.75, 0.82, 0.08], [0.82, 0.58, 0.04]]) starC(g, w * x, h * y, h * r, '#fff');
  },
};

export function drawFlag(g: G, code: string, x: number, y: number, w: number, h: number) {
  const f = FLAGS[code];
  g.save(); g.translate(x, y);
  if (f) f(g, w, h); else { g.fillStyle = '#556'; g.fillRect(0, 0, w, h); }
  g.restore();
}

const cache = new Map<string, string>();
/** Rectangular flag image (for pickers and the scoreboard). */
export function flagDataURL(code: string, height = 40) {
  const key = code + height;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.height = height; c.width = Math.round(height * 1.5);
  drawFlag(c.getContext('2d')!, code, 0, 0, c.width, c.height);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
