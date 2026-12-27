import { PETS, petScale } from '../../data/meta'
import { fmt, pct } from '../format'
import { Art, Bar, Btn, Head, ModList, rar } from '../kit'
import { act, app } from '../store'

export function Pets() {
  const g = app.g, s = g.s
  const have = PETS.filter((p) => s.pets[p.id] !== undefined)
  return (
    <>
      <Head region="rooms/menagerie" icon="items/feather" title="Pets" sub={`${have.length} of ${PETS.length} companions found. ${s.petOut.length} of ${g.petSlots()} out with you.`} />
      <p class="dim">Pets turn up when you least expect them. Whoever is out with you gains experience from everything you do, and their bonus grows with their level.</p>
      <div class="petgrid">{[...have, ...PETS.filter((p) => !have.includes(p))].map((p) => {
        const own = s.pets[p.id] !== undefined, lv = own ? g.petLevel(p.id) : 1, out = s.petOut.includes(p.id)
        const form = [...p.forms].reverse().find((x) => lv >= x[1])!
        const a = 60 * (lv - 1) ** 2, b = 60 * lv ** 2
        return <div key={p.id} class={`pet ${rar(p.rarity)} ${own ? '' : 'unmet'} ${out ? 'on' : ''}`}><Art k={p.icon} s={112} cls={own ? '' : 'unseen'} /><b class="rn">{own ? p.name : 'Not found yet'}</b>
          {own ? <><small>{form[0]}, level {lv}</small><Bar pct={((s.pets[p.id] - a) / (b - a)) * 100} cls="mini gold" label="Pet experience" /><p>{p.desc}</p><ModList mods={p.mods} scale={petScale(lv)} /><Btn kind={out ? 'sm' : 'gold sm'} onClick={() => act(g.togglePet(p.id), 'rustle')}>{out ? 'Send home' : 'Take along'}</Btn></> : <small>{p.source}</small>}</div>
      })}</div>
      {g.mod('pet.chance') > 0 && <p class="dim centre">You are {pct(g.mod('pet.chance'))} likelier to find one.</p>}
    </>
  )
}
void fmt
