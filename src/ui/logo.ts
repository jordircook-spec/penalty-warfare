import { h } from './dom';

/**
 * Penalty Warfare identity: a battle shield with a ball in the crosshairs and three strike lines.
 * Original artwork (no real club, federation or brand marks).
 */
export function logoMarkSVG(size = 64, id = 'pw') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#ffd23a"/><stop offset="1" stop-color="#e0900f"/></linearGradient>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4a3d"/><stop offset="1" stop-color="#b3121b"/></linearGradient>
  </defs>
  <path d="M50 6 L84 16 V46 C84 68 70 84 50 94 C30 84 16 68 16 46 V16 Z" fill="#0b1630" stroke="url(#${id}g)" stroke-width="4"/>
  <path d="M50 14 L77 22 V46 C77 63 66 76 50 85 C34 76 23 63 23 46 V22 Z" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="21" fill="none" stroke="url(#${id}r)" stroke-width="3.2"/>
  <path d="M50 22 V33 M50 67 V78 M22 50 H33 M67 50 H78" stroke="url(#${id}r)" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="50" cy="50" r="11.5" fill="#fff"/>
  <path d="M50 43.2 l5.4 3.9 -2 6.3 h-6.8 l-2-6.3 z" fill="#0b1630"/>
  <path d="M41.5 45 l-3.6 -2.4 M58.5 45 l3.6 -2.4 M45 57.5 l-2 3.6 M55 57.5 l2 3.6" stroke="#0b1630" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M19 72 L33 64 M23 80 L37 70 M29 87 L41 76" stroke="url(#${id}g)" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}

/** Full logo: mark + PENALTY / WARFARE wordmark. */
export function logo(markSize = 76) {
  return h('div', { class: 'logo pw-logo' },
    h('div', { class: 'pw-mark', html: logoMarkSVG(markSize) }),
    h('div', { class: 'pw-words' }, h('span', { class: 'a' }, 'PENALTY'), h('span', { class: 'b', html: '<span>WAR</span>FARE' })));
}
