/** Experience. Skills are quick to begin with, 10.7 million for level 99, and go on to 200 at close to the price of the last level before 99. Mastery ends at 99 by a steadier climb. */
export const MAX_LEVEL = 99
export const TOP_LEVEL = 200

const table: number[] = [0, 0]
const step = (l: number) => 30 + 3.28 * l * 1.085 ** l
for (let l = 1; l < TOP_LEVEL; l++) table.push(table[l] + Math.floor(l < MAX_LEVEL ? step(l) : step(MAX_LEVEL - 1) * 1.002 ** (l - MAX_LEVEL + 1)))
const steady: number[] = [0, 0]
for (let l = 1; l < MAX_LEVEL; l++) steady.push(steady[l] + Math.floor(48 * l ** 0.85 * 1.06 ** l))

/** Total experience needed to reach a level. */
export const xpFor = (level: number) => table[Math.max(1, Math.min(TOP_LEVEL, level))]
/** The same for the mastery of one activity, which stops at 99. */
export const masteryFor = (level: number) => steady[Math.max(1, Math.min(MAX_LEVEL, level))]

const find = (t: number[], xp: number, cap: number) => {
  let lo = 1, hi = cap
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (t[mid] <= xp) lo = mid
    else hi = mid - 1
  }
  return lo
}
/** The level for an amount of experience; `cap` is 99 for formulas and what a skill unlocks; pass TOP_LEVEL for the level a player sees. */
export const levelFor = (xp: number, cap = MAX_LEVEL) => find(table, xp, cap)
export const masteryLevelFor = (xp: number) => find(steady, xp, MAX_LEVEL)

export const progress = (xp: number, cap = TOP_LEVEL) => along(table, xp, cap)
export const masteryProgress = (xp: number) => along(steady, xp, MAX_LEVEL)
function along(t: number[], xp: number, cap: number) {
  const level = find(t, xp, cap)
  const from = t[level]
  const to = level >= cap ? from : t[level + 1]
  return { level, from, to, into: xp - from, need: to - from, pct: to > from ? ((xp - from) / (to - from)) * 100 : 100 }
}
