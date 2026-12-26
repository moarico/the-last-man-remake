// The fight for the city: attacks that keep getting harder, tech to carry home, and things to do between them.
import { T, V, G, Snd, TOUCH, clamp, lerp, rnd, sstep, terrain, ground, scene, air, camera, LAB } from './core.js';
import { P, S, look, banner, say, jarvis, queue } from './state.js';
import { HELI, HOSP, CORES, ROOFS, PAD, CACHES, HWZ, highY } from './city.js';
import { floorAt } from './space.js';
import * as W from './foes.js';
import * as F from './fx.js';
import * as Life from './life.js';
import * as Tech from './tech.js';
import { strike, setDown } from './wreck.js';
import { LOTS } from './city.js';

const a = V(), b = V(), BLUE = '#7fd4ff', GOLD = '#ffc24a', RED = '#ff5a3c', GREEN = '#8ff0b0';
export const M = { cur: null, obj: '', name: '', clock: 0, marks: [], near: null, city: 100, mult: 1, raid: null, rest: 7, onSave() {}, onBoss() {}, onFall() {}, give(n, why) { n = Math.round(n); Tech.st.bag += n; F.pop?.(why, n); }, giveRep(n, why) { M.give(n / 5, why); } };

/* ---------- gates: glowing rings to fly through ---------- */
const gm = c => air(new T.MeshBasicMaterial({ color: new T.Color(...c) })), gNext = gm([1.2, 4.2, 7]), gLater = gm([.25, .7, 1.1]), ringG = new T.TorusGeometry(9, .32, 8, 48), gates = Array.from({ length: 18 }, () => { const m = new T.Mesh(ringG, gLater); m.visible = false; scene.add(m); return m; });
class Gates {
  constructor(list, R = 9) { this.l = list; this.i = 0; this.R = R; list.forEach((p, i) => { const m = gates[i], n = list[i + 1] || list[i - 1]; m.position.copy(p); m.lookAt(i < list.length - 1 ? n : a.copy(p).multiplyScalar(2).sub(n)); m.scale.setScalar(R / 9); }); this.prev = P.p.clone(); }
  step(t) { gates.forEach((m, i) => { m.visible = i < this.l.length && i >= this.i && i < this.i + 4; m.material = i === this.i ? gNext : gLater; if (i === this.i) m.scale.setScalar(this.R / 9 * (1 + Math.sin(t * 5) * .03)); }); const p = this.l[this.i]; if (!p) return true; a.copy(P.p).setY(P.p.y + 1); const d = W.segD(this.prev, a, p); this.prev.copy(a); if (d < this.R) { this.i++; Snd.gate(this.i); F.emit(F.RING, p, F.ZERO, .5, this.R, this.R * 2.2, [1.4, 4, 6]); P.en = Math.min(P.maxEn, P.en + 9); if (this.i >= this.l.length) { this.end(); return true; } } return false; }
  get at() { return this.l[this.i]; } end() { gates.forEach(m => m.visible = false); }
}
/* ---------- people who need carrying ---------- */
const people = []; function stranded(p, y = 0) { const q = Life.person(p.x, p.y, p.z); const e = { g: q, p: p.clone(), st: 0, fire: y, ph: rnd(0, 6) }; people.push(e); return e; }
function peopleStep(dt, t) { for (const e of people) { if (e.st === 0) { e.g.rotation.y = Math.atan2(P.p.x - e.p.x, P.p.z - e.p.z) + Math.PI; e.g.gait.setXY(0, Math.sin(t * 7 + e.ph) * .8, 3.2); e.g.gait.needsUpdate = true; F.quad(F.STREAK, e.p.x, e.p.y + 14, e.p.z, .7, .5, 2.4, 1.1, .45, 0, 0, 24, 0); if (e.fire && Math.random() < dt * 16) F.emit(Math.random() < .5 ? F.FIRE : F.SMOKE, a.set(e.p.x + rnd(-6, 6), e.p.y + .5, e.p.z + rnd(4, 8)), b.set(1, rnd(3, 6), 0), rnd(.7, 1.6), .8, 3.2, Math.random() < .5 ? [2.6, 1.1, .3] : [.2, .19, .18], .8);
      if (!P.carry && !P.car && P.dead <= 0 && P.p.distanceTo(e.p) < 3.6 && P.spd < 32) { P.carry = e; e.st = 1; Snd.pick(); say('Got them. Easy on the throttle: get to the hospital pad.'); } }
    else if (e.st === 1) { if (P.dead > 0) { e.st = 0; P.carry = null; e.g.position.copy(e.p); e.g.rotation.set(0, 0, 0); continue; } const s = Math.sin(P.yaw), c = Math.cos(P.yaw); e.g.position.set(P.p.x - s * .5 + c * .85, P.p.y + 1.22, P.p.z - c * .5 - s * .85); e.g.rotation.set(0, P.yaw, 1.5, 'YXZ'); e.g.gait.setXY(0, .5 + Math.sin(t * 3) * .1, 1); e.g.gait.needsUpdate = true;
      if (Math.hypot(P.p.x - HOSP.x, P.p.z - HOSP.z) < 9 && P.p.y - HOSP.y < 2.5) { e.st = 2; P.carry = null; e.g.position.set(HOSP.x + rnd(-5, 5), HOSP.y, HOSP.z + rnd(-5, 5)); e.g.rotation.set(0, P.yaw + Math.PI, 0); e.g.gait.setXY(0, 0, 0); e.g.gait.needsUpdate = true; S.rescued++; Snd.found(); M.give(40, 'Rescue'); setTimeout(() => clearP(e), 9000); } } } }
