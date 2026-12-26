// Sound. Nothing is a recording: noise, oscillators, distortion and a generated room build every sound live.
import { cfg, clamp, rnd } from './core.js';
let C, sum, fx, bed, mus, sendC, sendL, WN, BN, CR, gtr, L = {}, muT = 0, bar = 0, cur = null, wasHot = false, lairOn = false;
const buf = (sec, f, ch = 1) => { const b = C.createBuffer(ch, C.sampleRate * sec | 0, C.sampleRate); for (let c = 0; c < ch; c++) f(b.getChannelData(c), c); return b; };
const gain = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filt = (type, f, q, to) => { const n = C.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
const shaper = (k, to) => { const n = C.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } n.curve = c; n.oversample = '2x'; if (to) n.connect(to); return n; };
const pan = (p, to) => { if (!C.createStereoPanner) return to; const n = C.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
/* Rooms: a hard concrete hall, and a street where the first echoes come back off buildings. */
const room = (sec, k, taps) => buf(sec, (d, c) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / C.sampleRate; l += ((Math.random() * 2 - 1) - l) * (.75 * Math.exp(-t * 1.6) + .08); d[i] = l * Math.exp(-t * k) * Math.min(1, t * 60) * .5; } for (const [t, v] of taps) { const s = (t * (1 + c * .07)) * C.sampleRate | 0; for (let i = 0; i < 500 && s + i < d.length; i++) d[s + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / 120); } }, 2);

/* One burst of filtered noise, and one pitched voice. Everything short is made of these two. */
function nz(o) {
  if (!C) return; const { d = .2, a = 1000, b = a, v = .3, q = .7, type = 'bandpass', del = 0, at = .002, wet = .16, src = WN, dr = 0, p = 0, hold = 0 } = o, t = C.currentTime + del, s = C.createBufferSource(), g = gain(0), f = filt(type, a, q);
  s.buffer = src; s.loop = true; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * A, t + at); if (hold) g.gain.setValueAtTime(v * A, t + at + hold); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f);
  if (dr) { const h = shaper(dr); f.connect(h); h.connect(g); } else f.connect(g); route(g, wet, p); s.start(t, Math.random() * 1.5); s.stop(t + d + .02);
}
function os(o) {
  if (!C) return; const { type = 'sine', d = .2, a = 440, b = a, v = .2, del = 0, at = .003, wet = .14, fm = 0, fr = 1.41, dr = 0, lp = 0, p = 0, cu = 0 } = o, t = C.currentTime + del, s = C.createOscillator(), g = gain(0); s.type = type; s.frequency.setValueAtTime(a, t); s.frequency.exponentialRampToValueAtTime(b, t + (cu || d));
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * A, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + d); if (fm) { const m = C.createOscillator(), k = gain(a * fm); m.frequency.setValueAtTime(a * fr, t); m.frequency.exponentialRampToValueAtTime(Math.max(b * fr, 1), t + d); k.gain.exponentialRampToValueAtTime(1, t + d); m.connect(k).connect(s.frequency); m.start(t); m.stop(t + d + .02); }
  let n = s; if (dr) { const h = shaper(dr); n.connect(h); n = h; } if (lp) { const f = filt('lowpass', lp, .7); n.connect(f); n = f; } n.connect(g); route(g, wet, p); s.start(t); s.stop(t + d + .02);
}
function route(g, wet, p) { const to = p ? pan(p, fx) : fx; g.connect(to); if (wet) { const w = gain(wet * 1.6); g.connect(w); w.connect(lairOn ? sendL : sendC); } }
/* Struck metal: a stack of partials that do not line up, which is what makes it metal and not a beep. */
function clang(f, d, v, o = {}) { [1, 1.51, 2.27, 3.13, 4.42, 5.87].forEach((k, i) => os({ a: f * k * rnd(.985, 1.015), d: d / (1 + i * .45), v: v / (1 + i * .55), at: .001, wet: o.wet ?? .3, del: o.del || 0 })); nz({ d: .025, a: 5200, b: 2600, v: v * 1.7, type: 'highpass', del: o.del || 0, wet: .2 }); }

