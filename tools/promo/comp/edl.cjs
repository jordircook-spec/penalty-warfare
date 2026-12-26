// node edl.cjs <portrait|landscape> <capdir> <out.json>
// Builds the trailer edit from the captured clips: the three big moments (goal, save, free-kick goal) land on
// the music's bar lines (120 bpm, 15 frames a beat at 30 fps), and every captured sound is placed on the timeline.
const fs = require('fs'); const path = require('path');
const [orient, CAP, OUT] = process.argv.slice(2);
const PORT = orient === 'portrait';
const W = PORT ? 1080 : 1920, H = PORT ? 1920 : 1080, FPS = 30;
const meta = (c) => {
  const f = path.join(CAP, c, 'meta.json');
  // (a clip that hasn't been filmed yet stands in as a stub, so the edit can be previewed while filming goes on)
  if (!fs.existsSync(f)) return { stub: true, frames: 1, times: [0], audio: [], marks: {}, dir: path.join(CAP, c) };
  const m = JSON.parse(fs.readFileSync(f, 'utf8')); m.dir = path.join(CAP, c); return m;
};
const frameAt = (m, t) => { const i = m.times.findIndex((x) => x >= t); return i < 0 ? m.times.length - 1 : i; };
const ev = (m, ks, after = -Infinity) => m.audio.find((e) => ks.includes(e.k) && e.t >= after);

const M = Object.fromEntries(['pen', 'pen_replay', 'save', 'save_replay', 'fk', 'creator', 'crate', 'cams', 'squad', 'season', 'hub'].map((c) => [c, meta(c)]));
const mk = (c, name, d = 0) => (M[c].marks && M[c].marks[name] !== undefined ? M[c].marks[name] : 0) + d;
// key moments in each clip (frame indices)
const penKick = ev(M.pen, ['kick']), penNet = ev(M.pen, ['netHit', 'post'], penKick.t);
const saveKick = ev(M.save, ['kick']), saveHit = ev(M.save, ['glove', 'thud'], saveKick.t);
const fkKick = M.fk.stub ? { t: 0 } : ev(M.fk, ['kick']), fkNet = M.fk.stub ? { t: 0 } : ev(M.fk, ['roar', 'netHit', 'post'], fkKick.t);
// (free-kick practice puts its Shot Analysis panel up the moment the ball crosses the line, so the shot ends on the frame before)
const K = {
  pen: frameAt(M.pen, penNet.t), save: frameAt(M.save, saveHit.t), fk: frameAt(M.fk, fkNet.t),
  // replays start (by the capture script) 0.2 s of game time before the strike and run at 0.32x: 1 frame = 10.24 ms of game time
  penReplay: Math.round((200 + (penNet.t - penKick.t)) / 10.24), saveReplay: Math.round((200 + (saveHit.t - saveKick.t)) / 10.24),
};
// the game slows a goal down live, so the replay's moment of contact is checked by eye and can be set here
if (process.env.PEN_RC) K.penReplay = +process.env.PEN_RC;
if (process.env.SAVE_RC) K.saveReplay = +process.env.SAVE_RC;
const T = { goal: 120, save: 240, fk: 420, end: 720, total: 900 };
const shot = (clip, from, to, srcIn, o = {}) => ({ clip, dir: M[clip].dir, n: M[clip].frames, from, to,
  // a menu clip starts early enough to fill its slot without holding its last frame
  srcIn: o.layout === 'framed' && !M[clip].stub ? Math.max(0, Math.min(srcIn, M[clip].frames - (to - from))) : srcIn, layout: 'full', ...o });
