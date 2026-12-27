/** The pieces every page is made of. */
import type { ComponentChildren } from 'preact'
import { memo } from 'preact/compat'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { ITEMS } from '../data/items'
import { SKILL } from '../data/skills'
import type { Mods, Rarity, SkillId } from '../engine/types'
import art from './art.json'
import { fmt, modText } from './format'
import { close, go, live, open } from './store'
import { ItemSheet } from './item'

const AT = art.at as Record<string, number>
const BIG = art.big as unknown as Record<string, [number, number]>
const GRID = art.grid
export const hasArt = (k: string) => k in AT || k in BIG

/** a picture from the game's art, by key; small ones come from shared sheets */
export const Art = memo(function Art({ k, s = 48, cls = '', alt }: { k: string; s?: number | string; cls?: string; alt?: string }) {
  const size = typeof s === 'number' ? `${s}px` : s
  const at = AT[k]
  const label = alt ? { role: 'img' as const, 'aria-label': alt } : { 'aria-hidden': true as const }
  if (at !== undefined) {
    const i = at % (GRID * GRID), x = i % GRID, y = Math.floor(i / GRID)
    return <i {...label} class={`art ${cls}`} style={{ width: size, height: size, backgroundImage: `url(art/${art.sheets[Math.floor(at / (GRID * GRID))]})`, backgroundSize: `${GRID * 100}%`, backgroundPosition: `${(x / (GRID - 1)) * 100}% ${(y / (GRID - 1)) * 100}%` }} />
  }
  if (BIG[k]) return <img class={`art ${cls}`} src={`art/${k}.webp`} alt={alt ?? ''} loading="lazy" decoding="async" style={{ width: size, height: size }} draggable={false} />
  return <i {...label} class={`art blank ${cls}`} style={{ width: size, height: size }} />
})
export const artUrl = (k: string) => (BIG[k] ? `url(art/${k}.webp)` : 'none')

const G: Record<string, string> = {
  play: 'M7 4.5v15l12-7.5z', upward: 'M12 4.5 19 12l-1.500 1.500L13 9.200V20h-2V9.200L6.500 13.500 5 12z', stop: 'M6 6h12v12H6z', lock: 'M7 10V8a5 5 0 0 1 10 0v2h1.5v10h-13V10zm2 0h6V8a3 3 0 0 0-6 0z', close: 'M5.6 4.2 12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z', more: 'M4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z', plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', check: 'm9.5 18.2-6-6 1.6-1.6 4.4 4.4L19 5.6l1.6 1.6z', right: 'm9 5 7 7-7 7-1.5-1.5L13 12 7.500 6.500z', left: 'm15 5-7 7 7 7 1.500-1.500L11 12l5.500-5.500z', down: 'm5 9 7 7 7-7-1.500-1.500L12 13 6.500 7.500z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14m-1 2v6l4.500 2.700 1-1.700L13 12V7z', queue: 'M4 6h10v2H4zm0 5h10v2H4zm0 5h7v2H4zm13-1v-4h2v4h3l-4 5-4-5z', heart: 'M12 20.500C5 15.500 3 12 3 8.700 3 6 5 4 7.500 4 9.300 4 11 5 12 6.700 13 5 14.700 4 16.500 4 19 4 21 6 21 8.700c0 3.300-2 6.800-9 11.800', search: 'M10 3a7 7 0 1 0 4.200 12.600l5 5 1.400-1.400-5-5A7 7 0 0 0 10 3m0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10', star: 'm12 2.800 2.800 6 6.500.800-4.800 4.500 1.300 6.500-5.800-3.300-5.800 3.300 1.300-6.500L2.700 9.600l6.500-.800z', shield: 'M12 2.500 4 5.500V11c0 5 3.400 8.800 8 10.500 4.600-1.700 8-5.500 8-10.500V5.500z', bolt: 'M13 2 5 14h6l-1 8 9-13h-6z', eye: 'M12 5C7 5 3 9 1.500 12 3 15 7 19 12 19s9-4 10.500-7C21 9 17 5 12 5m0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8', swap: 'M7 4 3 8l4 4V9h10V7H7zm10 8v3H7v2h10v3l4-4z', cloud: 'M7 19a5 5 0 0 1-.600-10A6.500 6.500 0 0 1 19 10.500 4.300 4.300 0 0 1 18 19z',
}
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => <svg class="ic" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={G[n]} fill="currentColor" /></svg>

