import { useState } from 'preact/hooks'
import { exportSave, importSave } from '../../engine/save'
import type { Save } from '../../engine/state'
import { full } from '../format'
import { Btn, Head, Panel, Sheet } from '../kit'
import { app, applySettings, close, loadInto, open, restart, saveNow, toast, useGame } from '../store'

export function Options() {
  const g = app.g, o = g.s.settings
  const [text, setText] = useState(''), [err, setErr] = useState('')
  const [code, setCode] = useState('')
  const flip = (k: 'motion' | 'confirmSell' | 'big' | 'toasts', t: string) => <label class="check"><input id={`set-${k}`} type="checkbox" checked={o[k]} onChange={(e) => { o[k] = e.currentTarget.checked; applySettings(); saveNow() }} />{t}</label>
  const read = () => { const r = importSave(text.trim()); if (r.save) { setErr(''); open(() => <Replace s={r.save!} />) } else setErr(r.error ?? 'That is not a Mythara save') }
  const backups = app.saver.backups()
  return (
    <>
      <Head region="rooms/study" icon="items/ancient_cog" title="Settings" />
      <Panel title="Sound and display">
        <label class="field">Sound<input id="set-sound" type="range" min={0} max={1} step={0.05} value={o.sound} onInput={(e) => { o.sound = +e.currentTarget.value; applySettings() }} onChange={saveNow} /></label>
        <label class="field">Music<input id="set-music" type="range" min={0} max={1} step={0.05} value={o.music} onInput={(e) => { o.music = +e.currentTarget.value; applySettings() }} onChange={saveNow} /></label>
        {flip('motion', 'Animations')}{flip('big', 'Larger text')}{flip('toasts', 'Small messages, such as mastery and discoveries')}{flip('confirmSell', 'Ask before selling anything valuable')}
        <label class="check"><input id="set-numbers" type="checkbox" checked={o.numbers === 'short'} onChange={(e) => { o.numbers = e.currentTarget.checked ? 'short' : 'full'; applySettings(); saveNow() }} />Shorten big numbers (1.2M)</label>
      </Panel>
      <Panel title="On a keyboard"><p><kbd>/</kbd> finds anything. In a fight, <kbd>E</kbd> eats, <kbd>S</kbd> uses your special attack and <kbd>B</kbd> braces. <kbd>Esc</kbd> closes whatever is open.</p></Panel>
      <Panel title="Your save">
        <p>{app.cloud === 'on' ? 'Saved on this device every few seconds, and to your Claude account about once a minute, so you can carry on from another device.' : app.cloud === 'checking' ? 'Looking for your account save…' : app.cloud === 'error' ? 'Saved on this device every few seconds. Your account copy could not be reached just now, so it has been left as it was.' : app.saver.store.works() ? 'Saved on this device every few seconds, in this browser. Copy a save code now and then if it matters to you: clearing the browser’s data clears the game too.' : 'This browser is not letting the game store anything. Copy a save code before you close the page.'}</p>
        <div class="row"><Btn kind="gold" onClick={() => { saveNow(); const c = exportSave(g.s); setCode(c); navigator.clipboard?.writeText(c).then(() => toast({ tone: 'good', text: 'Save code copied' })).catch(() => {}) }}>Copy a save code</Btn></div>
        {code && <textarea id="save-out" readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} aria-label="Your save code" />}
        <h3>Load a save code</h3><textarea id="save-in" rows={3} placeholder="Paste a code that starts with MYTHARA1" value={text} onInput={(e) => setText(e.currentTarget.value)} />{err && <p class="no">{err}</p>}<Btn off={!text.trim()} onClick={read}>Load it</Btn>
        {backups.length > 0 && <><h3>Earlier saves</h3><div class="list">{backups.map((b) => <div class="rowcard" key={b.slot}><span><b>{new Date(b.save.last).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b><small>{b.save.name}, {full(Object.values(b.save.xp).reduce((x, y) => x + y, 0))} experience</small></span><Btn kind="sm" onClick={() => open(() => <Replace s={b.save} />)}>Go back to this</Btn></div>)}</div></>}
      </Panel>
      <Panel title="Start again"><p>Wipes this character and every backup on this device.</p><Btn kind="red" onClick={() => open(() => <Wipe />)}>Delete everything</Btn></Panel>
      <p class="dim centre">Mythara: The Forgotten Kingdoms. Free, with nothing for sale. Coming to iOS, Android and Steam. Inspired by the great idle games, made from scratch.</p>
    </>
  )
}
function Replace({ s }: { s: Save }) { const g = useGame(); return <Sheet title="Replace your character?" foot={<><Btn kind="red" onClick={() => { loadInto(s) }}>Replace</Btn><Btn onClick={close}>Keep what I have</Btn></>}><p>You are playing <b>{g.s.name}</b>, with {full(g.totalXp())} experience.</p><p>This would load <b>{s.name}</b>, with {full(Object.values(s.xp).reduce((x, y) => x + y, 0))} experience, instead.</p></Sheet> }
function Wipe() { useGame(); const [t, setT] = useState(''); return <Sheet title="Delete everything?" foot={<><Btn kind="red" off={t.trim().toLowerCase() !== 'delete'} onClick={restart}>Delete</Btn><Btn onClick={close}>Keep my character</Btn></>}><p>Every level, item and quest goes, along with the backups. This cannot be undone.</p><label class="field">Type “delete” to be sure<input id="wipe" value={t} autoComplete="off" onInput={(e) => setT(e.currentTarget.value)} /></label></Sheet> }