function guitar(f, t, d, v) { for (const k of [1, 1.4983, 2]) for (const e of [-4, 5]) { const o = C.createOscillator(), g = gain(0, gtr); o.type = 'sawtooth'; o.frequency.value = f * k; o.detune.value = e; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(v * .55, t + d * .5); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); o.start(t); o.stop(t + d + .02); } }
let A = 1;                                           // loudness of the sound being built right now
const seq = { // sequencer voices play into the current bar's own fader, so a fight can cut in at once
  o(type, a, b, d, v, t, at = .004) { const o = C.createOscillator(), g = gain(0, cur); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); o.start(t); o.stop(t + d + .02); },
  n(type, f, d, v, t, q = .7) { const s = C.createBufferSource(), g = gain(0, cur), l = filt(type, f, q, g); s.buffer = WN; s.loop = true; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(l); s.start(t, Math.random()); s.stop(t + d + .02); }
};

export const Snd = {
  start(given) {
    if (C && !given) { C.resume(); return; }
    try { C = given || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch { return; }
    const lim = C.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .14; lim.knee.value = 6; lim.connect(C.destination); sum = gain(cfg.vol * .9, lim);
    fx = gain(1, sum); bed = gain(.62, sum); mus = gain(.75, sum);
    WN = buf(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }); BN = buf(3, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 6; } });
    CR = buf(3, d => { let e = 0; for (let i = 0; i < d.length; i++) { if (Math.random() < 90 / C.sampleRate) e = rnd(.3, 1); e *= .9965; d[i] = (Math.random() * 2 - 1) * e; } });
    const conv = b => { const c = C.createConvolver(); c.normalize = true; c.buffer = b; c.connect(sum); const h = filt('highpass', 130, .5, c); return h; }; sendC = conv(room(2.8, 2.1, [[.07, .8], [.13, .55], [.21, .5], [.34, .32], [.5, .2]])); sendL = conv(room(1.7, 3.4, [[.013, .9], [.021, .7], [.034, .6], [.052, .4]]));
    /* Thrusters: rumble, roar, tearing crackle, hiss, and a turbine you hear spool up under all of it. */
    const loop = (src, type, f, q, dr, p = 0) => { const s = C.createBufferSource(), g = gain(0, p ? pan(p, bed) : bed), fl = filt(type, f, q); s.buffer = src; s.loop = true; s.connect(fl); if (dr) { const h = shaper(dr, g); fl.connect(h); } else fl.connect(g); s.start(0, Math.random()); return { fl, g }; };
    L.rum = loop(BN, 'lowpass', 90, 1.2, 2.2); L.roar = loop(WN, 'bandpass', 700, .6, 2.5); L.tear = loop(CR, 'bandpass', 1100, .5, 3); L.air = loop(WN, 'highpass', 4200, .4); L.wl = loop(WN, 'bandpass', 600, .8, 0, -.7); L.wr = loop(WN, 'bandpass', 640, .8, 0, .7); L.rain = loop(WN, 'highpass', 2600, .3); L.city = loop(BN, 'lowpass', 260, .6); L.scr = loop(WN, 'bandpass', 2500, 3);
    const tone = (list, ff, q, type = 'lowpass') => { const g = gain(0, bed), fl = filt(type, ff, q, g), o = list.map(([t, k, v]) => { const o = C.createOscillator(); o.type = t; o.frequency.value = 100 * k; o.connect(gain(v, fl)); o.start(); return [o, k]; }); return { g, fl, o }; };
    L.tur = tone([['sawtooth', 1, .5], ['sawtooth', 1.012, .5], ['sine', 2.99, .5], ['sine', 4.02, .25]], 1600, 1.5); L.hum = tone([['sine', 1, 1], ['triangle', 2.01, .4], ['sine', 3.02, .22]], 700, .7); L.beam = tone([['sawtooth', 1, .5], ['sawtooth', 1.51, .4], ['square', 2.02, .2], ['sine', 8.03, .35]], 2600, 2); L.eng = tone([['sawtooth', 1, .6], ['square', .5, .4], ['sawtooth', 1.51, .2]], 700, 1.5);
    { const lfo = C.createOscillator(), k = gain(.25, L.hum.g.gain); lfo.frequency.value = 7.3; L.lfo = gain(0, k); lfo.connect(L.lfo); lfo.start(); }
    { const cab = filt('lowpass', 3300, .8, null), mid = filt('peaking', 1500, 1, cab), low = filt('highpass', 85, .7, mid), sh = shaper(9, low); mid.gain.value = 5; gtr = gain(1.1, sh); L.cab = gain(.075, null); cab.connect(L.cab); }
  },
  vol(v) { if (sum) sum.gain.value = v * .9; },
  pause(p) { if (C) p ? C.suspend() : C.resume(); },
  set(s) {                                            // once a frame: what the thrusters, wind, engine and beam are doing
    if (!C) return; const { on = 0, spd = 0, boost = 0, mach = 0, eng = 0, beam = 0, under = false, scrape = 0 } = s, t = C.currentTime, k = (p, v, c = .07) => { if (Number.isFinite(v)) p.setTargetAtTime(v, t, c); }, w = clamp(spd / 240, 0, 1), u = under ? .25 : 1, pull = on * (.22 + boost * .78);
    k(L.rum.g.gain, on * (.12 + boost * .5 + mach * .2)); k(L.rum.fl.frequency, 80 + boost * 95 + mach * 70); k(L.roar.g.gain, on * (.012 + boost * .15 + mach * .07) * u); k(L.roar.fl.frequency, 420 + boost * 520 + mach * 700); k(L.tear.g.gain, on * (boost * .32 + mach * .25) * u, .12); k(L.air.g.gain, on * (.008 + boost * .035) * u);
    const f = 92 + pull * 150 + w * 120 + mach * 90; k(L.tur.g.gain, on * (.018 + boost * .03) * u, .1); for (const [o, r] of L.tur.o) k(o.frequency, f * r, boost > .5 ? .22 : .35); k(L.tur.fl.frequency, 700 + pull * 1900 + w * 900);
    k(L.hum.g.gain, on * (1 - boost) * .085, .12); k(L.lfo.gain, on * (1 - boost) * .1); for (const [o, r] of L.hum.o) k(o.frequency, (58 + clamp(spd / 40, 0, 1) * 16) * r, .15);
    const wd = under ? .01 : w * w * .3 + w * .045; k(L.wl.g.gain, wd); k(L.wr.g.gain, wd); k(L.wl.fl.frequency, 380 + w * 1500); k(L.wr.fl.frequency, 430 + w * 1350); k(L.scr.g.gain, scrape * .16, .03);
    k(L.eng.g.gain, eng > 0 ? .07 + eng * .07 : 0); for (const [o, r] of L.eng.o) k(o.frequency, (48 + eng * 150) * r); k(L.eng.fl.frequency, 320 + eng * 1900);
    k(L.beam.g.gain, beam * .17, .03); for (const [o, r] of L.beam.o) k(o.frequency, (74 + Math.random() * 5) * r, .02); k(L.beam.fl.frequency, 1700 + Math.random() * 1600, .03);
  },
  env(rain, city, lair) { if (!C) return; const t = C.currentTime; lairOn = !!lair; L.rain.g.gain.setTargetAtTime(rain * .13, t, .6); L.city.g.gain.setTargetAtTime(city * .3, t, .6); },
  tone(type, a, b, d, v, del = 0) { os({ type, a, b, d, v, del }); },
  hiss(d, a, b, v, type = 'bandpass', del = 0) { nz({ d, a, b, v: v * .7, type, del }); },

  /* ---------- flight ---------- */
  ignite(k = 1) {                                     // breath in, crack, then the wave arrives
    nz({ d: .11, a: 500, b: 5200, v: .2 * k, at: .1, q: 1.2 }); const e = .07; nz({ d: .05, a: 6500, b: 1800, v: .75 * k, type: 'highpass', del: e, wet: .5 }); os({ a: 150, b: 30, d: .8, v: .95 * k, del: e, dr: 2.4, cu: .3, wet: .1 }); nz({ d: 1.15, a: 5200, b: 170, v: .75 * k, type: 'lowpass', del: e, dr: 3, wet: .45 }); nz({ d: .6, a: 1500, b: 700, v: .5 * k, src: CR, del: e + .03, dr: 3, wet: .3 }); os({ type: 'sawtooth', a: 210, b: 980, d: .55, v: .07 * k, del: e, lp: 2600, at: .12 }); },
  cut() { os({ type: 'sawtooth', a: 640, b: 130, d: .55, v: .05, lp: 1500 }); nz({ d: .4, a: 2600, b: 320, v: .26, type: 'lowpass', wet: .3 }); nz({ d: .09, a: 3400, b: 1800, v: .16, del: .05 }); },
  brake() { nz({ d: .5, a: 700, b: 2600, v: .34, q: 1.4, at: .04, dr: 2, wet: .3 }); os({ a: 260, b: 90, d: .35, v: .2, fm: 2 }); },
  sonic() { for (const e of [0, .085]) { nz({ d: .09, a: 7000, b: 900, v: 1, type: 'lowpass', del: e, dr: 3, wet: .9 }); os({ a: 95, b: 24, d: 1, v: .9, del: e, dr: 2, wet: .4 }); } nz({ d: 2.4, a: 900, b: 50, v: .6, type: 'lowpass', del: .1, src: BN, wet: .9 }); },
  dodge() { nz({ d: .34, a: 900, b: 4200, v: .42, q: 1.1, at: .05, wet: .3, p: rnd(-.5, .5) }); os({ a: 210, b: 55, d: .3, v: .45, dr: 2 }); nz({ d: .05, a: 5000, b: 3000, v: .3, type: 'highpass' }); },
  kick() { this.dodge(); os({ type: 'sawtooth', a: 300, b: 700, d: .3, v: .05, lp: 2400 }); },
  skim(k = 1) { nz({ d: .34, a: 5600, b: 1500, v: .2 * k, type: 'highpass' }); nz({ d: .42, a: 1500, b: 240, v: .34 * k, type: 'lowpass', wet: .2 }); },
  splash() { nz({ d: .9, a: 3800, b: 260, v: .7, type: 'lowpass', wet: .4 }); nz({ d: 1.3, a: 5200, b: 2400, v: .15, type: 'highpass', at: .12 }); os({ a: 110, b: 36, d: .4, v: .5 }); },

  /* ---------- weapons ---------- */
  repulsor() { const r = rnd(.94, 1.07); nz({ d: .035, a: 7000, b: 3000, v: .5, type: 'highpass', wet: .3 }); os({ type: 'sawtooth', a: 1750 * r, b: 170, d: .24, v: .2, dr: 3, lp: 4200, cu: .14, wet: .35 }); os({ a: 2600 * r, b: 420, d: .3, v: .13, fm: 1.6, fr: .5, wet: .4 }); os({ a: 190, b: 44, d: .24, v: .55, dr: 2 }); nz({ d: .36, a: 3600, b: 380, v: .34, dr: 2, wet: .45 }); },
  gat() { const r = rnd(.92, 1.08); nz({ d: .022, a: 6000, b: 2500, v: .5, type: 'highpass', wet: .25 }); nz({ d: .1, a: 1900 * r, b: 420, v: .42, dr: 4, wet: .3 }); os({ a: 230 * r, b: 60, d: .07, v: .4, dr: 2 }); os({ a: rnd(4200, 5600), d: .09, v: .012, del: rnd(.09, .16) }); },
  plasma() { os({ type: 'sawtooth', a: 70, b: 420, d: .1, v: .13, at: .08, lp: 1800 }); os({ a: 170, b: 28, d: .7, v: .9, del: .06, dr: 3, cu: .3 }); os({ a: 900, b: 90, d: .5, v: .26, fm: 3, fr: 1.27, del: .06, wet: .5 }); nz({ d: .75, a: 3800, b: 150, v: .6, type: 'lowpass', del: .06, dr: 3, wet: .5 }); },
  missile() { const p = rnd(-.6, .6); nz({ d: .04, a: 2600, b: 900, v: .5, p }); os({ a: 260, b: 70, d: .09, v: .4, p }); nz({ d: 1, a: 1500, b: 3600, v: .3, q: .9, at: .05, dr: 3, wet: .4, p }); nz({ d: .8, a: 2200, b: 900, v: .35, src: CR, del: .04, dr: 3, p }); },
  beamUp() { os({ type: 'sawtooth', a: 90, b: 1300, d: .3, v: .1, at: .22, lp: 3600 }); os({ a: 180, b: 2400, d: .3, v: .09, at: .24, fm: .8 }); nz({ d: .7, a: 5200, b: 260, v: .7, type: 'lowpass', del: .26, dr: 3, wet: .5 }); os({ a: 130, b: 34, d: .6, v: .8, del: .26, dr: 2 }); },
  hit() { os({ a: rnd(1900, 2300), d: .05, v: .1, wet: 0 }); nz({ d: .03, a: 4200, b: 2600, v: .2, wet: 0 }); },
  kill() { os({ a: 1050, d: .09, v: .13, wet: .05 }); os({ a: 1570, d: .16, v: .12, del: .05, wet: .1 }); os({ a: 120, b: 50, d: .16, v: .35 }); },
  hurt() { clang(rnd(150, 200), .3, .16); nz({ d: .2, a: 1600, b: 200, v: .5, type: 'lowpass', dr: 3 }); os({ a: 110, b: 38, d: .25, v: .6, dr: 2 }); },
  boom(v = 1) { nz({ d: .05, a: 5000, b: 900, v: .9 * v, dr: 4, wet: .7 }); os({ a: 120, b: 23, d: 1.15, v: v, dr: 2.6, cu: .4, wet: .12 }); nz({ d: 1.5, a: 2600, b: 60, v: .95 * v, type: 'lowpass', dr: 4, wet: .7 }); nz({ d: 1.6, a: 1500, b: 380, v: .5 * v, src: CR, del: .06, at: .05, dr: 2, wet: .35 }); },
  slam() { os({ a: 105, b: 21, d: 1.4, v: 1, dr: 3, cu: .4 }); nz({ d: .06, a: 4200, b: 1100, v: .9, dr: 4, wet: .7 }); clang(118, .9, .2, { wet: .5 }); nz({ d: 1.2, a: 1900, b: 70, v: .8, type: 'lowpass', dr: 3, wet: .6 }); nz({ d: 1.5, a: 2600, b: 900, v: .4, src: CR, del: .08, at: .08, wet: .3 }); },
  crash() { clang(rnd(95, 135), .55, .22, { wet: .4 }); nz({ d: .55, a: 3000, b: 130, v: .85, type: 'lowpass', dr: 4, wet: .45 }); os({ a: 130, b: 35, d: .4, v: .6, dr: 2 }); nz({ d: .7, a: 3000, b: 1400, v: .3, src: CR, del: .05 }); },
  crashAt(d) { const v = Math.min(1, 16 / Math.max(d, 8)); if (v < .06) return; nz({ d: .5, a: 2600, b: 140, v: v * .55, type: 'lowpass', dr: 3, wet: .5 }); clang(170, .3, v * .08); },
  glass() { nz({ d: .09, a: 5200, b: 4000, v: .4, type: 'highpass', wet: .4 }); for (let i = 0; i < 9; i++) os({ a: rnd(2300, 7800), d: rnd(.08, .4), v: rnd(.012, .04), del: Math.random() * .5, at: .001, wet: .5, p: rnd(-.7, .7) }); nz({ d: .9, a: 6800, b: 5200, v: .13, type: 'highpass', src: CR, del: .05, wet: .4 }); },
  thunder(d) { const v = Math.min(1, 320 / d); nz({ d: .3, a: 5000, b: 500, v: v * .5, dr: 4, wet: .8 }); nz({ d: 4, a: 900, b: 40, v: v * .9, type: 'lowpass', src: BN, wet: .8 }); nz({ d: 3, a: 700, b: 120, v: v * .5, src: CR, del: .2, at: .3, wet: .6 }); },

  /* ---------- the suit ---------- */
  step() { clang(rnd(165, 205), .13, .05, { wet: .25 }); os({ a: 95, b: 42, d: .13, v: .4, dr: 2 }); nz({ d: .07, a: 1200, b: 300, v: .2, type: 'lowpass' }); os({ type: 'sawtooth', a: rnd(280, 340), b: rnd(420, 500), d: .11, v: .014, del: .03, lp: 1700 }); },
  servo(v = .05) { const a = rnd(230, 330), b = a * rnd(1.3, 1.9); os({ type: 'sawtooth', a, b, d: .17, v: v * .55, at: .03, lp: 2200, fm: .12, fr: 6 }); os({ type: 'square', a: a * 2.02, b: b * 2.02, d: .15, v: v * .2, at: .03, lp: 2600 }); nz({ d: .035, a: 3800, b: 2500, v: v * 1.4, del: .15 }); },
  plate(k = 0) { const f = rnd(300, 420) * (1 - k * .45); clang(f, .22 + k * .3, .1 + k * .1, { wet: .4 }); nz({ d: .05, a: 2400, b: 900, v: .35, dr: 3, wet: .3 }); os({ a: 120, b: 48, d: .14, v: .35 + k * .4, dr: 2 }); nz({ d: .14, a: 5600, b: 3200, v: .06, type: 'highpass', del: .05 }); },
  suitUp() { [0, .13, .24, .33, .47].forEach((d, i) => { clang(250 + i * 45, .25, .08, { del: d }); nz({ d: .05, a: 2600, b: 1000, v: .3, dr: 3, del: d }); }); os({ a: 60, b: 480, d: 1.3, v: .14, at: .7, fm: .4, del: .45 }); os({ type: 'sawtooth', a: 90, b: 720, d: 1.3, v: .035, at: .7, del: .45, lp: 2000 }); },
  reactor() { os({ a: 48, b: 220, d: 1.8, v: .3, at: 1.2, fm: .5 }); [440, 660, 880, 1320].forEach((f, i) => os({ a: f, d: 1.6, v: .035, del: .9 + i * .06, wet: .6 })); os({ a: 90, b: 40, d: .6, v: .6, del: 1.1, dr: 2 }); },

  /* ---------- helmet display ---------- */
  scan() { os({ a: 380, b: 2100, d: .5, v: .09, at: .1, wet: .5 }); for (let i = 0; i < 5; i++) os({ a: 1900 - i * 160, d: .05, v: .05, del: .25 + i * .07, wet: .5 }); nz({ d: .9, a: 700, b: 3800, v: .09, q: 5, at: .3, wet: .5 }); },
  found() { [523, 784, 1046, 1568].forEach((f, i) => { os({ a: f, d: 1.1, v: .1, del: i * .09, wet: .5 }); os({ type: 'triangle', a: f * 2.005, d: .5, v: .025, del: i * .09, wet: .5 }); }); },
  pick() { os({ a: 1180, b: 1760, d: .1, v: .09 }); os({ a: 2360, d: .14, v: .035, del: .05 }); }, ui() { os({ a: 1250, d: .035, v: .07, at: .001, wet: .05 }); nz({ d: .02, a: 4200, b: 3000, v: .08, wet: 0 }); },
  warn() { for (const e of [0, .13]) { os({ type: 'square', a: 880, d: .09, v: .04, del: e, lp: 3000 }); os({ type: 'square', a: 662, d: .09, v: .04, del: e, lp: 3000 }); } },
  gate(i) { const f = 523 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + (i / 5 | 0) * .5); os({ a: f, d: .5, v: .15, wet: .4 }); os({ a: f * 2.01, d: .25, v: .05, wet: .4 }); nz({ d: .3, a: 900, b: 3800, v: .16, at: .05 }); },
  mission() { [[98, 0], [147, .12], [196, .24]].forEach(([f, d]) => { os({ type: 'sawtooth', a: f, d: .9, v: .09, del: d, dr: 2, lp: 1500, wet: .5 }); os({ a: f / 2, d: .9, v: .25, del: d }); }); },
  horn() { const f = rnd(330, 430), p = rnd(-.8, .8); for (const k of [1, 1.26]) os({ type: 'sawtooth', a: f * k, d: rnd(.25, .5), v: .022, lp: 1500, wet: .4, p, at: .02 }); },

  /* ---------- score: slow and open on patrol, distorted guitar and drums the moment there is a fight ---------- */
  music(dt, heat) {
    if (!C) return; const hot = heat > .3; muT -= dt; if (cur && hot !== wasHot) { cur.gain.cancelScheduledValues(C.currentTime); cur.gain.setTargetAtTime(0, C.currentTime, hot ? .06 : .6); L.cab?.disconnect(); muT = 0; } if (muT > 0) return; wasHot = hot;
    const t = C.currentTime + .03, S = 60 / 128 / 2; cur = gain(1, mus); L.cab.disconnect(); L.cab.connect(cur); const n = bar++;
    if (!hot) { muT = 8; const ch = [[82.4, 123.5, 196, 246.9, 370], [65.4, 130.8, 196, 246.9, 329.6], [98, 146.8, 220, 293.7, 392], [73.4, 146.8, 220, 277.2, 370]][n % 4];
      ch.forEach((f, i) => { const o = C.createOscillator(), o2 = C.createOscillator(), g = gain(0, pan((i % 2 ? 1 : -1) * .5, cur)), fl = filt('lowpass', 260, .6, g); o.type = o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f; o2.detune.value = 9; fl.frequency.setValueAtTime(240, t); fl.frequency.linearRampToValueAtTime(900, t + 4.5); fl.frequency.linearRampToValueAtTime(220, t + 10); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.017, t + 2.8); g.gain.linearRampToValueAtTime(0, t + 10.4); o.connect(fl); o2.connect(fl); o.start(t); o2.start(t); o.stop(t + 10.5); o2.stop(t + 10.5); }); seq.o('sine', ch[0] / 2, ch[0] / 2, 7, .12, t, 1.5); for (let k = 0; k < 8; k++) if (Math.random() < .45) seq.o('sine', ch[2 + k % 3] * 2, ch[2 + k % 3] * 2, 1.8, .018, t + k + rnd(0, .2)); return; }
    muT = S * 32; const v = clamp(heat, .4, 1), R = [82.4, 82.4, 98, 73.4], big = n % 4 === 3;
    for (let k = 0; k < 32; k++) { const at = t + k * S, r = R[k >> 3], s = k % 8, hit = [1, 0, 1, 1, 0, 1, 1, 0][s]; if (hit) guitar(r, at, s === 0 ? S * 1.8 : S * .72, s === 0 ? .3 : .2); if (s === 6 && big) guitar(r * 1.189, at, S * 1.8, .28); seq.o('triangle', r / 2, r / 2, S * .95, .2 * v, at);
      if (s === 0 || s === 3 || s === 5 && k > 15) { seq.o('sine', 170, 42, .24, .62 * v, at, .002); seq.n('highpass', 3000, .015, .22 * v, at); } if (s === 4) { seq.n('bandpass', 1900, .2, .36 * v, at, .5); seq.o('triangle', 210, 150, .12, .22 * v, at); } seq.n('highpass', 8200, s % 2 ? .035 : .07, (s % 2 ? .05 : .085) * v, at); if (k === 0) seq.n('highpass', 5200, 1.3, .15 * v, at); if (big && k > 27) seq.o('triangle', 190 - (k - 28) * 28, 90, .2, .32 * v, at); }
  }
};
/* The mix: weapons and armour sit in front of the engines, explosions on top of everything. */
for (const [n, k] of Object.entries({ repulsor: 2.3, gat: 2.4, missile: 1.7, kick: 2, dodge: 2, brake: 2, cut: 2, hit: 4, servo: 3, step: 2, plate: 2.2, hurt: 2, crash: 1.6, glass: 2.4, kill: 1.8, warn: 1.8, pick: 2, ui: 3, scan: 1.4, horn: 2, plasma: .9, reactor: .7, mission: .6, splash: 1.2 })) { const f = Snd[n]; Snd[n] = function (...a) { const o = A; A = o * k; f.apply(this, a); A = o; }; }
