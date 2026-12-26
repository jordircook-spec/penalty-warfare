/**
 * Artwork for the main menu and its tab bar: original vector drawings (no third-party icons or images).
 * Every function returns an SVG string; `id` keeps gradient ids unique where one picture can appear twice.
 */

/** the crown shield of the menu's logo */
export function crownShield(size = 52, id = 'cs') {
  return `<svg width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 100 110" aria-hidden="true">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff4b8"/><stop offset=".42" stop-color="#ffd23a"/><stop offset=".75" stop-color="#e9a816"/><stop offset="1" stop-color="#a86a06"/></linearGradient>
    <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232b3d"/><stop offset="1" stop-color="#06080d"/></linearGradient>
  </defs>
  <path d="M50 3 L93 15.5 V52 C93 80 74 98.5 50 107 C26 98.5 7 80 7 52 V15.5 Z" fill="url(#${id}g)"/>
  <path d="M50 12 L85 22.2 V52 C85 74.5 70 89.5 50 97.4 C30 89.5 15 74.5 15 52 V22.2 Z" fill="url(#${id}f)"/>
  <path d="M50 17.5 L80 26.2 V52 C80 71.6 67.5 84.6 50 91.6" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.6"/>
  <path d="M27.5 70 L23 41.5 L37.5 53.5 L50 34 L62.5 53.5 L77 41.5 L72.5 70 Z" fill="url(#${id}g)"/>
  <rect x="27" y="73" width="46" height="8" rx="2.2" fill="url(#${id}g)"/>
  <circle cx="23" cy="40" r="3.6" fill="url(#${id}g)"/><circle cx="50" cy="32" r="3.8" fill="url(#${id}g)"/><circle cx="77" cy="40" r="3.6" fill="url(#${id}g)"/>
  <path d="M33 66 H67" stroke="#7a4b00" stroke-opacity=".45" stroke-width="2"/>
</svg>`;
}

export const coinIcon = (size = 26) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="11" fill="#e7a40c"/><circle cx="12" cy="12" r="10" fill="#ffc927"/>
  <circle cx="12" cy="12" r="6.6" fill="none" stroke="#b57a00" stroke-width="1.7"/><path d="M12 8.7v6.6" stroke="#b57a00" stroke-width="2.3" stroke-linecap="round"/>
  <path d="M5.2 8.4a7.6 7.6 0 0 1 4.3-4" stroke="#fff6c4" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".8"/></svg>`;

/** a gear: teeth drawn as dashes round a ring */
export const gearIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="12" cy="12" r="8.7" stroke-width="3.3" stroke-dasharray="3.45 3.38" transform="rotate(-11 12 12)"/><circle cx="12" cy="12" r="5.7" stroke-width="3.7"/></g></svg>`;

export const plusIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v15M4.5 12h15" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>`;
export const arrowRight = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M12.5 5.5L19 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const chevron = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const starIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 6 6.5.7-4.9 4.4 1.4 6.5L12 16.9l-5.8 3.3 1.4-6.5-4.9-4.4 6.5-.7z" fill="currentColor"/></svg>`;
export const stopwatch = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="8" fill="#fff"/><circle cx="12" cy="13.5" r="6" fill="#141826"/><rect x="9.6" y="1.8" width="4.8" height="2.6" rx="1" fill="#fff"/><path d="M12 4.6v1.6M18.3 6.6l1.3-1.3" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M12 13.5V9.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`;

/** a football with speed lines behind it (the Play Now bar) */
export function ballBurst(id = 'bb') {
  // centre pentagon and five edge patches of a classic ball, drawn on a 64 px circle
  const cx = 86, cy = 44, R = 31;
  const pent = (x: number, y: number, r: number, rot: number) => Array.from({ length: 5 }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / 5;
    return `${(x + Math.sin(a) * r).toFixed(1)},${(y - Math.cos(a) * r).toFixed(1)}`;
  }).join(' ');
  const patches = Array.from({ length: 5 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 5 + Math.PI / 5, d = R * 0.98;
    return `<polygon points="${pent(cx + Math.sin(a) * d, cy - Math.cos(a) * d, 10.5, a + Math.PI)}" fill="#151515"/>`;
  }).join('');
  const seams = Array.from({ length: 5 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 5, x1 = cx + Math.sin(a) * 10.5, y1 = cy - Math.cos(a) * 10.5, x2 = cx + Math.sin(a) * 21, y2 = cy - Math.cos(a) * 21;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#2a2a2a" stroke-width="1.6"/>`;
  }).join('');
  return `<svg viewBox="0 0 122 88" aria-hidden="true">
  <defs>
    <radialGradient id="${id}s" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#e9e9e9"/><stop offset="1" stop-color="#a9a9a9"/></radialGradient>
    <clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
  </defs>
  <path d="M2 30 Q30 24 56 27 L55 33 Q30 31 2 30 Z M8 47 Q32 41 54 43 L54 49 Q32 48 8 47 Z M0 64 Q26 56 57 58 L58 64 Q28 64 0 64 Z" fill="#141414"/>
  <path d="M14 18 Q36 13 60 16 L59 20 Q36 18 14 18 Z M20 76 Q38 70 62 71 L62 75 Q40 76 20 76 Z" fill="#141414" opacity=".75"/>
  <circle cx="${cx}" cy="${cy}" r="${R + 2.4}" fill="#141414"/>
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${id}s)"/>
  <g clip-path="url(#${id}c)">${patches}${seams}<polygon points="${pent(cx, cy, 10.5, 0)}" fill="#151515"/></g>
  <path d="M${cx - 20} ${cy - 18} a27 27 0 0 1 22 -9" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/>
</svg>`;
}

