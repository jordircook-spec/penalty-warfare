import { h } from './dom';
import { Audio } from '../audio/AudioEngine';

/**
 * Pass-and-play screens for 2 players on one device.
 * Full-screen and opaque, so the player who is not choosing sees nothing.
 */
function overlay(onQuit: () => void, ...kids: (HTMLElement | null)[]) {
  const el: HTMLElement = h('div', { class: 'handoff' }, h('div', { class: 'ho-box' }, ...kids),
    h('button', { class: 'btn small ho-quit', onclick: () => { Audio.ui('back'); el.remove(); onQuit(); } }, 'Quit match'));
  document.getElementById('ui')!.append(el);
  return el;
}

/** "Pass the device to X" screen. */
export function handoff(kicker: string, title: string, text: string, button: string, color: string): Promise<boolean> {
  return new Promise((res) => {
    const el = overlay(() => res(false),
      h('div', { class: 'ho-kicker', style: { color } }, kicker),
      h('div', { class: 'ho-title display' }, title),
      h('div', { class: 'ho-text' }, text),
      h('button', { class: 'btn primary ho-go', onclick: () => { Audio.ui('select'); el.remove(); res(true); } }, button));
  });
}

export interface DivePick { x: number; y: number; label: string; }
const ZONES: DivePick[] = [
  { x: -2.6, y: 1.65, label: 'Top left' }, { x: 0, y: 1.75, label: 'Jump up' }, { x: 2.6, y: 1.65, label: 'Top right' },
  { x: -2.6, y: 0.45, label: 'Bottom left' }, { x: 0, y: 0.5, label: 'Stay big' }, { x: 2.6, y: 0.45, label: 'Bottom right' },
];

/** The keeper secretly chooses where to dive. Left/right are as seen from the penalty spot (the shooter's view). */
export function pickDive(keeperName: string, shooterName: string, color: string): Promise<DivePick | null> {
  return new Promise((res) => {
    const goal = h('div', { class: 'ho-goal' });
    const el = overlay(() => res(null),
      h('div', { class: 'ho-kicker', style: { color } }, `${keeperName} · in goal`),
      h('div', { class: 'ho-title display' }, 'Where will you dive?'),
      h('div', { class: 'ho-text' }, `Keep it secret from ${shooterName}. Left and right are as the shooter sees the goal.`),
      goal);
    ZONES.forEach((z) => goal.append(h('button', { class: 'ho-zone', onclick: () => { Audio.ui('select'); el.remove(); res(z); } }, z.label)));
  });
}
