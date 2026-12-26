// State shared by the game, the missions and the HUD.
import { V, $ } from './core.js';
import { PAD } from './city.js';
export const P = { p: PAD.clone(), v: V(), yaw: 2.35, pitch: -.04, hp: 200, maxHp: 200, en: 100, maxEn: 100, ground: true, water: false, car: null, kick: 0, kickCd: 0, land: 0, inv: 0, boost: 0, mach: 0, roll: 0, rollD: 1, rollCd: 0, carry: null, hurtT: 9, mslCd: 0, bombCd: 0, scanCd: 0, scanT: 0, beam: 0, weapon: 1, dmg: 1, msl: 6, speed: 1, fireT: 0, hand: 0, dead: 0, spd: 0, big: false, hk: 0, hkMax: 600, hkCd: 0, hkT: 0, thru: null };
export const S = { mode: 'menu', t: 0, found: Array(8).fill(false), kills: 0, time: 0, known: -1, won: false, photo: false, hurt: 0, hitM: 0, killM: 0, combo: 0, comboT: 0, intro: 0, story: 0, rep: 0, rescued: 0, best: {}, landed: [] };
export const inp = { x: 0, z: 0, up: false, down: false, sprint: false, fire: false, beam: false }, look = V(), right = V(), aimP = V();
export const lock = { target: null, list: [] };
let bT, sT; export const banner = (t, ms = 2400, sub = '') => { const e = $('banner'); e.textContent = t; if (sub) { const q = document.createElement('small'); q.textContent = sub; e.append(q); } e.style.opacity = 1; clearTimeout(bT); bT = setTimeout(() => e.style.opacity = 0, ms); };
export const say = (t, ms) => { const e = $('sub'); e.textContent = t; e.style.opacity = t ? 1 : 0; clearTimeout(sT); sT = setTimeout(() => e.style.opacity = 0, ms || 2600 + t.length * 45); };
export const queue = []; let qT = 1; export const jarvis = (...l) => { queue.push(...l); }; export const talk = dt => { qT -= dt; if (qT <= 0 && queue.length) { const l = queue.shift(); say(l); qT = 2.2 + l.length * .045; } };

/* The button to name in a prompt: whichever thing you last touched. */
export const press = w => (matchMedia('(pointer:coarse)').matches && !S.pad ? 'Tap Use to ' : S.pad ? 'Press Y to ' : 'Press Q to ') + w;