/** a bar; give `f` instead of `pct` for one that moves every frame */
export function Bar({ pct, f, cls = '', children, label }: { pct?: number; f?: () => number; cls?: string; children?: ComponentChildren; label?: string }) {
  const ref = useRef<HTMLElement>(null)
  const fn = useRef(f)
  fn.current = f
  useEffect(() => (f && ref.current ? live(ref.current, () => fn.current?.() ?? 0) : undefined), [!!f])
  return (
    <div class={`bar ${cls}`} role="progressbar" aria-label={label} aria-valuenow={pct === undefined ? undefined : Math.round(pct)}>
      <i ref={ref} style={f ? undefined : { transform: `scaleX(${Math.max(0, Math.min(1, (pct ?? 0) / 100))})` }} />
      {children && <span>{children}</span>}
    </div>
  )
}
export const Btn = ({ children, onClick, kind = '', off, title, id }: { children: ComponentChildren; onClick?: (e: MouseEvent) => void; kind?: string; off?: boolean; title?: string; id?: string }) => (
  <button id={id} type="button" class={`btn ${kind}`} disabled={off} title={title} aria-label={title} onClick={onClick}>{children}</button>
)
export const Panel = ({ title, right, children, cls = '', id }: { title?: ComponentChildren; right?: ComponentChildren; children: ComponentChildren; cls?: string; id?: string }) => (
  <section class={`panel ${cls}`} id={id}>{title && <header><h2>{title}</h2>{right && <div class="right">{right}</div>}</header>}{children}</section>
)
export function Tabs<T extends string>({ items, value, set }: { items: [T, ComponentChildren, (number | boolean)?][]; value: T; set: (v: T) => void }) {
  const row = useRef<HTMLDivElement>(null)
  // on a phone the chosen tab can start beyond the edge
  useEffect(() => { const r = row.current, b = r?.querySelector<HTMLElement>('.on'); if (r && b) r.scrollLeft += b.getBoundingClientRect().left - r.getBoundingClientRect().left - (r.clientWidth - b.offsetWidth) / 2 }, [value])
  return <div class="tabs" role="tablist" ref={row}>{items.map(([k, t, dot]) => <button key={k} type="button" role="tab" aria-selected={k === value} class={k === value ? 'on' : ''} onClick={() => set(k)}>{t}{dot ? <b class="dot">{dot === true ? '' : dot}</b> : null}</button>)}</div>
}
export const Gold = ({ n, s = 20 }: { n: number; s?: number }) => <span class="gold"><Art k="items/gold" s={s} />{fmt(n)}</span>

/** the head of a page: a place, painted, with the name over it */
export const Head = ({ region, title, sub, icon, children, right }: { region: string; title: ComponentChildren; sub?: ComponentChildren; icon?: string; children?: ComponentChildren; right?: ComponentChildren }) => (
  <header class="head">
    <div class="scene" style={{ backgroundImage: artUrl(region.includes('/') ? region : `regions/${region}`) }} />
    <div class="over">
      {icon && <Art k={icon} s={64} cls="badge" />}
      <div class="names"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {right && <div class="right">{right}</div>}
    </div>
    {children}
  </header>
)

export const rar = (r: Rarity) => `r-${r}`
/** one item in a grid */
export const Cell = memo(function Cell({ id, n, on, locked, sel, dim, s = 52, onClick, tag }: { id: string; n?: number; on?: boolean; locked?: boolean; sel?: boolean; dim?: boolean; s?: number; onClick?: (id: string) => void; tag?: string }) {
  const d = ITEMS[id]
  return (
    <button type="button" class={`cell ${rar(d.rarity)} ${sel ? 'sel' : ''} ${dim ? 'dim' : ''} ${on ? 'worn' : ''}`} title={d.name} aria-label={`${d.name}${n !== undefined ? `, ${n}` : ''}`} onClick={() => (onClick ? onClick(id) : open(() => <ItemSheet id={id} />))}>
      <Art k={d.icon} s={s} />
      {n !== undefined && <b>{fmt(n)}</b>}
      {locked && <em><Icon n="lock" s={13} /></em>}
      {tag && <u>{tag}</u>}
    </button>
  )
}, (a, b) => a.id === b.id && a.n === b.n && a.on === b.on && a.locked === b.locked && a.sel === b.sel && a.dim === b.dim && a.s === b.s && a.tag === b.tag)

/** an ingredient with what you have and what you need */
export const Need = ({ id, have, need }: { id: string; have: number; need: number }) => (
  <button type="button" class={`need ${have >= need ? 'ok' : 'no'}`} title={ITEMS[id].name} onClick={(e) => { e.stopPropagation(); open(() => <ItemSheet id={id} />) }}><Art k={ITEMS[id].icon} s={24} /><span>{fmt(have)}<i>/{fmt(need)}</i></span></button>
)
/** a mark beside odds that have been getting better */
export const Luck = ({ x }: { x: number }) => (x > 1.04 ? <em class="luck" title="Luck remembers. This should have turned up by now, so its odds are climbing until it does.">×{x.toFixed(1)}</em> : null)
export const Lock = ({ children }: { children: ComponentChildren }) => <p class="lockline"><Icon n="lock" s={15} />{children}</p>
export const skillName = (id: string) => SKILL[id as SkillId]?.name ?? id
export const ModList = ({ mods, scale = 1 }: { mods?: Mods; scale?: number }) => (mods ? <ul class="mods">{Object.entries(mods).map(([k, v]) => <li key={k}>{modText(k, v * scale, skillName)}</li>)}</ul> : null)

export function Sheet({ title, icon, children, wide, foot, tone }: { title: ComponentChildren; icon?: string; children: ComponentChildren; wide?: boolean; foot?: ComponentChildren; tone?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const old = document.activeElement as HTMLElement | null; box.current?.focus(); return () => old?.focus?.() }, [])
  return (
    <div class="veil" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div class={`sheet ${wide ? 'wide' : ''} ${tone ?? ''}`} role="dialog" aria-modal="true" tabIndex={-1} ref={box}>
        <header>{icon && <Art k={icon} s={52} />}<h2>{title}</h2><Btn kind="icon" title="Close" onClick={close}><Icon n="close" /></Btn></header>
        <div class="body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  )
}
export const Link = ({ to, arg, children, cls = 'link' }: { to: string; arg?: string; children: ComponentChildren; cls?: string }) => <button type="button" class={cls} onClick={() => go(to, arg)}>{children}</button>
export const Empty = ({ icon, children }: { icon: string; children: ComponentChildren }) => <div class="empty"><Art k={icon} s={72} /><p>{children}</p></div>
export const useNow = () => performance.now()
