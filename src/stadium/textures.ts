import * as THREE from 'three';
import { seeded } from '../utils/math';

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
export function tex(c: HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  t.needsUpdate = true;
  return t;
}

/** Mown grass: two stripes per tile with fine blade noise and wear. */
export function grassTexture(base: [number, number, number], stripeContrast: number, seed = 1) {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const r = seeded(seed);
  const img = g.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const stripe = y < S / 2 ? 1 : 1 - stripeContrast;
    // soft stripe edge
    const edge = Math.min(Math.abs(y - S / 2), y, S - y) / 6;
    const st = edge < 1 ? (1 - stripeContrast / 2) + (stripe - (1 - stripeContrast / 2)) * edge : stripe;
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const n = r();
      const blade = 0.82 + n * 0.32 + (r() < 0.03 ? 0.25 : 0) - (r() < 0.02 ? 0.25 : 0);
      const f = st * blade;
      d[i] = Math.min(255, base[0] * f * (0.95 + r() * 0.1));
      d[i + 1] = Math.min(255, base[1] * f);
      d[i + 2] = Math.min(255, base[2] * f * (0.9 + r() * 0.2));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // directional blade streaks
  g.globalAlpha = 0.05;
  for (let k = 0; k < 9000; k++) {
    g.strokeStyle = r() < 0.5 ? '#fff' : '#000';
    const x = r() * S, y = r() * S;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 4 + r() * 8); g.stroke();
  }
  g.globalAlpha = 1;
  return c;
}