// the "2 PLAYERS" tile on the main menu, as fractions of the recorded screen (the hub capture measures it)
const TWO_P = M.hub.twoP || null;
// The save: the live camera stands behind the keeper, so once he dives he leaves its view. The edit shows the run-up and the
// strike live, cuts to the game's slow-motion replay for the dive (the glove touch lands on the music's hit), then cuts back
// to the live view for SAVED!
const saveStrike = frameAt(M.save, saveKick.t);
const rIn = K.saveReplay - 26;                          // replay: the last 26 frames before the glove touch
const A = T.save - (K.saveReplay - rIn);                 // where the replay starts on the timeline
const liveLen = A - 186;
const B = Math.min(T.save + 23, A + (M.save_replay.frames - rIn) - 1); // the replay runs on 23 frames after the touch
// SAVED! goes up with the crowd's roar (the first "ooh" comes earlier, off the post), so the live view resumes just before it
const savedAt = frameAt(M.save, ev(M.save, ['roar', 'groan'], saveHit.t).t) - 2;
const shots = [
  shot('pen', 0, 144, K.pen - T.goal, { zoom: [1.0, 1.06], origin: PORT ? '50% 38%' : '50% 34%' }), // the Player camera: the goal is centred
  shot('pen_replay', 144, 186, K.penReplay - 30, { zoom: [1.04, 1.0] }),
  shot('save', 186, A, saveStrike + 2 - liveLen, { zoom: [1.0, 1.04] }),
  shot('save_replay', A, B, rIn, { zoom: [1.0, 1.05] }),
  shot('save', B, 300, Math.min(savedAt, M.save.frames - (300 - B)), { zoom: [1.02, 1.0] }),
  shot('fk', 300, T.fk, K.fk - (T.fk - 300), { zoom: [1.0, 1.07], origin: PORT ? '68% 42%' : '72% 35%', audioTail: 14 }),
  // the montage starts on the free-kick goal; every cut is on a beat (15 frames)
  shot('creator', T.fk, 465, 8, { layout: 'framed', enter: 'shrink' }),
  shot('crate', 465, 525, mk('crate', 'crate_odds', 10), { layout: 'framed' }), // the press, the shake, the burst, the rewards
  // the four shooting cameras, one beat each, cut where each has settled
  // (only the first of these cuts gets the score's stab and crash; the next three ride the beat)
  ...['broadcast', 'player', 'low', 'high'].map((v, i) => shot('cams', 525 + i * 15, 540 + i * 15, mk('cams', 'cam_' + v, -7), { layout: 'framed', soft: i > 0 })),
  shot('squad', 585, 630, mk('squad', 'squad_edit', -6), { layout: 'framed' }),
  shot('season', 630, 675, 2, { layout: 'framed' }),
  shot('hub', 675, 720, 8, { layout: 'framed', hl: TWO_P && { ...TWO_P, from: 687, to: 724 } }),
  shot('hub', 720, 726, 53, { layout: 'framed', hl: TWO_P && { ...TWO_P, from: 687, to: 724 } }), // under the end card's fade-in
];
const side = (x) => (x ? 'bandR' : 'band');
const menuPos = PORT ? 'top' : 'left';
// which side of the frame the action is on (landscape captions sit on the other side)
const captions = [
  { from: 4, to: 117, kicker: 'PENALTIES', lines: ['PICK YOUR *SPOT.*'], pos: PORT ? 'band' : side(true) },
  { from: 190, to: 238, kicker: 'GOALKEEPING', lines: ['THEN *SAVE* THEIRS.'], pos: PORT ? 'band' : side(orient === 'landscape' && process.env.SAVE_CAP_RIGHT === '1') },
  // (off before the strike, so the ball's flight over the wall is clear; in portrait it sits above the goal)
  { from: 304, to: Math.min(T.fk - 10, 300 + (frameAt(M.fk, fkKick.t) - (K.fk - (T.fk - 300)))), kicker: 'FREE KICKS', lines: ['CURL IT OVER *THE WALL.*'], pos: PORT ? 'band' : side(false), top: PORT ? 426 : 132, size: PORT ? 100 : 80 },
  { from: T.fk + 3, to: 464, kicker: 'PLAYER CREATOR', lines: PORT ? ['BUILD', '*YOUR* PLAYER.'] : ['BUILD', '*YOUR*', 'PLAYER.'], pos: menuPos },
  { from: 467, to: 524, kicker: 'DAILY CRATE', lines: PORT ? ['FREE.', '*EVERY DAY.*'] : ['FREE.', '*EVERY*', '*DAY.*'], pos: menuPos },
  { from: 527, to: 584, kicker: 'CAMERA ANGLES', lines: PORT ? ['PICK YOUR', '*ANGLE.*'] : ['PICK', 'YOUR', '*ANGLE.*'], pos: menuPos },
  { from: 587, to: 629, kicker: 'YOUR CLUB', lines: PORT ? ['NAME', '*YOUR* SQUAD.'] : ['NAME', '*YOUR*', 'SQUAD.'], pos: menuPos },
  { from: 632, to: 674, kicker: 'SEASON PASS', lines: PORT ? ['A NEW SEASON', '*EVERY MONTH.*'] : ['A NEW', 'SEASON', '*EVERY MONTH.*'], pos: menuPos },
  { from: 677, to: 721, kicker: 'PASS & PLAY', lines: ['2 PLAYERS.', '*ONE PHONE.*'], pos: menuPos },
];
const flashes = [
  { at: T.goal, len: 5, max: 0.7 }, { at: 144, len: 3, max: 0.35 }, { at: A, len: 3, max: 0.3 }, { at: T.save, len: 5, max: 0.6 }, { at: B, len: 3, max: 0.3 },
  { at: T.fk, len: 6, max: 0.75 }, { at: T.end, len: 8, max: 0.85 },
];
const punches = [{ at: T.goal, len: 12, amt: 0.07 }, { at: T.save, len: 12, amt: 0.06 }, { at: T.fk, len: 12, amt: 0.07 }];

