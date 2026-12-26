// What you bring home and what you spend it on: suits, upgrades and the running score.
import { P, S } from './state.js';
import { suit, VARIANTS, wear } from './suit.js';
export const st = { tech: 0, bag: 0, wave: 1, best: 0, own: Object.fromEntries(VARIANTS.map(v => [v.id, 1])), suit: 'mk7', up: { hp: 0, dmg: 0, en: 0, spd: 0, msl: 0 } };
export const UPS = [['hp', 'Armour plating', '15% more armour'], ['dmg', 'Repulsor output', '14% more damage'], ['en', 'Arc reactor', '15% more power'], ['spd', 'Thrusters', '5% more speed'], ['msl', 'Missile racks', '2 more missiles a volley']];
export const MAX = 5, cost = k => Math.round(50 * Math.pow(1.75, st.up[k]) / 10) * 10;
let cur = { hp: 1, dmg: 1, spd: 1, en: 1, msl: 0 }, saver = () => { }; export const onSave = f => saver = f; export const save = () => saver();
/* Suit and upgrades multiply what the hidden caches gave you, so nothing found earlier is lost. */
export function apply() { const v = suit.v || VARIANTS[0], u = st.up, n = { hp: v.hp * (1 + .15 * u.hp), dmg: v.dmg * (1 + .14 * u.dmg), spd: v.spd * (1 + .05 * u.spd), en: v.en * (1 + .15 * u.en), msl: v.msl + 2 * u.msl }; P.maxHp = Math.round(P.maxHp / cur.hp * n.hp); P.maxEn = Math.round(P.maxEn / cur.en * n.en); P.dmg *= n.dmg / cur.dmg; P.speed *= n.spd / cur.spd; P.msl += n.msl - cur.msl; P.hp = P.maxHp; P.en = P.maxEn; P.slam = v.slam || 1; P.stealth = v.stealth || 1; cur = n; }
export function buy(k) { const c = cost(k); if (st.up[k] >= MAX || st.tech < c) return false; st.tech -= c; st.up[k]++; apply(); save(); return true; }
export function load(d) { if (d) { Object.assign(st, d, { bag: 0, own: { ...st.own, ...d.own }, up: { ...st.up, ...d.up } }); } wear(VARIANTS.find(v => v.id === st.suit) || VARIANTS[0]); apply(); }
export const bank = () => { const n = st.bag; st.tech += n; st.bag = 0; save(); return n; };
void S;