function clearP(e) { const i = people.indexOf(e); if (i >= 0) people.splice(i, 1); if (P.carry === e) P.carry = null; scene.remove(e.g); }
const wave = (list, x, z, y) => list.map((k, i) => { const q = i / list.length * 6.28, d = k === 'heavy' ? 14 : 11 + i % 3 * 5, X = x + Math.cos(q) * d, Z = z + Math.sin(q) * d; const f = W.spawn(k, X, Z, k === 'stalker' || k === 'heavy' ? { y: 20 } : { fly: (y ?? ground(x, z)) + rnd(9, 20) }); f.home.y = y ?? ground(x, z); f.alert = 25; f.tag = 1; return f; });
const alive = l => l.filter(f => !f.dead), cen = l => { b.set(0, 0, 0); l.forEach(f => b.add(f.p)); return b.divideScalar(l.length || 1).clone(); };
const foesM = l => alive(l).slice(0, 6).map(f => ({ p: f.p, col: RED, label: '', small: 1 }));

/* ---------- races and landings ---------- */
const g = (x, y, z) => V(x, y, z), up = (x, z, h) => V(x, Math.max(terrain(x, z), terrain(x + 14, z), terrain(x, z + 14), terrain(x - 14, z), terrain(x, z - 14)) + h, z);
export const RACES = [
  { n: 'Downtown slalom', gold: 34, l: () => [g(39, 60, 195), g(39, 34, 117), g(39, 28, 39), g(39, 28, -39), g(-39, 40, -39), g(-117, 30, -39), g(-117, 30, -117), g(-39, 44, -117), g(39, 58, -117), g(117, 38, -117), g(117, 30, -39), g(117, 40, 39), g(39, 64, 39), g(39, 40, 117)] },
  { n: 'Bridge threader', gold: 30, l: () => [g(39, 32, 310), g(-20, 18, 380), g(-85, 9, 430), g(-117, 10, 540), g(-160, 30, 620), g(-117, 91, 770), g(-60, 80, 700), g(-90, 50, 600), g(-117, 65, 470), g(-60, 40, 390), g(39, 32, 310)] },
  { n: 'Waterfall run', gold: 40, l: () => [g(-117, 60, -360), g(-170, 16, -482), g(-170, 80, -540), up(-250, -720, 26), up(-330, -800, 26), up(-230, -880, 28), up(-90, -860, 28), up(40, -760, 26), up(120, -640, 26), up(60, -530, 26), g(-60, 45, -440), g(-117, 60, -360)] },
  { n: 'Neon mile', gold: 26, l: () => [g(-195, 26, 195), g(-195, 24, 117), g(-195, 24, 39), g(-273, 30, 39), g(-351, 24, 39), g(-351, 24, -39), g(-273, 44, -39), g(-195, 24, -39), g(-195, 24, 39), g(-195, 32, 117), g(-117, 40, 117)] }
];
const race = i => ({ race: i, n: RACES[i].n, start(m) { m.g = new Gates(RACES[i].l(), 9.5); m.t = 0; m.cd = 3; P.v.set(0, 0, 0); a.copy(m.g.l[1]).sub(m.g.l[0]); P.p.copy(m.g.l[0]).addScaledVector(a.normalize(), -34); P.ground = false; P.yaw = Math.atan2(-a.x, -a.z); P.pitch = 0; }, step(m, dt, t) { if (m.cd > 0) { const c = Math.ceil(m.cd); m.cd -= dt; P.v.set(0, 0, 0); if (Math.ceil(m.cd) !== c) { Snd.gate(m.cd <= 0 ? 8 : 1); banner(m.cd <= 0 ? 'Go' : String(Math.ceil(m.cd)), 700); } if (m.cd <= 0) m.g.prev.copy(P.p); M.obj = 'Get ready'; M.marks = [{ p: m.g.at, label: '', col: BLUE }]; return; } m.t += dt; M.clock = m.t; M.obj = `${RACES[i].n}  ${m.g.i} / ${m.g.l.length}`; M.marks = m.g.at ? [{ p: m.g.at, label: '', col: BLUE }] : []; if (m.g.step(t)) { const B = S.best[i], G0 = RACES[i].gold, md = m.t <= G0 ? 'Gold' : m.t <= G0 * 1.3 ? 'Silver' : m.t <= G0 * 1.7 ? 'Bronze' : 'Finished'; if (!B || m.t < B) S.best[i] = +m.t.toFixed(2); banner(`${md}: ${m.t.toFixed(2)} s`, 3200, B && B <= m.t ? `Best is ${B.toFixed(2)} s` : 'New best time'); m.rep = md === 'Gold' ? 400 : md === 'Silver' ? 250 : 150; return true; } if (m.t > 180) return 'Race over.'; }, end(m) { m.g.end(); }, quiet: 1 });
let pads6 = null; export const landPads = () => pads6 ||= (() => { const l = HELI.filter(p => p.y > 30), o = []; for (let i = 0; i < 6 && l.length; i++) o.push(l[Math.floor(l.length * (i + .5) / 6)]); return o; })();
export function landed(speed) { landPads().forEach((p, i) => { const d = Math.hypot(P.p.x - p.x, P.p.z - p.z); if (d > 7.5 || Math.abs(P.p.y - p.y) > 2) return; const q = Math.round(100 - d * 9), hero = speed > 34; if (S.t - (S.lt || -9) < 2) return; S.lt = S.t; if (q >= 70 && hero && !S.landed.includes(i)) { S.landed.push(i); banner(`Perfect landing ${S.landed.length} / 6`, 2600, `${q}% on target`); M.give(50, 'Perfect landing'); if (S.landed.length === 6) { P.speed += .1; jarvis('Six perfect landings. I have trimmed the thrusters: top speed is up ten percent.'); } } else if (!S.landed.includes(i)) say(hero ? `${q}% on target. Seventy or better counts.` : 'Come in faster: dive onto the pad for it to count.', 2400); }); }