// sounds: every logged game sound inside the part of each clip that is used, at its place on the timeline
// (a source frame lasts 32 ms of game time and one output frame, 1/30 s: the edit runs 4% slower than the game, so no frame is dropped)
const SKIP = new Set(['playMusic', 'startCrowd', 'stopCrowd']);
const audio = [];
for (const s of shots) {
  const m = M[s.clip];
  const i0 = Math.max(0, s.srcIn), i1 = Math.min(m.frames - 1, s.srcIn + (s.to - s.from) - 1 + (s.audioTail || 0));
  const t0 = m.times[i0] - 32, t1 = m.times[i1];
  for (const e of m.audio) {
    if (SKIP.has(e.k) || e.t < t0 || e.t > t1) continue;
    const outF = s.from + (i0 - s.srcIn) + (e.t - m.times[i0]) / 32;
    audio.push({ t: +(outF / FPS).toFixed(4), k: e.k, a: e.a, clip: s.clip });
  }
}
// the slow-motion dive: its glove touch (and a post, if the ball went on to hit one) sound where the replay shows them;
// the live shot after it then leaves them out
const saveContacts = M.save.audio.filter((e) => ['glove', 'post', 'ooh'].includes(e.k) && e.t >= saveHit.t && e.t <= saveHit.t + 200 || e === saveHit);
for (let i = audio.length - 1; i >= 0; i--) if (audio[i].clip === 'save' && audio[i].t >= B / FPS - 0.001 && ['glove', 'post', 'kick', 'ooh'].includes(audio[i].k)) audio.splice(i, 1);
for (const e of saveContacts) {
  const outF = T.save + (e.t - saveHit.t) / 10.24; // replay frames are 10.24 ms of game time
  if (outF < B) audio.push({ t: +(outF / FPS).toFixed(4), k: e.k, a: e.a, clip: 'save_replay' });
}
audio.sort((a, b) => a.t - b.t);
for (let i = audio.length - 1; i >= 0; i--) if (audio[i].k === 'kick' && audio.some((p) => p.k === 'post' && Math.abs(p.t - audio[i].t) < 0.001)) audio.splice(i, 1);
const fine = ['Free to play · ads and optional in-app purchases', 'All players, clubs and brands are fictional', 'In-game footage · Ultra graphics setting'];
const EDL = { orient, W, H, fps: FPS, total: T.total, shots, captions, flashes, punches, end: { from: T.end, to: T.total }, fine, audio, keys: K,
  // where the music should hit (seconds)
  hits: { goal: T.goal / FPS, save: T.save / FPS, fk: T.fk / FPS, end: T.end / FPS },
  slows: { pen: [144 / FPS, 186 / FPS], save: [A / FPS, T.save / FPS] } };
fs.writeFileSync(OUT, JSON.stringify(EDL, null, 1));
console.log('keys', K, 'srcIn', shots.map((s) => s.clip + ':' + s.srcIn).join(' '));
console.log('sounds', audio.map((a) => `${a.t.toFixed(2)} ${a.k}`).join(', '));