/** Roughness/bump-ish detail map for grass (greyscale). */
export function noiseTexture(size = 256, seed = 3, lo = 0.6, hi = 1) {
  const [c, g] = canvas(size, size);
  const r = seeded(seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.floor(255 * (lo + (hi - lo) * r()));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Hexagonal-ish goal net mesh pattern on transparent background (for alphaTest). */
export function netTexture() {
  const S = 128;
  const [c, g] = canvas(S, S);
  g.clearRect(0, 0, S, S);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.lineCap = 'square';
  // square mesh like a match net (knots at the corners)
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(S, 0); g.moveTo(0, S); g.lineTo(S, S);
  g.moveTo(0, 0); g.lineTo(0, S); g.moveTo(S, 0); g.lineTo(S, S);
  g.stroke();
  g.fillStyle = '#ffffff';
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
  return c;
}

export const BRANDS = [
  { name: 'VOLTRA', bg: '#0b0f2e', fg: '#00e5ff', tag: 'ENERGY' },
  { name: 'NEXA AIR', bg: '#e9ebee', fg: '#d6001c', tag: 'FLY FURTHER' },
  { name: 'KORRO', bg: '#111111', fg: '#ffcc00', tag: 'SPORT' },
  { name: 'HELIX BANK', bg: '#00356b', fg: '#ffffff', tag: '' },
  { name: 'ORBIT', bg: '#6a00f4', fg: '#ffffff', tag: 'MOBILE' },
  { name: 'SUNPEAK', bg: '#ff7a00', fg: '#ffffff', tag: 'COLA' },
  { name: 'AQUAVIVA', bg: '#00a6d6', fg: '#ffffff', tag: 'WATER' },
  { name: 'TRIDENT', bg: '#161616', fg: '#e8e8e8', tag: 'TYRES' },
  { name: 'FLUXCORE', bg: '#00c853', fg: '#062b12', tag: 'TECH' },
  { name: 'MERIDIAN', bg: '#c9a227', fg: '#1a1a1a', tag: 'WATCHES' },
  { name: 'PIXELWAVE', bg: '#ff2e88', fg: '#ffffff', tag: 'GAMES' },
  { name: 'PENALTY WARFARE', bg: '#0d1b3d', fg: '#f5c518', tag: '' },
];

/** LED advertising strip containing several brand panels. Repeats horizontally. */
export function adBoardTexture(seed = 1) {
  const W = 2048, H = 96;
  const [c, g] = canvas(W, H);
  const r = seeded(seed);
  const order = [...BRANDS].sort(() => r() - 0.5).slice(0, 6);
  const pw = W / order.length;
  order.forEach((b, i) => {
    const x = i * pw;
    const grd = g.createLinearGradient(x, 0, x, H);
    grd.addColorStop(0, b.bg); grd.addColorStop(1, shade(b.bg, -0.25));
    g.fillStyle = grd; g.fillRect(x, 0, pw, H);
    g.fillStyle = b.fg;
    g.font = `900 italic ${b.tag ? 46 : 54}px "Barlow Condensed", Arial Narrow, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const maxW = pw * (b.tag ? 0.62 : 0.86);
    const w0 = g.measureText(b.name).width;
    if (w0 > maxW) g.font = `900 italic ${Math.floor((b.tag ? 46 : 54) * maxW / w0)}px "Barlow Condensed", Arial Narrow, sans-serif`;
    g.fillText(b.name, x + pw / 2 - (b.tag ? 30 : 0), H / 2 + 2);
    if (b.tag) {
      g.font = `600 20px Inter, Arial, sans-serif`;
      const tw = g.measureText(b.name).width;
      g.fillText(b.tag, x + pw / 2 + 60 + tw * 0.05, H / 2 + 4);
    }
    // LED scanlines
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < H; y += 3) g.fillRect(x, y, pw, 1);
  });
  return c;
}

export function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  if (amt < 0) c.multiplyScalar(1 + amt); else c.lerp(new THREE.Color('#fff'), amt);
  return '#' + c.getHexString();
}

/** Seat rows: alternating seat colours with a pattern / team accent. */
export function seatTexture(c1: string, c2: string) {
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#1a1c22'; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 16) {
    g.fillStyle = Math.random() < 0.85 ? c1 : c2;
    g.fillRect(x + 2, 8, 12, 30);
    g.fillStyle = shade(g.fillStyle as string, -0.4);
    g.fillRect(x + 2, 38, 12, 10);
  }
  return c;
}

/** City building facade with lit windows. */
export function buildingTexture(seed: number) {
  const [c, g] = canvas(256, 512);
  const r = seeded(seed);
  g.fillStyle = `hsl(${220 + r() * 30},12%,${8 + r() * 6}%)`; g.fillRect(0, 0, 256, 512);
  for (let y = 10; y < 512; y += 22) for (let x = 8; x < 256; x += 20) {
    const lit = r() < 0.38;
    g.fillStyle = lit ? `hsl(${30 + r() * 25},${60 + r() * 30}%,${55 + r() * 25}%)` : `hsl(220,15%,${12 + r() * 6}%)`;
    g.fillRect(x, y, 12, 14);
  }
  return c;
}

/** Original graffiti-style wall art for the street pitch. */
export function graffitiTexture(seed: number) {
  const W = 1024, H = 256;
  const [c, g] = canvas(W, H);
  const r = seeded(seed);
  g.fillStyle = '#3a3a40'; g.fillRect(0, 0, W, H);
  // bricks
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
  for (let y = 0; y < H; y += 16) for (let x = (y / 16) % 2 ? 0 : 20; x < W; x += 40) g.strokeRect(x, y, 40, 16);
  const cols = ['#ff3cac', '#00e5ff', '#ffe600', '#7cff4f', '#ff6b00', '#b388ff'];
  for (let k = 0; k < 14; k++) {
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.globalAlpha = 0.75;
    g.beginPath();
    const x = r() * W, y = r() * H, s = 30 + r() * 90;
    g.ellipse(x, y, s, s * (0.4 + r() * 0.6), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const words = ['WARFARE', 'STREET', 'PK', 'NO FEAR', 'GOAL', 'CAGE', 'LEGEND'];
  for (let k = 0; k < 4; k++) {
    const w = words[Math.floor(r() * words.length)];
    g.font = `900 italic ${70 + r() * 60}px "Barlow Condensed", Impact, sans-serif`;
    const x = 40 + k * 250 + r() * 40, y = 120 + r() * 100;
    g.lineWidth = 10; g.strokeStyle = '#111'; g.strokeText(w, x, y);
    g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillText(w, x, y);
    g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeText(w, x, y);
  }
  return c;
}

/** Chain-link fence pattern (transparent). */
export function fenceTexture() {
  const S = 64;
  const [c, g] = canvas(S, S);
  g.strokeStyle = '#b8bcc4'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(S, S); g.moveTo(S, 0); g.lineTo(0, S); g.stroke();
  return c;
}

/** Fictional national flags. */
export function flagTexture(seed: number) {
  const [c, g] = canvas(192, 128);
  const r = seeded(seed);
  const pal = ['#d52b1e', '#ffffff', '#0033a0', '#ffd100', '#009b3a', '#000000', '#ff8200', '#6cace4', '#8a1538'];
  const p = () => pal[Math.floor(r() * pal.length)];
  const kind = Math.floor(r() * 4);
  const a = p(), b = p(), d = p();
  if (kind === 0) { [a, b, d].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 64, 0, 64, 128); }); }
  else if (kind === 1) { [a, b, d].forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * 43, 192, 43); }); }
  else if (kind === 2) { g.fillStyle = a; g.fillRect(0, 0, 192, 128); g.fillStyle = b; g.fillRect(56, 0, 24, 128); g.fillRect(0, 52, 192, 24); }
  else { g.fillStyle = a; g.fillRect(0, 0, 192, 128); g.fillStyle = b; g.beginPath(); g.moveTo(0, 0); g.lineTo(80, 64); g.lineTo(0, 128); g.fill(); g.fillStyle = d; star(g, 140, 64, 22); }
  return c;
}
export function star(g: CanvasRenderingContext2D, x: number, y: number, R: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? R * 0.42 : R, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

/** Sky gradient + stars for the sky dome. */
export function skyMaterial(top: string, horizon: string, glow: string, stars: number) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, glow: { value: new THREE.Color(glow) }, stars: { value: stars } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 glow; uniform float stars; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ float y = clamp(vP.y,0.0,1.0); vec3 c = mix(hor, top, pow(y,0.55));
        c += glow * pow(1.0-y, 6.0) * 0.6;
        vec3 q = floor(vP*400.0); float s = step(0.9985, h(q)) * stars * smoothstep(0.1,0.5,y);
        c += vec3(s);
        gl_FragColor = vec4(c,1.0); }`,
  });
}

/**
 * Hospitality glass between the tiers: tinted panes with mullions and a transom (colour map), and the lounges behind
 * them (emissive map: ceiling lights, a warm glow and people standing at the glass). One tile = four 1.5 m panes.
 */
export function glassTextures(seed: number) {
  const W = 512, H = 128, pane = W / 4;
  const [c, g] = canvas(W, H), [e, ge] = canvas(W, H);
  const r = seeded(seed);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#6a7889'); sky.addColorStop(0.42, '#2a3644'); sky.addColorStop(1, '#151c25');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (let k = 0; k < 4; k++) {
    const x = k * pane;
    if (r() < 0.12) continue; // an empty, dark lounge
    const warm = 0.55 + r() * 0.45;
    ge.fillStyle = `rgba(255,232,190,${0.95 * warm})`; ge.fillRect(x + 6, 12, pane - 12, 6);
    const glow = ge.createLinearGradient(0, 18, 0, H);
    glow.addColorStop(0, `rgba(255,200,130,${0.8 * warm})`); glow.addColorStop(0.6, `rgba(230,150,90,${0.55 * warm})`); glow.addColorStop(1, `rgba(150,96,58,${0.4 * warm})`);
    ge.fillStyle = glow; ge.fillRect(x + 4, 17, pane - 8, H - 22);
    const people = 2 + Math.floor(r() * 5);
    for (let p = 0; p < people; p++) {
      const px = x + 10 + r() * (pane - 28), ph = 30 + r() * 16, pw = 8 + r() * 5;
      ge.fillStyle = 'rgba(22,15,10,0.9)';
      ge.fillRect(px, H - 7 - ph, pw, ph);
      ge.beginPath(); ge.arc(px + pw / 2, H - 12 - ph, 4.5, 0, Math.PI * 2); ge.fill();
    }
  }
  for (const [ctx, col] of [[g, '#b4bcc6'], [ge, '#000000']] as const) {
    ctx.fillStyle = col;
    for (let k = 0; k <= 4; k++) ctx.fillRect(k * pane - 2, 0, 4, H);
    ctx.fillRect(0, 0, W, 4); ctx.fillRect(0, H - 6, W, 6); ctx.fillRect(0, Math.round(H * 0.3), W, 2);
  }
  return [c, e] as const;
}

/** Concrete aisle steps with a yellow safety nosing along the front edge of each tread (v = 1). */
export function aisleTexture() {
  const [c, g] = canvas(8, 64);
  g.fillStyle = '#8b8d91'; g.fillRect(0, 0, 8, 64);
  g.fillStyle = '#d9ad2b'; g.fillRect(0, 0, 8, 7);
  return c;
}

/** Floodlight spill on the underside of a canopy roof: bright at the front edge by the lights (v = 1), dim at the back. */
export function roofSpillTexture() {
  const [c, g] = canvas(4, 64);
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#a7acb4'); gr.addColorStop(0.35, '#6c7078'); gr.addColorStop(1, '#25272b');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return c;
}