/** the Season Pass treasure chest with a crown above it */
export function seasonChest(id = 'sc') {
  return `<svg viewBox="0 0 140 104" aria-hidden="true">
  <defs>
    <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2d36"/><stop offset="1" stop-color="#07080b"/></linearGradient>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a6"/><stop offset=".45" stop-color="#f5c518"/><stop offset="1" stop-color="#a26b04"/></linearGradient>
    <linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd1ff"/><stop offset="1" stop-color="#c34dff"/></linearGradient>
    <filter id="${id}w" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
  </defs>
  <g opacity=".95"><path d="M54 24 L50 6 L61 14 L70 2 L79 14 L90 6 L86 24 Z" fill="none" stroke="url(#${id}p)" stroke-width="4" filter="url(#${id}w)"/>
  <path d="M54 24 L50 6 L61 14 L70 2 L79 14 L90 6 L86 24 Z" fill="none" stroke="#f6d9ff" stroke-width="2.2" stroke-linejoin="round"/></g>
  <ellipse cx="72" cy="99" rx="58" ry="5" fill="#000" opacity=".45"/>
  <path d="M16 50 Q16 30 40 30 H104 Q128 30 128 50 V56 H16 Z" fill="url(#${id}b)" stroke="url(#${id}g)" stroke-width="3"/>
  <rect x="16" y="56" width="112" height="40" rx="4" fill="url(#${id}b)" stroke="url(#${id}g)" stroke-width="3"/>
  <path d="M36 31 V96 M108 31 V96" stroke="url(#${id}g)" stroke-width="7"/>
  <path d="M16 56 H128" stroke="url(#${id}g)" stroke-width="4"/>
  <path d="M10 50 H20 V96 H10 Z M124 50 H134 V96 H124 Z" fill="url(#${id}g)" opacity=".95"/>
  <rect x="58" y="44" width="28" height="30" rx="5" fill="url(#${id}g)"/>
  <path d="M63 66 L61 52 L67 57 L72 49 L77 57 L83 52 L81 66 Z" fill="#1a1406"/>
  <path d="M24 38 Q30 33 44 33" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none" stroke-linecap="round"/>
</svg>`;
}

/** The daily supply crate: a military crate with gold fittings (gold = the day-7 crate). `lid` splits the lid out. */
export function supplyCrate(gold = false, id = 'sx', lidOnly: 'all' | 'lid' | 'box' = 'all') {
  const body = gold ? ['#ffe58a', '#d99a12', '#8a5a00'] : ['#4a5a3c', '#2b3523', '#161d12'];
  const trim = gold ? ['#fff8d8', '#f5d466', '#b8860b'] : ['#fff1a6', '#f5c518', '#a26b04'];
  const ink = gold ? '#5b3a00' : '#f5c518';
  const defs = `<defs>
    <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${body[0]}"/><stop offset=".55" stop-color="${body[1]}"/><stop offset="1" stop-color="${body[2]}"/></linearGradient>
    <linearGradient id="${id}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${trim[0]}"/><stop offset=".5" stop-color="${trim[1]}"/><stop offset="1" stop-color="${trim[2]}"/></linearGradient>
  </defs>`;
  const lid = `<g class="cr-lid">
    <path d="M10 22 L20 12 H100 L110 22 V36 H10 Z" fill="url(#${id}b)" stroke="url(#${id}t)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M14 24 H106" stroke="#000" stroke-opacity=".3" stroke-width="2"/>
    <path d="M10 22 H22 V36 H10 Z M98 22 H110 V36 H98 Z" fill="url(#${id}t)"/>
    <rect x="50" y="26" width="20" height="13" rx="2.5" fill="url(#${id}t)"/><rect x="57" y="31" width="6" height="5" rx="1" fill="#1b1406"/>
  </g>`;
  const box = `<g class="cr-box">
    <rect x="10" y="38" width="100" height="56" rx="3" fill="url(#${id}b)" stroke="url(#${id}t)" stroke-width="3"/>
    <path d="M12 56 H108 M12 75 H108" stroke="#000" stroke-opacity=".28" stroke-width="2"/>
    <path d="M10 38 H24 V52 H10 Z M96 38 H110 V52 H96 Z M10 80 H24 V94 H10 Z M96 80 H110 V94 H96 Z" fill="url(#${id}t)"/>
    <path d="M52 49 L44 69 H56 L50 86 L72 60 H59 L66 49 Z" fill="${ink}" opacity=".95"/>
    <path d="M30 44 V88 M90 44 V88" stroke="#000" stroke-opacity=".22" stroke-width="3"/>
  </g>`;
  const inner = lidOnly === 'lid' ? lid : lidOnly === 'box' ? box : box + lid;
  return `<svg viewBox="0 0 120 100" aria-hidden="true">${defs}${inner}</svg>`;
}

