import type { Badge } from '../data/types';
import { star } from '../stadium/textures';
import { drawFlag } from './flags';

/** Draws an original team crest into a 2D canvas context. Shared by UI and 3D kit textures. */
export function drawBadge(g: CanvasRenderingContext2D, b: Badge, cx: number, cy: number, size: number) {
  const s = size / 100;
  g.save();
  g.translate(cx - 50 * s, cy - 50 * s);
  g.scale(s, s);
  const outline = new Path2D();
  switch (b.shape) {
    case 'shield': outline.moveTo(10, 8); outline.lineTo(90, 8); outline.lineTo(90, 48); outline.quadraticCurveTo(88, 80, 50, 96); outline.quadraticCurveTo(12, 80, 10, 48); outline.closePath(); break;
    case 'circle': outline.arc(50, 50, 44, 0, Math.PI * 2); break;
    case 'crest': outline.moveTo(50, 4); outline.lineTo(90, 18); outline.lineTo(86, 60); outline.quadraticCurveTo(76, 86, 50, 97); outline.quadraticCurveTo(24, 86, 14, 60); outline.lineTo(10, 18); outline.closePath(); break;
    case 'hex': for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; outline.lineTo(50 + Math.cos(a) * 46, 50 + Math.sin(a) * 46); } outline.closePath(); break;
    case 'diamond': outline.moveTo(50, 3); outline.lineTo(95, 50); outline.lineTo(50, 97); outline.lineTo(5, 50); outline.closePath(); break;
  }
  g.fillStyle = b.c3; g.fill(outline);
  if (b.flag) {
    g.save(); g.clip(outline); drawFlag(g, b.flag, -25, 0, 150, 100); g.restore();
    g.lineWidth = 6; g.strokeStyle = b.c3; g.stroke(outline);
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke(outline);
    g.restore();
    return;
  }
  g.save();
  g.clip(outline);
  g.fillStyle = b.c1; g.fillRect(0, 0, 100, 100);
  g.fillStyle = b.c2;
  switch (b.pattern) {
    case 'stripes': for (let x = 10; x < 100; x += 20) g.fillRect(x, 0, 10, 100); break;
    case 'halves': g.fillRect(50, 0, 50, 100); break;
    case 'sash': g.beginPath(); g.moveTo(0, 15); g.lineTo(15, 0); g.lineTo(100, 85); g.lineTo(85, 100); g.closePath(); g.fill(); break;
    case 'chevron': g.beginPath(); g.moveTo(0, 30); g.lineTo(50, 62); g.lineTo(100, 30); g.lineTo(100, 48); g.lineTo(50, 80); g.lineTo(0, 48); g.closePath(); g.fill(); break;
    case 'quarters': g.fillRect(50, 0, 50, 50); g.fillRect(0, 50, 50, 50); break;
  }
  g.restore();
  g.lineWidth = 6; g.strokeStyle = b.c3; g.stroke(outline);
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke(outline);
  // emblem
  g.fillStyle = b.c3; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
  const disc = () => { g.beginPath(); g.arc(50, 50, 22, 0, Math.PI * 2); g.fillStyle = b.c1 === b.c3 ? b.c2 : b.c3; g.fill(); g.stroke(); g.fillStyle = b.c1; };
  switch (b.emblem) {
    case 'star': star(g, 50, 52, 24); g.stroke(); break;
    case 'crown': g.beginPath(); g.moveTo(28, 64); g.lineTo(26, 38); g.lineTo(38, 50); g.lineTo(50, 32); g.lineTo(62, 50); g.lineTo(74, 38); g.lineTo(72, 64); g.closePath(); g.fill(); g.stroke(); g.fillRect(28, 66, 44, 6); break;
    case 'bolt': g.beginPath(); g.moveTo(56, 22); g.lineTo(34, 54); g.lineTo(48, 54); g.lineTo(42, 80); g.lineTo(66, 44); g.lineTo(52, 44); g.closePath(); g.fill(); g.stroke(); break;
    case 'ball': disc(); g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; g.lineTo(50 + Math.cos(a) * 9, 50 + Math.sin(a) * 9); } g.closePath(); g.fill(); break;
    case 'tower': g.fillRect(38, 34, 24, 40); for (let i = 0; i < 3; i++) g.fillRect(36 + i * 10, 26, 7, 10); g.fillStyle = b.c1; g.fillRect(46, 56, 8, 18); break;
    case 'wave': g.lineWidth = 6; g.strokeStyle = b.c3; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 24; x <= 76; x += 2) g.lineTo(x, 40 + k * 12 + Math.sin(x * 0.25) * 4); g.stroke(); } break;
    case 'lion': disc(); g.beginPath(); g.arc(50, 48, 11, 0, Math.PI * 2); g.fill(); g.fillRect(44, 56, 12, 10); break;
    case 'eagle': g.beginPath(); g.moveTo(50, 30); g.lineTo(56, 44); g.lineTo(80, 36); g.lineTo(62, 56); g.lineTo(58, 76); g.lineTo(50, 66); g.lineTo(42, 76); g.lineTo(38, 56); g.lineTo(20, 36); g.lineTo(44, 44); g.closePath(); g.fill(); g.stroke(); break;
    case 'anchor': g.lineWidth = 6; g.strokeStyle = b.c3; g.beginPath(); g.moveTo(50, 28); g.lineTo(50, 74); g.moveTo(38, 38); g.lineTo(62, 38); g.stroke(); g.beginPath(); g.arc(50, 58, 18, 0.2, Math.PI - 0.2); g.stroke(); break;
    case 'flame': g.beginPath(); g.moveTo(50, 22); g.quadraticCurveTo(72, 46, 64, 66); g.quadraticCurveTo(58, 80, 50, 80); g.quadraticCurveTo(36, 80, 34, 64); g.quadraticCurveTo(34, 50, 44, 42); g.quadraticCurveTo(44, 54, 50, 56); g.quadraticCurveTo(56, 40, 50, 22); g.fill(); g.stroke(); break;
  }
  g.restore();
}

export function badgeDataURL(b: Badge, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawBadge(c.getContext('2d')!, b, size / 2, size / 2, size * 0.96);
  return c.toDataURL();
}