/* ---------- attacks ---------- */
const SITES = [['Downtown', 117, 117], ['the park', -39, 39], ['the business district', 39, -117], ['the neon quarter', -273, 39], ['the east side', 273, 39], ['the waterfront', 39, 235], ['the old town', -117, -273], ['the hospital', HOSP.x, HOSP.z], ['the tower', 78, 0], ['the north blocks', 117, -273]];
/* What comes at each threat level. Points buy machines; new kinds join as it climbs. */
function roster(w, k) { let pts = 5 + w * 2.6 + k * (1.5 + w * .5); const o = [], can = [['drone', 1, 1], ['stalker', 2, 1], ['bomber', 3, 1], ['raptor', 2.4, 2], ['heavy', 8, 3]].filter(q => w >= q[2]); if (w >= 1 && k === 1) { o.push('bomber'); pts -= 3; } if (w >= 3 && k === 2) { o.push('heavy'); pts -= 8; } while (pts > 1 && o.length < 14) { const q = can[Math.random() * can.length | 0]; if (q[1] <= pts && !(q[0] === 'bomber' && o.filter(x => x === 'bomber').length > 1 + w / 4) && !(q[0] === 'heavy' && o.filter(x => x === 'heavy').length > w / 4)) { o.push(q[0]); pts -= q[1]; } else pts -= .35; } return o; }
const toughen = (l, w) => l.forEach(f => { const q = 1 + (w - 1) * .11; f.hp *= q; f.max *= q; f.hard = 1 + (w - 1) * .05; f.raid = 1; });
function drop(m) { const l = wave(roster(Tech.st.wave, m.k), m.x, m.z, 8); toughen(l, Tech.st.wave); for (const f of l) if (f.kind !== 'stalker' && f.kind !== 'heavy') { f.p.y += 90; f.v.y = -30; } else { f.fall = 120; } m.l.push(...l); Snd.warn(); }
export function startRaid(site) {
  const w = Tech.st.wave, boss = w % 5 === 0, l = SITES.filter(s => { const d = Math.hypot(s[1] - P.p.x, s[2] - P.p.z); return d > 90 && d < 420; }), s = site || l[Math.random() * l.length | 0] || SITES[0]; const m = M.raid = { n: s[0], x: s[1], z: s[2], k: 0, l: [], waves: boss ? 1 : Math.min(4, 2 + (w / 4 | 0)), boss, t: 0, on: 0, base: 0 };
  if (boss) { m.x = 40; m.z = 345; m.n = 'the bay'; M.onBoss(1 + (w / 5 - 1) * .5); banner('The Warden', 4000, 'It is coming out of the bay'); } else { drop(m); banner(`Attack on ${s[0]}`, 3000, `Threat level ${w}`); say(w === 1 ? 'Machines over the city. Knock them down before they wreck it.' : ['They are back, and they brought friends.', 'New contacts. Heavier this time.', 'Here they come again.', 'Contacts dropping in fast.'][w % 4]); }
}
function cleared(m) { const w = Tech.st.wave, n = (m.boss ? 260 : 30 + w * 12) * (.5 + M.city / 200); M.give(n * M.mult, 'City defended'); banner(m.boss ? 'The Warden is down' : 'City defended', 3400, `Threat level ${w + 1} is next`); Snd.found(); if (w >= Tech.st.best) Tech.st.best = w; Tech.st.wave = w + 1; M.raid = null; M.rest = 16; M.mult = Math.min(3, M.mult + .25); M.city = Math.min(100, M.city + 25); if (M.mult > 1 && Tech.st.bag > 40) jarvis(w === 1 ? 'Take that tech home to keep it, or stay out. Everything is worth more the longer you do.' : `${Tech.st.bag} tech on board. It is only yours once it is home.`); M.onSave(); }
export function hitCity(n) { if (!M.raid || M.raid.done) return; M.city = Math.max(0, M.city - n); if (M.city < 35 && !M.warned) { M.warned = 1; Snd.warn(); say('The city cannot take much more of this.'); } if (M.city > 50) M.warned = 0; if (M.city <= 0) { M.raid.done = 1; banner('The city fell', 3600, 'Regroup at the lair'); endRaid(); M.city = 60; Tech.st.wave = Math.max(1, Tech.st.wave - 1); M.onFall(); } }
export function endRaid() { const m = M.raid; if (m) for (const f of m.l) if (!f.dead) W.removeFoe(f); if (W.war.warden) { W.removeFoe(W.war.warden); W.war.warden = null; } M.raid = null; M.rest = 9; }
function raidStep(dt) {
  const m = M.raid; if (!m) { M.rest -= dt; M.name = 'All clear'; M.obj = M.rest > 0 && Tech.st.bag > 0 ? 'Fly home to bank your tech, or wait for the next attack' : 'Watch the sky'; if (Tech.st.bag > 0) M.marks.push({ p: PAD, label: 'Lair', col: GREEN }); if (M.rest < 0 && !M.cur && !P.carry) startRaid(); return; }
  m.t += dt; if (m.boss) { M.name = 'The Warden'; M.obj = 'Bring it down'; if (m.t > 6 && !W.war.warden) cleared(m); else if (m.t > 14) hitCity(dt * .2); return; }
  const l = alive(m.l); M.name = `Attack on ${m.n}`; M.obj = `${l.length} ${l.length === 1 ? 'machine' : 'machines'} left` + (m.waves > 1 ? `, wave ${m.k + 1} of ${m.waves}` : ''); const far = Math.hypot(P.p.x - m.x, P.p.z - m.z) > 150; if (far) M.marks.push({ p: a.set(m.x, 40, m.z).clone(), label: 'Attack', col: RED }); else M.marks.push(...foesM(m.l)); if (far) F.quad(F.STREAK, m.x, 120, m.z, 1.6, 5, .9, .4, .4, 0, 0, 240, 0);
  if (l.length <= (m.k + 1 < m.waves ? 1 : 0)) { if (m.k + 1 < m.waves) { m.k++; m.x += rnd(-40, 40); m.z += rnd(-40, 40); drop(m); banner(m.k + 1 === m.waves ? 'Last wave' : 'More incoming', 1800); } else if (!l.length) cleared(m); }
}
W.war.prey = p => { const m = M.raid; const l = LOTS.filter(q => !q.gone && q.top > 26 && Math.hypot(q.x, q.z) > 60 && (m ? Math.hypot(q.x - m.x, q.z - m.z) : Math.hypot(q.x - p.x, q.z - p.z)) < 95); const hurt = l.filter(q => q.hits > 0); return hurt.length && Math.random() < .7 ? hurt[Math.random() * hurt.length | 0] : l[Math.random() * l.length | 0] || null; };
W.war.onBomb = (p, k = 1) => { strike(p, 1.5 * k + .5); hitCity(5 * k); };
W.war.onSiege = (f, g) => { a.copy(f.p).setY(f.p.y + 3); const s = Math.sign(g.x - f.p.x) || 1; for (let i = 0; i < 3; i++) W.rocket(a, b.set(rnd(-6, 6), 26, rnd(-6, 6)), null, 13, true, { at: V(g.x - s * g.w * .46 + rnd(-2, 2), clamp(rnd(14, 34), 10, g.top - 6), g.z + rnd(-6, 6)), l: 9 }); Snd.missile(); };
setDown(l => { hitCity(14); banner('Building down', 2400); if (Math.hypot(P.p.x - l.x, P.p.z - l.z) < 90) say('It is coming down. Get clear.'); });
/* ---------- director ---------- */
function begin(d) { M.cur = { d, m: {} }; M.name = d.n; M.clock = 0; queue.length = 0; Snd.mission(); d.start(M.cur.m); }
function finish(r) { const c = M.cur; c.d.end(c.m); M.cur = null; M.clock = 0; if (r === true) { Snd.found(); M.give((c.m.rep || 150) / 5, c.d.n); } else banner('Race over', 2200, r); M.rest = Math.max(M.rest, 8); M.onSave(); }
export function abort() { if (M.cur) finish('You can try again whenever you like.'); }
export function playerDied() { P.carry = null; if (M.cur) finish('The suit went down.'); endRaid(); M.mult = 1; }
export function interact() { if (M.near && !M.cur && !M.raid) { begin(M.near); M.near = null; return true; } return false; }
let resc = null, resT = 50;
function rescue(dt) { if (resc) { if (resc.st === 2) { resc = null; resT = rnd(60, 100); return; } M.marks.push(P.carry ? { p: HOSP, label: 'Hospital', col: GREEN } : { p: resc.p, label: 'Help', col: GREEN, small: 1 }); return; } if ((resT -= dt) > 0) return; const l = ROOFS.filter(r => r.y > 30 && r.distanceTo(P.p) < 380 && r.distanceTo(HOSP) > 60); if (l.length) { resc = stranded(l[Math.random() * l.length | 0], 1); say('Someone is stuck on a burning roof. I have marked them.'); } }
export function stepMissions(dt, t) {
  peopleStep(dt, t); M.near = null; M.marks = []; if (M.cur) { const r = M.cur.d.step(M.cur.m, dt, t); if (r) finish(r); return; } raidStep(dt); rescue(dt); if (M.raid) return;
  RACES.forEach((q, i) => { q.p ||= q.l()[0]; const d = P.p.distanceTo(q.p); if (d < 420) { F.quad(F.RING, q.p.x, q.p.y, q.p.z, 7 + Math.sin(t * 3) * .4, .8, 2.6, 4.4, .8); M.marks.push({ p: q.p, label: d < 160 ? q.n : '', col: BLUE, small: 1, sub: S.best[i] ? S.best[i].toFixed(2) + ' s' : '' }); } if (d < 16) { M.near = race(i); M.near.label = q.n; } });
  landPads().forEach((p, i) => { if (S.landed.includes(i)) return; const d = P.p.distanceTo(p); if (d < 260) { F.quad(F.FLAT, p.x, p.y + .1, p.z, 6 + Math.sin(t * 3 + i) * .5, .8, 2.6, 4.4, .7); if (d < 140 && !P.ground) M.marks.push({ p, label: 'Landing', col: BLUE, small: 1 }); } });
}
