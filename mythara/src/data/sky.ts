/** The sky broke, and the pieces keep falling. Each one found goes back up, a constellation at a time. */
import type { Mods } from '../engine/types'

/** a star falls for every half hour your hero is at work, watched or not */
export const STAR_EVERY = 30 * 60_000
/** how long a falling star can be caught, which brings a second one down with it */
export const STAR_FLIGHT = 14_000

export interface Constellation {
  id: string
  name: string
  lore: string
  text: string
  mods: Mods
  /** where its stars are in a square 100 wide, brightest first, and which are joined */
  stars: [number, number][]
  lines: [number, number][]
}
const chain = (...n: number[]): [number, number][] => n.slice(1).map((x, i) => [n[i], x])

export const SKY: Constellation[] = [
  { id: 'sheaf', name: 'The Barley Sheaf', lore: 'The first to fall, and the first anybody bothered to pick up.', text: '+3% gathering experience', mods: { 'xp.gathering': 3 },
    stars: [[50, 58], [28, 18], [50, 12], [72, 18], [50, 90]], lines: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  { id: 'lantern', name: 'The Lantern', lore: 'Sailors steered by it. Then one night they did not.', text: '+3% rare find', mods: { rare: 3 },
    stars: [[50, 56], [50, 14], [26, 34], [74, 34], [72, 82], [28, 82]], lines: [[1, 0], [1, 2], [1, 3], [2, 5], [3, 4], [5, 4]] },
  { id: 'hound', name: 'The Hound', lore: 'It is still waiting for somebody. You can tell from the ears.', text: 'Companions grow 25% faster', mods: { 'pet.xp': 25 },
    stars: [[22, 32], [34, 14], [36, 42], [68, 46], [88, 24], [74, 84], [36, 84]], lines: [[1, 0], [1, 2], [0, 2], [2, 3], [3, 4], [3, 5], [2, 6]] },
  { id: 'anvil', name: 'The Anvil', lore: 'Bram says it is the wrong shape. Bram has written to it.', text: 'Making things is 3% faster', mods: { 'speed.artisan': 3 },
    stars: [[84, 26], [10, 30], [34, 26], [66, 48], [38, 48], [74, 82], [28, 82]], lines: [[1, 2], [2, 0], [0, 3], [1, 4], [4, 3], [3, 5], [4, 6], [6, 5]] },
  { id: 'ship', name: 'The Tall Ship', lore: 'Captain Morrow swore he would sail it one day. He may yet.', text: '+10% gold from monsters', mods: { 'gold.monster': 10 },
    stars: [[50, 10], [50, 66], [80, 52], [20, 54], [10, 70], [90, 68], [72, 90], [28, 90]], lines: [[0, 1], [0, 2], [2, 1], [0, 3], [3, 1], [4, 1], [1, 5], [5, 6], [6, 7], [7, 4]] },
  { id: 'crown', name: 'The Crooked Crown', lore: 'Forty kings are buried under it. It points at the forty-first.', text: '+4% damage to bosses', mods: { 'dmg.boss': 4 },
    stars: [[50, 16], [16, 28], [84, 34], [32, 56], [68, 58], [18, 82], [82, 84], [50, 78]], lines: [[1, 3], [3, 0], [0, 4], [4, 2], [1, 5], [2, 6], [5, 7], [7, 6]] },
  { id: 'sisters', name: 'The Two Sisters', lore: 'They have not spoken in four hundred years. They still lean the same way.', text: '+2% chance to double what you make or gather', mods: { 'double.all': 2 },
    stars: [[32, 16], [68, 20], [32, 46], [66, 50], [14, 40], [86, 44], [22, 88], [46, 66], [76, 90]], lines: [[0, 2], [2, 4], [2, 6], [2, 7], [7, 3], [1, 3], [3, 5], [3, 8]] },
  { id: 'hourglass', name: 'The Eleventh Hour', lore: 'She stopped it one minute before noon, so that nobody would have to leave.', text: 'Your hero works 2 hours longer while you are away', mods: { 'offline.hours': 2 },
    stars: [[50, 50], [20, 12], [80, 12], [80, 88], [20, 88], [50, 12], [36, 32], [64, 32], [64, 70], [50, 88]], lines: [[1, 5], [5, 2], [1, 6], [6, 0], [2, 7], [7, 0], [0, 8], [8, 3], [0, 4], [4, 9], [9, 3]] },
  { id: 'drake', name: 'The Sleeping Drake', lore: 'When it blinks, it snows in Frostveil.', text: '+4% health and defence', mods: { 'hp.pct': 4, 'def.all': 4 },
    stars: [[14, 34], [26, 44], [6, 46], [40, 38], [54, 50], [46, 12], [70, 14], [72, 54], [86, 66], [78, 84], [60, 82]], lines: [[2, 0], [0, 1], [2, 1], [1, 3], [3, 4], [3, 5], [5, 6], [6, 4], [4, 7], [7, 8], [8, 9], [9, 10]] },
  { id: 'loom', name: 'The Loom', lore: 'Something is pulling the threads out from the other side.', text: '3% chance to keep your materials', mods: { 'save.all': 3 },
    stars: [[14, 12], [86, 12], [14, 88], [86, 88], [38, 12], [62, 12], [38, 88], [62, 88], [14, 50], [86, 50], [38, 50], [62, 50]], lines: [...chain(0, 4, 5, 1, 9, 3, 7, 6, 2, 8, 0), [4, 10], [10, 6], [5, 11], [11, 7], [8, 10], [10, 11], [11, 9]] },
  { id: 'empress', name: 'The Empress, Waiting', lore: 'She cut the line so that there would be nothing to go back along.', text: '+4% experience in everything', mods: { 'xp.all': 4 },
    stars: [[50, 10], [38, 18], [62, 18], [50, 28], [50, 44], [28, 48], [72, 48], [16, 66], [88, 30], [40, 66], [60, 66], [26, 92], [74, 92]], lines: [[1, 0], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5], [4, 6], [5, 7], [6, 8], [4, 9], [4, 10], [9, 11], [10, 12], [11, 12]] },
  { id: 'warden', name: 'The Ninth Warden', lore: 'There was a gap here, on every chart, in your handwriting.', text: '+3% experience and damage, and everything is 2% faster', mods: { 'xp.all': 3, 'dmg.all': 3, 'speed.all': 2 },
    stars: [[50, 10], [50, 26], [32, 32], [68, 32], [20, 52], [82, 48], [50, 50], [40, 70], [60, 70], [34, 92], [66, 92], [90, 14], [86, 74], [12, 70]], lines: [[0, 1], [1, 2], [1, 3], [2, 4], [4, 13], [3, 5], [5, 11], [5, 12], [2, 6], [3, 6], [6, 7], [6, 8], [7, 9], [8, 10]] },
]
export const SKY_STARS = SKY.reduce((n, c) => n + c.stars.length, 0)
/** how much of the sky is back, given the stars lit: finished constellations, and the one being worked on */
export function skyAt(lit: number) {
  let left = lit, done = 0
  while (done < SKY.length && left >= SKY[done].stars.length) left -= SKY[done++].stars.length
  return { done, into: left, now: SKY[done] as Constellation | undefined }
}
