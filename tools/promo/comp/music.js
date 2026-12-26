// An original trailer score, synthesised with Web Audio in an OfflineAudioContext (no samples, no outside music).
// 120 bpm in D minor, i–VI–III–VII. Builds into hits at the goal, the save, the free-kick goal and the end card.
/* exported scoreTrailer */
function scoreTrailer(ctx, out, cue, rand) {
  const BEAT = 0.5, BAR = 2;
  const sr = ctx.sampleRate;
  const noise = ctx.createBuffer(1, sr * 2, sr);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1; }
  const ir = ctx.createBuffer(2, sr * 2.8, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / d.length, 4); }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const verbOut = ctx.createGain(); verbOut.gain.value = 0.32; verb.connect(verbOut).connect(out);
  // the music bed that ducks and filters (drums and impacts bypass the filter)
  const bedF = ctx.createBiquadFilter(); bedF.type = 'lowpass'; bedF.frequency.value = 16000; bedF.Q.value = 0.8;
  const bed = ctx.createGain(); bed.connect(bedF).connect(out); bedF.connect(verb);
  const drums = ctx.createGain(); drums.connect(out);
  const N = (t0, dur, gain) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const g = ctx.createGain(); g.gain.value = gain; s.connect(g); s.start(t0, rand() * 1.5); s.stop(t0 + dur + 0.05); return g; };
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  // ── instruments
  const kick = (t, amp = 1) => {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = ctx.createGain(); env(g, t, 0.002, 0.9 * amp, 0.32); o.connect(g).connect(drums); o.start(t); o.stop(t + 0.4);
    const c = N(t, 0.03, 1); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; const g2 = ctx.createGain(); env(g2, t, 0.001, 0.25 * amp, 0.02); c.connect(f).connect(g2).connect(drums);
  };
  const snare = (t, amp = 1) => {
    const n = N(t, 0.25, 1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    const g = ctx.createGain(); env(g, t, 0.002, 0.55 * amp, 0.17); n.connect(f).connect(g).connect(drums); g.connect(verb);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const g2 = ctx.createGain(); env(g2, t, 0.002, 0.35 * amp, 0.1); o.connect(g2).connect(drums); o.start(t); o.stop(t + 0.2);
  };
  const clap = (t, amp = 1) => { for (const d of [0, 0.011, 0.023]) { const n = N(t + d, 0.2, 1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.1; const g = ctx.createGain(); env(g, t + d, 0.001, 0.4 * amp, d === 0.023 ? 0.16 : 0.03); n.connect(f).connect(g).connect(drums); g.connect(verb); } };
  const hat = (t, amp = 1, open = false) => { const n = N(t, open ? 0.35 : 0.06, 1); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7800; const g = ctx.createGain(); env(g, t, 0.001, 0.16 * amp, open ? 0.28 : 0.035); n.connect(f).connect(g).connect(drums); };
  const crash = (t, amp = 1) => { const n = N(t, 2.6, 1); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4200; const g = ctx.createGain(); env(g, t, 0.002, 0.32 * amp, 2.4); n.connect(f).connect(g).connect(drums); g.connect(verb); };
  const impact = (t, amp = 1) => {
    // a deep boom with a falling sub, a burst of low noise and a long tail
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.4);
    const g = ctx.createGain(); env(g, t, 0.004, 1.1 * amp, 2.2); o.connect(g).connect(drums); o.start(t); o.stop(t + 2.4);
    const n = N(t, 1.6, 1); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const g2 = ctx.createGain(); env(g2, t, 0.003, 0.7 * amp, 1.4); n.connect(f).connect(g2).connect(drums); g2.connect(verb);
    crash(t, amp);
  };
  const riser = (t0, t1, amp = 1) => {
    const n = N(t0, t1 - t0, 1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(7000, t1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.32 * amp, t1 - 0.02); g.gain.linearRampToValueAtTime(0.0001, t1);
    n.connect(f).connect(g).connect(drums); g.connect(verb);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t0); o.frequency.exponentialRampToValueAtTime(880, t1);
    const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.setValueAtTime(400, t0); lf.frequency.exponentialRampToValueAtTime(5000, t1);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t0); g2.gain.exponentialRampToValueAtTime(0.05 * amp, t1 - 0.02); g2.gain.linearRampToValueAtTime(0.0001, t1);
    o.connect(lf).connect(g2).connect(bed); o.start(t0); o.stop(t1 + 0.05);
  };
  const saw = (t, f, dur, amp, cut, dest = bed, type = 'sawtooth', a = 0.01, rel = 0.08) => {
    const g = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 1.2;
    for (const det of [-9, 0, 9]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + rel + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + a); g.gain.setValueAtTime(amp, t + Math.max(a, dur - 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    lp.connect(g).connect(dest);
  };
  // chords: D minor i–VI–III–VII
  const CH = { Dm: [146.83, 174.61, 220.0, 293.66], Bb: [116.54, 146.83, 174.61, 233.08], F: [174.61, 220.0, 261.63, 349.23], C: [130.81, 164.81, 196.0, 261.63] };
  const ROOT = { Dm: 73.42, Bb: 58.27, F: 87.31, C: 65.41 };
  const PROG = ['Dm', 'Bb', 'F', 'C'];
  const chordAt = (t) => PROG[Math.floor(t / BAR) % 4];
  const pad = (t, ch, dur, amp, cut) => { for (const f of CH[ch]) saw(t, f, dur, amp / 4, cut, bed, 'sawtooth', 0.35, 0.6); };
  const stab = (t, ch, amp = 1) => { for (const f of CH[ch]) { saw(t, f * 2, 0.16, 0.05 * amp, 3800); } };
  const bassNote = (t, ch, dur, amp, cut, oct = 1) => saw(t, ROOT[ch] * oct, dur, amp, cut, bed, 'sawtooth', 0.005, 0.05);
  const pluck = (t, f, amp) => saw(t, f, 0.09, amp, 2600, bed, 'square', 0.003, 0.12);

  // ── arrangement (seconds; the hit times come from the edit)
  const { goal, save, fk, end, total } = cue;
  const B = (n) => n * BEAT;
  const G = (t, step) => Math.ceil(t / step - 1e-6) * step; // the next point on the beat grid
  // 1) the penalty: a pulse that builds into the goal
  for (let t = 0; t < goal - 0.01; t += B(0.5)) bassNote(t, 'Dm', 0.2, 0.06 + 0.06 * (t / goal), 260 + 900 * (t / goal));
  for (let t = 0; t < goal - 0.3; t += B(1)) kick(t, 0.55 + 0.25 * (t / goal));
  for (let t = B(4); t < goal - 0.13; t += B(0.25)) hat(t, 0.4 + 0.6 * ((t - B(4)) / (goal - B(4))));
  for (let t = goal - B(2); t < goal - B(0.25); t += B(0.125)) snare(t, 0.25 + 0.75 * ((t - (goal - B(2))) / B(2)));
  pad(0, 'Dm', goal - 0.2, 0.18, 900);
  riser(goal - B(4), goal - B(0.25), 1);
  // 2) goal → slow-motion replay → build into the save
  impact(goal, 1); stab(goal, 'Dm', 1.4);
  const groove = (t0, t1, amp = 1, clapOn = true) => {
    t0 = G(t0, B(1));
    for (let t = t0; t < t1 - 0.01; t += B(1)) { kick(t, 0.95 * amp); if (clapOn && Math.round((t - t0) / BEAT) % 2 === 1) clap(t, 0.9 * amp); }
    for (let t = t0; t < t1 - 0.01; t += B(0.25)) hat(t, (Math.round((t - t0) / B(0.25)) % 2 ? 0.55 : 0.95) * amp, Math.round((t - t0) / B(0.25)) % 4 === 2);
    for (let t = t0; t < t1 - 0.01; t += B(0.5)) { const ch = chordAt(t); bassNote(t, ch, 0.2, 0.13 * amp, 1100, Math.round((t - t0) / B(0.5)) % 2 ? 2 : 1); }
  };
  groove(goal, cue.slows.pen[0], 1);
  const slow = (t0, t1, ch) => {
    // the replay: everything muffled, half-time heartbeat, a long chord
    bedF.frequency.setValueAtTime(16000, t0 - 0.02); bedF.frequency.exponentialRampToValueAtTime(520, t0 + 0.25);
    pad(t0, ch, t1 - t0, 0.3, 700);
    for (let t = G(t0, B(1)); t < t1 - 0.2; t += B(2)) kick(t, 0.6);
    bedF.frequency.setValueAtTime(520, t1 - 0.6); bedF.frequency.exponentialRampToValueAtTime(16000, t1 + 0.1);
  };
  const [ps0, ps1] = cue.slows.pen, [ss0] = cue.slows.save;
  slow(ps0, ps1, 'Bb');
  // the live run-up to the keeper's kick: a short push
  for (let t = G(ps1, B(0.5)); t < ss0 - 0.01; t += B(0.5)) bassNote(t, 'C', 0.2, 0.13, 1400);
  for (let t = G(ps1, B(1)); t < ss0 - 0.05; t += B(1)) kick(t, 0.85);
  for (let t = G(ps1, B(0.25)); t < ss0 - 0.05; t += B(0.25)) hat(t, 0.7);
  // the slow-motion dive: everything muffled, a heartbeat and a riser, until the glove touch opens it all up
  bedF.frequency.setValueAtTime(16000, ss0 - 0.02); bedF.frequency.exponentialRampToValueAtTime(480, ss0 + 0.2);
  pad(ss0, 'C', save - ss0, 0.3, 650);
  for (let t = G(ss0, B(1)); t < save - 0.3; t += B(1)) { kick(t, 0.5); kick(t + 0.16, 0.3); }
  riser(ss0, save - B(0.25), 1);
  bedF.frequency.setValueAtTime(480, save - 0.01); bedF.frequency.linearRampToValueAtTime(16000, save + 0.03);
  // 3) the save → SAVED! → the free kick
  impact(save, 0.95); stab(save, 'Bb', 1.3);
  groove(save, fk - B(2), 0.9);
  for (let t = save; t < fk - 0.01; t += B(0.25)) { const ch = chordAt(t); const k = Math.round((t - save) / B(0.25)); pluck(t, CH[ch][[0, 2, 3, 2][k % 4]] * 2, 0.035); }
  for (let t = fk - B(2); t < fk - B(0.25); t += B(0.125)) snare(t, 0.3 + 0.7 * ((t - (fk - B(2))) / B(2)));
  for (let t = fk - B(2); t < fk - 0.2; t += B(1)) kick(t, 0.9);
  riser(fk - B(4), fk - B(0.25), 1);
  // 4) the montage: full groove, a stab on every cut
  impact(fk, 1); stab(fk, 'Dm', 1.4);
  groove(fk, end - B(2), 1);
  for (let t = fk; t < end - B(1); t += BAR) pad(t, chordAt(t), BAR, 0.16, 1600);
  for (let t = fk; t < end - B(1); t += B(0.25)) { const ch = chordAt(t); const k = Math.round((t - fk) / B(0.25)); pluck(t, CH[ch][[0, 2, 3, 1][k % 4]] * 2, 0.04); }
  for (const c of cue.cuts) { stab(c, chordAt(c), 1.1); crash(c, 0.35); }
  for (let t = end - B(2); t < end - B(0.25); t += B(0.125)) snare(t, 0.35 + 0.65 * ((t - (end - B(2))) / B(2)));
  riser(end - B(4), end - B(0.25), 1.1);
  // 5) the end card: the biggest hit, then a long chord that fades out
  impact(end, 1.25); stab(end, 'Dm', 1.6);
  pad(end, 'Dm', total - end - 0.6, 0.36, 2200);
  bassNote(end, 'Dm', total - end - 1.0, 0.16, 400);
  stab(cue.soon, 'Dm', 0.8); hat(cue.soon, 0.8, true);
  for (let t = end + BAR; t < total - 1.5; t += B(1)) kick(t, 0.35 * (1 - (t - end) / (total - end)));
  // a short gap before each big hit makes it land harder
  for (const h of [goal, save, fk, end]) { bed.gain.setValueAtTime(1, h - B(0.25) - 0.01); bed.gain.linearRampToValueAtTime(0.0001, h - B(0.25) + 0.01); bed.gain.setValueAtTime(0.0001, h - 0.002); bed.gain.linearRampToValueAtTime(1, h + 0.005); }
  out.gain.setValueAtTime(out.gain.value, total - 2.2); out.gain.linearRampToValueAtTime(0.0001, total - 0.05);
}
