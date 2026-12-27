/** Experience. One curve serves skills and mastery: quick to begin with, 10.7 million for level 99, and levels continuing to 120. */
export const MAX_LEVEL = 99
export const TOP_LEVEL = 120

const table: number[] = [0, 0]
for (let l = 1; l < TOP_LEVEL; l++) table.push(table[l] + Math.floor(30 + 3.28 * l * 1.085 ** l))

/** Total experience needed to reach a level. */
export const xpFor = (level: number) => table[Math.max(1, Math.min(TOP_LEVEL, level))]

/** The level for an amount of experience; `cap` is 99 for bonuses and requirements, 120 for showing off. */
export function levelFor(xp: number, cap = MAX_LEVEL): number {
  let lo = 1, hi = cap
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (table[mid] <= xp) lo = mid
    else hi = mid - 1
  }
  return lo
}

export function progress(xp: number, cap = TOP_LEVEL) {
  const level = levelFor(xp, cap)
  const from = xpFor(level)
  const to = level >= cap ? from : xpFor(level + 1)
  return { level, from, to, into: xp - from, need: to - from, pct: to > from ? ((xp - from) / (to - from)) * 100 : 100 }
}
