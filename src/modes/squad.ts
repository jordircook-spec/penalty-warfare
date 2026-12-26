/**
 * Your own club's squad: the four teammates who take penalties with you, your goalkeeper, and the order the five of
 * you go in. Names, shirt numbers and looks are yours to change (Locker Room → Squad); ratings are not: teammates
 * keep the club's rating, which grows with your level, and your trained skills still apply to every kick your team
 * takes. When you play for a nation, its own squad takes the field, in the order you set.
 */
import { Store, type Squad, type SquadMate } from '../core/Store';
import { BASE_TEAMS, HAIR_COLORS, SKIN_TONES } from '../data/teams';
import type { Appearance, HairStyle } from '../data/types';

export const MATE_NAMES = ['J. Silva', 'K. Mensah', 'L. Varga', 'D. Okoro'];
export const KEEPER_NAME = 'M. Castell';
/** hairstyles the detailed players can wear */
export const SQUAD_HAIR: HairStyle[] = ['quiff', 'short', 'fade', 'mohawk', 'bun', 'curly', 'afro', 'cornrows', 'braids', 'dreads', 'buzz', 'bald'];

/** shirt numbers for the default teammates (never your own number) */
const MATE_NUMBERS = [7, 9, 11, 8, 4, 6, 14, 17];
export function defaultSquad(): Squad {
  const base = BASE_TEAMS[0], mine = Store.profile.number;
  const nums = MATE_NUMBERS.filter((n) => n !== mine).slice(0, 4);
  return {
    mates: base.takers.slice(1, 5).map((t, i) => ({ name: MATE_NAMES[i], number: nums[i], look: { ...t.look } })),
    keeper: { name: KEEPER_NAME, number: mine === 1 ? 13 : 1, look: { ...base.keeper.look } },
    order: [0, 1, 2, 3, 4],
  };
}

/** you took a new shirt number: a teammate already wearing it gets your old one */
export function swapNumberWithYou(next: number, old: number) {
  const sq = squad();
  for (const m of [...sq.mates, sq.keeper]) if (m.number === next) m.number = old;
}

const validOrder = (o: unknown): o is number[] => Array.isArray(o) && o.length === 5 && [0, 1, 2, 3, 4].every((i) => o.includes(i));

const validMate = (m: unknown): m is SquadMate => {
  const x = m as SquadMate | null;
  return !!x && typeof x.name === 'string' && x.name.trim() !== '' && Number.isInteger(x.number) && x.number >= 1 && x.number <= 99 && !!x.look && typeof x.look === 'object';
};

/** your squad, made from the defaults the first time and repaired, entry by entry, if a save holds something odd */
export function squad(): Squad {
  const P = Store.profile;
  if (!P.squad || typeof P.squad !== 'object') P.squad = defaultSquad();
  const sq = P.squad;
  let def: Squad | null = null;
  const d = () => (def ??= defaultSquad());
  if (!Array.isArray(sq.mates) || sq.mates.length !== 4 || !sq.mates.every(validMate)) {
    const was = Array.isArray(sq.mates) ? sq.mates : [];
    sq.mates = [0, 1, 2, 3].map((i) => (validMate(was[i]) ? was[i] : d().mates[i]));
  }
  if (!validMate(sq.keeper)) sq.keeper = d().keeper;
  if (!validOrder(sq.order)) sq.order = [0, 1, 2, 3, 4];
  return sq;
}

/** the player wearing a shirt number in your team (you, a teammate or the keeper), other than `except` */
export function numberTakenBy(n: number, except: SquadMate | 'you' | null): string | null {
  const sq = squad(), P = Store.profile;
  if (except !== 'you' && P.number === n) return P.name;
  for (const m of [...sq.mates, sq.keeper]) if (m !== except && m.number === n) return m.name;
  return null;
}

/** move a taker one place up (-1) or down (+1) in the penalty order */
export function moveInOrder(pos: number, by: -1 | 1) {
  const o = squad().order, to = pos + by;
  if (to < 0 || to > 4) return;
  [o[pos], o[to]] = [o[to], o[pos]];
  Store.save();
}

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** a new random look (boots and gloves kept) */
export function randomLook(was: Appearance): Appearance {
  const facial = pick(['none', 'stubble', 'stubble', 'beard'] as const);
  return {
    ...was,
    skin: pick(SKIN_TONES), hair: pick(SQUAD_HAIR), hairColor: pick(HAIR_COLORS.slice(0, 7)),
    facial, beard: facial === 'beard',
    height: Math.round((0.94 + Math.random() * 0.12) * 100) / 100,
    build: Math.round((0.9 + Math.random() * 0.2) * 100) / 100,
    face: undefined, sculpt: undefined,
  };
}
