import { h } from './dom';
import type { KeeperDef } from '../data/types';
import { AGE_LABEL, ATTRS, ATTR_LABEL, ageBand, ageOf, attrsOf, bestAttr, overall, PERSONALITY_INFO } from '../data/keepers';

/** Colour for an attribute value: the same bands everywhere. */
const band = (v: number) => (v >= 88 ? 'hi' : v >= 78 ? 'good' : v >= 66 ? 'mid' : 'low');

/** Scouting card for a goalkeeper: age, overall, style, the seven attributes and how to beat him. */
export function keeperCard(k: KeeperDef, title = 'Their keeper'): HTMLElement {
  const a = attrsOf(k), age = ageOf(k), info = PERSONALITY_INFO[k.personality];
  const ovr = overall(a);
  return h('div', { class: 'gk-card' },
    h('div', { class: 'gk-top' },
      h('div', {},
        h('div', { class: 'label', style: { marginBottom: '2px' } }, title),
        h('div', { class: 'gk-name' }, k.name),
        h('div', { class: 'gk-sub' }, `${age} · ${AGE_LABEL[ageBand(age)]} · ${info.label}`)),
      h('div', { class: `gk-ovr ${band(ovr)}` }, String(ovr), h('small', {}, 'OVR'))),
    h('div', { class: 'gk-attrs' }, ...ATTRS.map((key) => h('div', { class: 'gk-attr', title: ATTR_LABEL[key] },
      h('span', {}, ATTR_LABEL[key]),
      h('div', { class: 'gk-bar' }, h('i', { class: band(a[key]), style: { width: `${a[key]}%` } })),
      h('b', { class: band(a[key]) }, String(a[key]))))),
    h('div', { class: 'gk-note' }, h('b', {}, info.plays), ' ', info.beat));
}

/** One line for small spaces: "Bergmann · 34 · 86 · Technician · best: Positioning 91". */
export function keeperLine(k: KeeperDef): string {
  const a = attrsOf(k), best = bestAttr(a);
  return `${k.name.split(' ').slice(-1)[0]} · ${ageOf(k)} · ${overall(a)} OVR · ${PERSONALITY_INFO[k.personality].label} · ${ATTR_LABEL[best]} ${a[best]}`;
}
