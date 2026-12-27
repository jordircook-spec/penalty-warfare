/**
 * How much time to credit. The device clock can be changed, so:
 *  - a clock that went backwards credits nothing, and play carries on from the new time;
 *  - when the server hosting the game answers with its own time, the credit is never more than the server saw pass.
 * Without a server time (offline play) the device clock is all there is, and the offline limit caps what it can give.
 */
export interface Stamp { last: number; lastServer?: number }
const SLACK = 90_000

export function credit(stamp: Stamp, now: number, server?: number): { ms: number; trusted: boolean; suspicious: boolean } {
  const device = now - stamp.last
  if (device <= 0) return { ms: 0, trusted: false, suspicious: device < -SLACK }
  if (server !== undefined && stamp.lastServer !== undefined) {
    const real = Math.max(0, server - stamp.lastServer)
    if (device > real + SLACK) return { ms: real, trusted: true, suspicious: true }
    return { ms: device, trusted: true, suspicious: false }
  }
  return { ms: device, trusted: false, suspicious: false }
}

/** the hosting server's clock, read from an ordinary response header; undefined when it cannot be reached */
export async function serverTime(timeout = 2500): Promise<number | undefined> {
  try {
    const stop = new AbortController()
    const t = setTimeout(() => stop.abort(), timeout)
    const r = await fetch(`${location.pathname}?t=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: stop.signal })
    clearTimeout(t)
    const d = Date.parse(r.headers.get('date') ?? '')
    return Number.isFinite(d) ? d : undefined
  } catch { return undefined }
}
