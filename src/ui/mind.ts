import { h } from './dom';
import { glanceReputation, tendency, type ScoutFile } from '../ai/Scouting';
import type { KeeperDef } from '../data/types';
import { keeperLine } from './keeperCard';

const SIDE = (s: number) => (s < 0 ? 'left' : s > 0 ? 'right' : 'centre');

/**
 * "Keeper's file" panel shown while aiming: what the opposition goalkeepers have learned about you.
 * Every number here is the real data the keeper AI uses (see Scouting.ts / KeeperAI.prepare).
 */
export function mindPanel(f: ScoutFile, gestureSide: number, keeper: KeeperDef): HTMLElement {
  const t = tendency(f), keeperName = keeper.name;
  const el = h('div', { class: 'mind-file' });
  el.append(h('div', { class: 'mf-h' }, h('b', {}, "KEEPER'S FILE"), h('span', {}, f.kicks ? `${f.kicks} pen${f.kicks === 1 ? '' : 's'} studied` : 'no file yet')));
  el.append(h('div', { class: 'mf-gk' }, keeperLine(keeper)));
  if (t.confidence > 0) {
    const bars = h('div', { class: 'mf-bars' });
    for (const [lab, v] of [['L', t.pl], ['C', t.pc], ['R', t.pr]] as const) {
      const pct = Math.round(v * 100);
      bars.append(h('div', { class: `mf-bar ${v >= 0.5 ? 'hot' : ''}` }, h('i', { style: { height: `${Math.max(6, pct)}%` } }), h('span', {}, `${lab} ${pct}%`)));
    }
    el.append(bars);
  } else el.append(h('div', { class: 'mf-line' }, `${keeperName.split(' ').slice(-1)[0]} hasn’t seen you take one yet: it’s a guess.`));
  if (gestureSide) {
    const pct = Math.round((gestureSide < 0 ? t.pl : t.pr) * 100);
    el.append(h('div', { class: 'mf-line warn' }, `${keeperName.split(' ').slice(-1)[0]} is pointing ${SIDE(gestureSide)}: ${pct}% of your recent pens went there.`));
  }
  const rep = glanceReputation(f);
  const eyes = rep === 'unknown' ? 'No read on your eyes yet.'
    : rep === 'honest' ? 'Trusts your eyes: you usually shoot where you look.'
    : rep === 'bluffer' ? 'Thinks you bluff, so goes the other way to your look.'
    : 'Can’t read your eyes: your looks are 50/50.';
  el.append(h('div', { class: 'mf-line' }, eyes));
  return el;
}