/** a gold lightning bolt (decoration) */
export const bolt = (id = 'lb') => `<svg viewBox="0 0 60 120" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset=".5" stop-color="#ffc21a"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></linearGradient></defs><path d="M38 0 L14 54 H30 L8 120 L52 44 H34 L50 0 Z" fill="url(#${id})"/></svg>`;

// ── tile icons (filled, coloured to match each tile) ──
export const TILE_ICONS = {
  duo: `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="3" width="22" height="34" rx="5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M17 7h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="17" r="4.2" fill="currentColor"/><path d="M12.8 30c.6-4.6 3.4-7.2 7.2-7.2s6.6 2.6 7.2 7.2z" fill="currentColor"/></svg>`,
  gift: `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="tig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb8ff"/><stop offset="1" stop-color="#b84dff"/></linearGradient></defs><path d="M20 12c-2-5.5-9.5-7-10.3-2.6C9 13 15 12.6 20 12zm0 0c2-5.5 9.5-7 10.3-2.6C31 13 25 12.6 20 12z" fill="none" stroke="url(#tig)" stroke-width="2.6"/><rect x="5" y="12" width="30" height="8" rx="2" fill="url(#tig)"/><rect x="7.5" y="21.5" width="25" height="15" rx="2" fill="url(#tig)"/><path d="M20 12v24.5" stroke="#5a1784" stroke-width="3"/></svg>`,
  trophy: `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="tit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a6"/><stop offset=".5" stop-color="#f5c518"/><stop offset="1" stop-color="#b47b04"/></linearGradient></defs><path d="M11 5h18v9.5a9 9 0 0 1-18 0z" fill="url(#tit)"/><path d="M11 8H5.5a6 6 0 0 0 6.8 8.4M29 8h5.5a6 6 0 0 1-6.8 8.4" fill="none" stroke="url(#tit)" stroke-width="3"/><path d="M17.6 23h4.8v5h-4.8z" fill="url(#tit)"/><path d="M12 36.5c0-5 3.6-8.6 8-8.6s8 3.6 8 8.6z" fill="url(#tit)"/><path d="M20 9.5l1.3 2.8 3 .3-2.3 2 .7 3-2.7-1.6-2.7 1.6.7-3-2.3-2 3-.3z" fill="#7a5200" opacity=".7"/></svg>`,
  rise: `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="tir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1a6"/><stop offset="1" stop-color="#e09a08"/></linearGradient></defs><rect x="5" y="25" width="7" height="12" rx="1.2" fill="url(#tir)"/><rect x="15" y="19" width="7" height="18" rx="1.2" fill="url(#tir)"/><rect x="25" y="12" width="7" height="25" rx="1.2" fill="url(#tir)"/><path d="M4 21 L15 12 L21 16 L33 5" fill="none" stroke="url(#tir)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 4h8v8" fill="none" stroke="url(#tir)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  cone: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16.5 4h7l9.5 29H7z" fill="currentColor"/><path d="M14.2 13h11.6l1.9 6H12.3zM11.3 22.4h17.4l1.9 5.8H9.4z" fill="#e9fffb"/><rect x="3" y="33" width="34" height="4" rx="1.5" fill="currentColor"/></svg>`,
};

// ── tab bar icons ──
export const TAB_ICONS = {
  home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.2L12 3.5l9 7.7V21a.8.8 0 0 1-.8.8h-5.4v-6.3H9.2v6.3H3.8A.8.8 0 0 1 3 21z" fill="currentColor"/></svg>`,
  records: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="13" width="4.6" height="8.5" rx="1" fill="currentColor"/><rect x="9.7" y="8" width="4.6" height="13.5" rx="1" fill="currentColor"/><rect x="16.4" y="3" width="4.6" height="18.5" rx="1" fill="currentColor"/></svg>`,
  customise: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 3.2L3 6.1l2 5 2.4-1V21h9.2V10.1l2.4 1 2-5-5.6-2.9c-.3 1.6-1.7 2.8-3.4 2.8S8.9 4.8 8.6 3.2z" fill="currentColor"/></svg>`,
  store: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3.5h3l2.4 11.2h11.2l2.2-8H6.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.6 6.7h13.2l-2.2 8H9.3z" fill="currentColor"/><circle cx="9.6" cy="19.3" r="1.9" fill="currentColor"/><circle cx="17.2" cy="19.3" r="1.9" fill="currentColor"/></svg>`,
  more: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6h17M3.5 12h17M3.5 18h17" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,
};
