// The machines: drones, stalkers, raptors, heavies and the Warden, plus every projectile in the air.
import { T, V, rnd, clamp, lerp, damp, sstep, ground, scene, std, air, Snd, CITY, angDiff } from './core.js';
import { Geo, ray, near, floorAt } from './space.js';
import * as F from './fx.js';

/* Machine armour: every plate has chamfered edges, panel seams, bolts, chipped paint and soot. */
class Arm extends Geo {
  box(x, y, z, w, h, d, col, kind = 0, seed = 0, rot = null) {
    const c = Math.min(w, h, d) * .24, X = w / 2, Z = d / 2, P = (a, b, e) => { if (!rot) return [x + a, y + b, z + e]; const v = V(a, b, e).applyMatrix4(rot); return [x + v.x, y + v.y, z + v.z]; };
    const ring = (yy, i) => { const A = X - i, B = Z - i; return [[A, B - c], [A - c, B], [c - A, B], [-A, B - c], [-A, c - B], [c - A, -B], [A - c, -B], [A, c - B]].map(q => P(q[0], yy, q[1])); }, L = [col, 0];
    this.skin([ring(0, c * .8), ring(c, 0), ring(h - c, 0), ring(h, c * .8)], () => L, { a: L, b: L, crease: .82, flip: true });
  }
  cyl(x, y, z, r0, r1, h, seg, col, cap = true) {
    const n = Math.max(12, seg * 2), b = Math.min(h * .2, Math.max(r0, r1) * .14), ring = (yy, r) => Array.from({ length: n }, (_, k) => { const a = -k / n * 6.2832; return [x + Math.sin(a) * r, y + yy, z + Math.cos(a) * r]; }), L = [col, 0];
    this.skin([ring(0, Math.max(r0 - b, .01)), ring(b, r0), ring(h - b, r1), ring(h, Math.max(r1 - b, .01))], () => L, { a: L, b: L, crease: .8, flip: true });
  }
}
const shell = std({ vertexColors: true, metalness: .75, roughness: .42 }, s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp,vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position; vOn=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nvarying vec3 vOp,vOn; float aR;')
    .replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 an=abs(vOn); vec2 q=an.y>an.x&&an.y>an.z?vOp.xz:an.x>an.z?vOp.zy:vOp.xy; float fw=length(fwidth(q)), nr=1.-smoothstep(.02,.09,fw); vec2 g=q/vec2(.62,.44); g.x+=.5*step(.5,fract(floor(g.y)*.5)); vec2 e=(.5-abs(fract(g)-.5))*vec2(.62,.44); float ed=min(e.x,e.y), sm=smoothstep(.016+fw,.004,ed)*nr; float n=texture2D(uNoise,q*.37+.2).g, m=texture2D(uNoise,q*1.9).b; float bolt=smoothstep(.022+fw*.5,.014,length(e-.05))*nr;
      float chip=smoothstep(.60,.68,n*.75+m*.35+.1*smoothstep(.05,.0,ed)); diffuseColor.rgb*=.78+.4*texture2D(uNoise,floor(g)*.13).g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.32,.31),chip*.75*nr); diffuseColor.rgb*=(1.-.72*sm)*(1.-.35*smoothstep(.45,.75,n)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4),bolt*.8); aR=mix(.36,.62,n)-.12*chip+.25*sm; }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=aR;');
}, 'machine'); shell.defines = { ...shell.defines, RIM: '.8' }; const eyeM = air(new T.MeshBasicMaterial({ color: new T.Color(9, .9, .25) })), coreM = air(new T.MeshBasicMaterial({ color: new T.Color(8, 2.2, .5) }));
const D = [.11, .115, .125], M = [.26, .27, .28], O = [.46, .19, .06], K = [.04, .04, .045];
const mesh = (g, m = shell) => { const q = new T.Mesh(g instanceof Geo ? g.build() : g, m); q.castShadow = true; return q; };
const ball = (r, m = eyeM) => new T.Mesh(new T.SphereGeometry(r, 14, 10), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
/* Models face -z so they share the player's yaw convention. */
const MAKE = {
  drone() { const g = new T.Group(), b = new Arm(); b.cyl(0, -.45, 0, .55, .95, .4, 10, M); b.cyl(0, -.05, 0, .95, .5, .42, 10, D); b.box(0, -.75, -.4, .3, .35, 1.1, K); b.box(0, .3, .5, .16, .55, .6, O); const rot = [];
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { b.rod([x * .6, 0, z * .6], [x * 1.55, .15, z * 1.55], .16, M); b.cyl(x * 1.6, .08, z * 1.6, .16, .16, .3, 8, O); const r = new Geo(); r.box(0, 0, 0, 1.6, .03, .13, K); r.box(0, 0, 0, .13, .03, 1.6, K); rot.push(at(mesh(r), x * 1.6, .4, z * 1.6)); }
    g.add(mesh(b), at(ball(.24), 0, -.1, -.88), ...rot); return { g, rot }; },
  stalker() { const g = new T.Group(), b = new Arm(), tilt = new T.Matrix4().makeRotationX(.12); b.box(0, -.35, .1, 1.15, .6, 2.1, M, 0, 0, tilt); b.box(0, .2, .25, .8, .3, 1.5, O, 0, 0, tilt); b.box(0, -.15, -1.25, .62, .5, .8, D); b.box(-.45, .3, -.6, .16, .18, 1.5, K); b.box(.45, .3, -.6, .16, .18, 1.5, K); b.cyl(0, .5, .7, .22, .3, .35, 8, D); const legs = [];
    for (const [x, z] of [[1, -.75], [-1, -.75], [1, 1], [-1, 1]]) { const hip = at(new T.Group(), x * .55, 0, z), u = new Arm(), l = new Arm(); u.rod([0, 0, 0], [x * .95, .62, 0], .3, D); u.cyl(0, -.2, 0, .24, .24, .4, 8, O); const kn = at(new T.Group(), x * .95, .62, 0); l.rod([0, 0, 0], [x * .38, -2.0, 0], .19, M); l.rod([x * .06, .1, 0], [x * .22, -1, 0], .3, D); l.box(x * .38, -2.05, 0, .32, .14, .5, K); kn.add(mesh(l)); hip.add(mesh(u), kn); g.add(hip); legs.push({ hip, kn, x, ph: x * z > 0 ? 0 : Math.PI }); }
    g.add(mesh(b), at(ball(.17), 0, .12, -1.68)); return { g, legs }; },
  raptor() { const g = new T.Group(), b = new Arm(); b.box(0, -.25, -.4, .62, .5, 3.6, M); b.box(0, -.12, -2.5, .34, .28, 1, D); for (const s of [-1, 1]) { b.box(s * 1.5, -.05, .7, 2.6, .09, 1.2, D, 0, 0, new T.Matrix4().makeRotationY(-s * .42)); b.box(s * 2.75, -.18, 1.2, .12, .34, 1.7, O); b.box(s * .52, .15, 1.2, .1, .8, .8, O, 0, 0, new T.Matrix4().makeRotationZ(-s * .4)); b.cyl(s * .5, -.1, 1.2, .1, .1, .1, 6, K); b.box(s * .9, -.3, -.2, .16, .18, 1.5, K); }
    g.add(mesh(b), at(ball(.15), 0, .08, -2.98), at(ball(.24, coreM), 0, 0, 1.45)); return { g }; },
  bomber() { const g = new T.Group(), b = new Arm(), Y = q => new T.Matrix4().makeRotationY(q); b.prism(0, -.5, [[-1.5, 5.2], [1.5, 5.2], [2, -2], [.7, -6], [-.7, -6], [-2, -2]], -.8, 1.7, M, 0, 0, { top: .62 }); for (const s of [-1, 1]) { b.box(s * 5.4, -.1, 1.8, 9.4, .5, 3.4, D, 0, 0, Y(-s * .36)); b.box(s * 5.2, .1, 1.2, 8, .42, 1.2, O, 0, 0, Y(-s * .36)); b.box(s * 9.6, -.5, 3.6, .3, 1.7, 3, O); b.cyl(s * 3.6, -1, 1.2, .8, .8, 1, 12, K); b.box(s * 3.6, -.9, 2.2, 1.7, 1.2, 4.2, M); b.box(s * 1.2, -1.15, .4, .9, .5, 4.6, K); } b.box(0, .6, -2.6, 1.3, .7, 2.4, D); b.box(0, .9, 3.4, .3, 2.2, 2.4, O); for (let i = 0; i < 5; i++) b.box(0, -1.05, -2.6 + i * 1.3, 2.2, .2, .9, i % 2 ? K : O);
    g.add(mesh(b), at(ball(.34), 0, -.2, -6.2), at(ball(.6, coreM), 3.6, -.3, 4.4), at(ball(.6, coreM), -3.6, -.3, 4.4)); return { g }; },
  bomb() { const g = new T.Group(), b = new Arm(); b.cyl(0, -1.1, 0, .16, .5, .6, 14, O); b.cyl(0, -.5, 0, .5, .5, 1.1, 14, D); b.cyl(0, .6, 0, .5, .2, .8, 14, M); for (let i = 0; i < 4; i++) b.box(Math.sin(i * 1.571) * .42, 1, Math.cos(i * 1.571) * .42, i % 2 ? .7 : .06, .7, i % 2 ? .06 : .7, O); const e = at(ball(.17), 0, 1.45, 0); g.add(mesh(b), e); return { g, e }; },
  heavy() { const g = new T.Group(), b = new Arm(); b.box(0, 0, 0, 3, 1.5, 2.6, M); b.box(0, 1.4, .2, 2.4, .7, 2.1, D); b.box(0, .25, -1.4, 1.6, .8, .5, D); b.box(0, 1.9, .5, 1.1, .7, 1.1, O); b.cyl(0, -.6, 0, .9, 1.1, .7, 10, K);
    for (const s of [-1, 1]) { b.box(s * 2.1, .3, .1, 1.1, 1.2, 1.5, O); b.box(s * 2.2, .1, -1.6, .55, .55, 2.6, D); b.rod([s * 2.2, .38, -2.6], [s * 2.2, .38, -4], .26, K); b.box(s * 1.35, 2.1, .5, 1.1, .9, 1.4, D); for (let i = 0; i < 4; i++) b.cyl(s * 1.35 + (i % 2 - .5) * .5, 2.2 + (i >> 1) * .4, -.25, .12, .12, .1, 6, O); } const legs = [];
    for (const s of [-1, 1]) { const hip = at(new T.Group(), s * 1.15, -.4, 0), u = new Arm(), l = new Arm(); u.rod([0, 0, 0], [0, -1.7, -.9], .75, D); u.box(0, -.5, 0, .95, 1, 1.1, O); const kn = at(new T.Group(), 0, -1.7, -.9); l.rod([0, .2, 0], [0, -2.1, .8], .6, M); l.box(0, -2.5, .4, 1.3, .45, 2.1, K); l.box(0, -.4, -.2, .8, .8, .6, D); kn.add(mesh(l)); hip.add(mesh(u), kn); g.add(hip); legs.push({ hip, kn, x: s, ph: s > 0 ? 0 : Math.PI, big: 1 }); }
    g.add(mesh(b), at(ball(.32), 0, .7, -1.68)); return { g, legs }; },
  warden() { const g = new T.Group(), b = new Arm(); b.cyl(0, -7, 0, 2, 8, 5, 16, D); b.cyl(0, -2, 0, 8, 8.6, 4, 16, M); b.cyl(0, 2, 0, 8.6, 3.4, 5, 16, D); b.cyl(0, 7, 0, 1.2, .5, 9, 8, O); b.cyl(0, -13, 0, .4, 1.8, 6, 8, K);
    for (let i = 0; i < 8; i++) { const a = i * .785; b.box(Math.sin(a) * 8.7, -2.6, Math.cos(a) * 8.7, 1.5, 5.4, 1.5, O, 0, 0, new T.Matrix4().makeRotationY(a)); b.rod([Math.sin(a) * 7, -5, Math.cos(a) * 7], [Math.sin(a) * 10, -14, Math.cos(a) * 10], .8, D); } const rings = [];
    for (let k = 0; k < 2; k++) { const q = new Arm(), R = 14 + k * 5; for (let i = 0; i < 14; i++) if (i % 7 !== k) { const a = i / 14 * 6.2832; q.box(Math.sin(a) * R, -1.1, Math.cos(a) * R, R * .4, 2.2, .9, i % 3 ? M : O, 0, 0, new T.Matrix4().makeRotationY(a)); } const o = mesh(q); rings.push(o); g.add(o); }
    g.add(mesh(b), at(ball(2.6), 0, 0, -7.4), at(ball(1.1, coreM), 0, 16, 0)); return { g, rings }; }
};
export const KIND = {
  drone:   { n: 'Drone', hp: 55, r: 1.7, h: 0, sp: 15, cd: 1.9, dmg: 7, range: 120, pts: 100 },
  stalker: { n: 'Stalker', hp: 130, r: 2, h: 0, sp: 8, cd: 2.3, dmg: 9, range: 100, pts: 150 },
  raptor:  { n: 'Raptor', hp: 80, r: 2.4, h: 0, sp: 46, cd: 2.6, dmg: 8, range: 170, pts: 220 },
  heavy:   { n: 'Heavy', hp: 850, r: 4, h: .8, sp: 4, cd: 3.2, dmg: 14, range: 150, pts: 900 },
  bomber:  { n: 'Bomber', hp: 420, r: 5.5, h: 0, sp: 24, cd: 9, dmg: 0, range: 10, pts: 500 },
  bomb:    { n: 'Bomb', hp: 12, r: 1.8, h: 0, sp: 0, cd: 9, dmg: 0, range: 10, pts: 30 },
  warden:  { n: 'Warden', hp: 6800, r: 10, h: 0, sp: 9, cd: 1.6, dmg: 13, range: 420, pts: 9000 }
};
const proto = {}, STAND = { stalker: 1.52, heavy: 4.55 };
export const foes = [], bolts = [], rockets = [], drops = [];
export function spawn(kind, x, z, o = {}) {
  const K0 = KIND[kind], m = MAKE[kind](), gy = floorAt(x, z, o.y ?? 400), f = { kind, K: K0, ...m, p: m.g.position, v: V(), hp: K0.hp, max: K0.hp, yaw: rnd(0, 6), cd: rnd(1, 3), ph: rnd(0, 9), alert: 0, see: false, seeT: rnd(0, .5), tele: 0, home: V(x, gy, z), tgt: V(x, gy, z), guard: o.guard ?? -1, st: 0, hitT: 0 };
  f.alt = kind === 'raptor' ? rnd(35, 70) : rnd(7, 18); f.p.set(x, STAND[kind] ? ground(x, z) + STAND[kind] : o.fly ?? gy + f.alt, z); m.g.traverse(q => { if (q.isMesh) q.geometry = share(kind, q, m.g); }); scene.add(m.g); foes.push(f); return f;
}
function share(kind, q, root) { const l = []; root.traverse(o => o.isMesh && l.push(o)); const i = l.indexOf(q), k = proto[kind] ||= []; if (k[i]) { if (k[i] !== q.geometry) q.geometry.dispose(); return k[i]; } return k[i] = q.geometry; }

/* A shootable mission object: it has health and a lock-on, but no behaviour of its own. */
export function addTarget(n, hp, r, p, o = {}) { const g = new T.Group(); g.position.copy(p); scene.add(g); const f = { kind: 'target', K: { n, r, h: 0, hp }, g, p: g.position, v: V(), hp, max: hp, yaw: 0, alert: 1e9, see: true, guard: -1, hitT: 0, ...o }; foes.push(f); return f; }
export function removeFoe(f) { const i = foes.indexOf(f); if (i >= 0) foes.splice(i, 1); f.dead = true; scene.remove(f.g); }
export const war = { onWall() {}, target: V(), vel: V(), alive: true, onKill() {}, onHitPlayer() {}, mult: 1, heat: 0, calm: false, warden: null, onBomb() {}, onSiege() {}, prey: () => null };
const a = V(), b = V(), c = V();
export function hurt(f, dmg, from) {
  if (f.dead) return; if (f.kind === 'warden' && f.rise > 0) return; f.hp -= dmg; f.alert = 12; f.hitT = .12; for (const o of foes) if (o !== f && o.p.distanceTo(f.p) < 45) o.alert = Math.max(o.alert, 7);
  if (f.hp <= 0) { f.dead = true; const big = f.kind === 'heavy' || f.kind === 'bomber' ? 2.4 : f.kind === 'bomb' ? 1.7 : f.kind === 'warden' ? 3 : 1; F.explode(f.p.clone(), big); if (f.kind === 'warden') fallen.push({ f, t: 0, n: .25, r: 0 }); else if (f.kind === 'bomb' || f.kind === 'target') scene.remove(f.g); else if (STAND[f.kind]) F.wreck(f.g, F.ZERO, { stand: STAND[f.kind], s: f.K.r * .7, bang: f.kind === 'heavy' ? 1.6 : .7, life: 8 }); else F.wreck(f.g, b.copy(f.v).multiplyScalar(.8).setY(f.v.y * .5 + 4), { s: f.K.r * .55, bang: f.kind === 'bomber' ? 2.2 : .8 }); foes.splice(foes.indexOf(f), 1);
    if (f.kind === 'bomb') blast(f.p, 13, 130); if (f.kind !== 'warden' && f.kind !== 'target' && f.kind !== 'bomb') { const n = f.kind === 'heavy' ? 4 : Math.random() < .6 ? 1 : 0; for (let i = 0; i < n; i++) drops.push({ p: f.p.clone().add(V(rnd(-1, 1), 0, rnd(-1, 1))), v: V(rnd(-4, 4), rnd(4, 9), rnd(-4, 4)), hp: Math.random() < .5, t: 0 }); } war.onKill(f); }
}
export function blast(p, r, dmg) { for (const f of foes.slice()) { const d = f.p.distanceTo(p) - f.K.r; if (d < r) hurt(f, dmg * (1 - clamp(d / r, 0, 1) * .65)); } }
export const fire = (p, dir, sp, dmg, o) => bolts.push({ p: p.clone(), v: dir.clone().multiplyScalar(sp), dmg, l: 3, w: .1, c: [1.2, 4, 7], len: .02, foe: false, ...o });
function foeShot(f, off, spread, sp) { a.copy(f.p); a.y += f.K.h; b.copy(war.target).addScaledVector(war.vel, clamp(a.distanceTo(war.target) / sp, 0, 1.2) * .55).add(c.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(spread)).sub(a).normalize(); a.addScaledVector(b, f.K.r * .8).add(off || F.ZERO); fire(a, b, sp, f.K.dmg, { foe: true, c: [7, 1.3, .35], w: .15, l: 4 }); F.emit(F.GLOW, a, F.ZERO, .1, 1.2, .5, [7, 1.6, .5]); Snd.tone('square', 420, 120, .12, clamp(6 / f.p.distanceTo(war.target), .01, .12)); }
export function rocket(p, v, target, dmg, foe, o) { rockets.push({ ...o, p: p.clone(), v: v.clone(), target, dmg, foe, t: 0, l: foe ? 7 : 5 }); }

/* The Warden takes its time: it cracks open, throws its rings, then comes down whole. */
const fallen = [];
function stepFallen(dt) { for (let i = fallen.length - 1; i >= 0; i--) { const e = fallen[i], f = e.f, p = f.p; e.t += dt; e.n -= dt; if (e.n < 0) { e.n = rnd(.14, .34); F.explode(a.copy(p).add(b.set(rnd(-8, 8), rnd(-7, 8), rnd(-8, 8))).clone(), rnd(.9, 2)); }
    F.trail(e, p, 5, 5, [.09, .085, .08], .9); f.g.rotation.z += dt * .1 * e.t; f.g.rotation.y += dt * .5; p.y -= dt * e.t * e.t * 1.7; F.shake.add(.12); if (e.r < 2 && e.t > 1.2 + e.r * 1.1) { const g = f.rings[e.r++]; if (g) { scene.attach(g); F.explode(g.position.clone(), 2.6); F.wreck(g, V(rnd(-16, 16), 12, rnd(-16, 16)), { s: 3.4, bang: 2.4, spin: .5, life: 12 }); } }
    if (e.t > 3.6 && !e.fin) { e.fin = 1; F.explode(p.clone(), 4.4); }
    const g = Math.max(ground(p.x, p.z), 0); if (p.y < g + 4 || e.t > 14) { fallen.splice(i, 1); F.explode(p.clone().setY(g + 2), 5); if (g < .5) for (let k = 0; k < 7; k++) F.splash(a.set(p.x + rnd(-11, 11), 0, p.z + rnd(-11, 11)), rnd(4, 8)); F.wreck(f.g, F.ZERO, { s: 5, bang: 2, spin: 0, life: 14 }); } } }
export function clearFallen() { for (const e of fallen) scene.remove(e.f.g); fallen.length = 0; F.clearWrecks(); }
export function updateFoes(dt, t) {
  let heat = 0; stepFallen(dt);
  for (const f of foes.slice()) {
    if (f.kind === 'target') { f.hitT -= dt; continue; } const k = f.K, p = f.p, d = p.distanceTo(war.target); f.g.visible = d < 750; if (d > 520 && f.kind !== 'warden') continue;
    f.alert -= dt; f.hitT -= dt; f.seeT -= dt;
    if (d < 420) { if (f.hitT > 0) { const h = f.hitT / .12, r = Math.min(k.r, 4); F.quad(F.GLOW, p.x, p.y + k.h, p.z, r * 1.5, 3.4, 1.9, .8, h * .5); if (Math.random() < .35) { a.set(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).normalize(); b.copy(p).addScaledVector(a, r * .8); b.y += k.h; F.emit(F.STREAK, b, a.multiplyScalar(rnd(6, 16)), rnd(.2, .6), .05, .02, [7, 3.4, 1], 1, { g: 20, st: .04 }); } if (!STAND[f.kind] && f.kind !== 'warden' && f.kind !== 'bomb') f.v.addScaledVector(a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), dt * 40); }
      if (f.kind !== 'bomb') { const h = d > 60 ? Math.min(3, d / 60) : 1; a.set(0, k.h + (f.kind === 'warden' ? 0 : .1), -k.r * .9).applyQuaternion(f.g.quaternion).add(p); F.quad(F.GLOW, a.x, a.y, a.z, .4 * h * Math.min(2, .6 + k.r * .25), 5, .8, .2, f.alert > 0 ? .95 : .6); if (!STAND[f.kind] && Math.sin(t * 5 + f.ph) > .55) for (const s of [-1, 1]) { a.set(s * k.r * .95, .1, .2).applyQuaternion(f.g.quaternion).add(p); F.quad(F.GLOW, a.x, a.y, a.z, .28 * h, s > 0 ? .4 : 5, s > 0 ? 4 : .4, .4, .9); } } }
    if (f.seeT <= 0) { f.seeT = .45; a.copy(war.target).sub(p); const l = a.length(); f.see = war.alive && l < k.range * 1.3 && ray(p, a.divideScalar(l), l - 2) === Infinity; if (f.see && l < k.range * (f.tag ? 1 : war.stealth || 1)) f.alert = Math.max(f.alert, 6); }
    if (f.kind === 'bomb') { bomb(f, dt); continue; } if (f.kind === 'bomber') { bomber(f, dt, t); continue; }
    const hunt = f.alert > 0 && war.alive; if (hunt && d < 170) heat = Math.max(heat, f.kind === 'warden' ? 1 : .6);
    const g0 = ground(p.x, p.z);
    if (f.kind === 'warden') { warden(f, dt, t, d); continue; }
    if (f.raid && f.kind === 'heavy' && !(f.fall > 0)) { f.sg = (f.sg ?? rnd(4, 8)) - dt; if (f.sg < 0) { f.sg = rnd(7, 11); const g = war.prey(p); if (g) war.onSiege(f, g); } }
    if (hunt) { f.yawT = Math.atan2(-(war.target.x - p.x), -(war.target.z - p.z));
      f.cd -= dt; if (f.cd < .45 && f.see) { a.set(0, k.h, -k.r).applyQuaternion(f.g.quaternion).add(p); const s = (1 - f.cd / .45); F.quad(F.GLOW, a.x, a.y, a.z, 1.1 * s * (k.r > 3 ? 2 : 1), 7, 1.2, .3, .9); }
      if (f.cd <= 0) { if (f.see && d < k.range * 1.2) { f.cd = k.cd * rnd(.8, 1.3); f.burst = f.kind === 'heavy' ? 5 : f.kind === 'raptor' ? 4 : f.kind === 'stalker' ? 3 : 2; f.bt = 0;
          if (f.kind === 'heavy' && Math.random() < .55 || f.kind === 'raptor' && Math.random() < .25) { for (let i = 0; i < (f.kind === 'heavy' ? 4 : 1); i++) rocket(a.copy(p).setY(p.y + (f.kind === 'heavy' ? 3 : -.5)), b.set(rnd(-9, 9), f.kind === 'heavy' ? 24 : 2, rnd(-9, 9)).add(f.v), null, 13, true); f.burst = 0; Snd.warn(); } } else f.cd = .5; }
      if (f.burst > 0 && (f.bt -= dt) <= 0) { f.bt = .13; f.burst--; foeShot(f, null, f.kind === 'heavy' ? 1.6 : 1.1, 95); } }
    if (f.kind === 'drone') { if (hunt) { const s = Math.sin(t * .5 + f.ph) > 0 ? 1 : -1; a.copy(p).sub(war.target).setY(0).normalize(); b.set(-a.z * s, 0, a.x * s); c.copy(war.target).addScaledVector(a, 20 + 8 * Math.sin(f.ph)).addScaledVector(b, 12); c.y = Math.max(war.target.y + 5 + Math.sin(t * .9 + f.ph) * 5, 4); } else { if (Math.hypot(p.x - f.tgt.x, p.z - f.tgt.z) < 5) f.tgt.set(f.home.x + rnd(-28, 28), 0, f.home.z + rnd(-28, 28)); c.copy(f.tgt).setY(f.home.y + f.alt); f.yawT = Math.atan2(-(c.x - p.x), -(c.z - p.z)); }
      steer(f, c, k.sp * (hunt ? 1.2 : .45), 2, dt); f.g.rotation.set(clamp(f.v.dot(a.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw))) * -.02, -.4, .4), f.yaw, clamp(f.v.dot(b.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw))) * -.025, -.5, .5), 'YXZ'); f.rot.forEach(r => r.rotation.y += dt * 34); }
    else if (f.kind === 'raptor') { if (hunt) { f.st -= dt; if (d < 22) f.st = 2.4; if (f.st > 0) c.copy(p).addScaledVector(f.v, 1).add(a.set(Math.sin(f.ph) * 30, 14, Math.cos(f.ph) * 30)); else c.copy(war.target).addScaledVector(war.vel, .5); } else { const q = t * .22 + f.ph; c.set(f.home.x + Math.cos(q) * 95, Math.max(f.home.y, 20) + f.alt, f.home.z + Math.sin(q) * 95); }
      c.y = Math.max(c.y, g0 + 9, 7); steer(f, c, k.sp * (hunt ? 1 : .6), 1.25, dt, true); const l = f.v.length() || 1; f.yawT = Math.atan2(-f.v.x, -f.v.z); const turn = angDiff(f.yawT, f.yaw); f.yaw += turn * Math.min(1, dt * 5); f.g.rotation.set(Math.asin(clamp(f.v.y / l, -1, 1)), f.yaw, clamp(turn * 2.4, -1.2, 1.2), 'YXZ'); a.set(0, 0, 1.6).applyQuaternion(f.g.quaternion).add(p); F.quad(F.STREAK, a.x, a.y, a.z, .3, 5, 1.8, .4, .7, 0, f.v.x * -.07, f.v.y * -.07, f.v.z * -.07); }
    else { if (hunt) { c.copy(war.target); if (Math.hypot(c.x - p.x, c.z - p.z) < (f.kind === 'heavy' ? 26 : 13)) c.copy(p); } else { if (Math.hypot(p.x - f.tgt.x, p.z - f.tgt.z) < 4 || Math.random() < dt * .08) f.tgt.set(f.home.x + rnd(-20, 20), 0, f.home.z + rnd(-20, 20)); c.copy(f.tgt); f.yawT = Math.atan2(-(c.x - p.x), -(c.z - p.z)); }
      a.set(c.x - p.x, 0, c.z - p.z); const l = a.length(), sp = l > 1 ? k.sp * (hunt ? 1 : .4) : 0; if (l > .1) a.divideScalar(l); f.v.x = damp(f.v.x, a.x * sp, 4, dt); f.v.z = damp(f.v.z, a.z * sp, 4, dt); p.x += f.v.x * dt; p.z += f.v.z * dt; push(p, k.r * .8);
      const mv = Math.hypot(f.v.x, f.v.z); f.ph += dt * mv * (f.kind === 'heavy' ? .75 : 1.25); const y = Math.max(ground(p.x, p.z), -.8) + STAND[f.kind]; if (f.fall > 0) { f.fall -= dt * 85; p.y = y + Math.max(f.fall, 0); F.quad(F.GLOW, p.x, p.y - 1.5, p.z, 2.4, 6, 2.6, .8, 1); if (Math.random() < .8) F.emit(F.FIRE, p, a.set(0, 9, 0), .5, 1.2, 3, [2.6, 1.1, .3], .9); if (f.fall <= 0) { F.explode(a.copy(p).setY(y - 1), f.kind === 'heavy' ? 1.5 : .8); F.decal(a, b.set(0, -1, 0), f.kind === 'heavy' ? 9 : 5); } } else p.y = damp(p.y, y + Math.abs(Math.sin(f.ph)) * (f.kind === 'heavy' ? .16 : .06), 10, dt); f.g.rotation.set(0, f.yaw, Math.sin(f.ph) * .02);
      const am = clamp(mv / 3, 0, 1); for (const q of f.legs) { const s = Math.sin(f.ph + q.ph), u = Math.max(0, Math.cos(f.ph + q.ph)); if (q.big) { q.hip.rotation.x = s * .42 * am; q.kn.rotation.x = -u * .5 * am; } else { q.hip.rotation.y = s * .42 * am * q.x; q.hip.rotation.z = u * .32 * am * q.x; q.kn.rotation.z = -u * .2 * am * q.x; } }
      if (f.kind === 'heavy' && mv > 1 && Math.floor(f.ph / Math.PI) !== f.ls) { f.ls = Math.floor(f.ph / Math.PI); if (d < 60) { F.shake.add(.2 * (1 - d / 60)); Snd.tone('sine', 60, 28, .3, .4 * (1 - d / 60)); } } }
    if (f.kind !== 'raptor') f.yaw += angDiff(f.yawT ?? f.yaw, f.yaw) * Math.min(1, dt * 4);
    if (f.hp < f.max * .4 && Math.random() < dt * 9) F.emit(F.SMOKE, p, a.set(0, 2, 0), 1.4, .5, 2, [.1, .1, .1], .6);
  }
  war.heat = damp(war.heat, heat, .8, dt);
}
function push(p, r) { near(p.x, p.z, r, q => { if (p.y > q.y1 || p.y < q.y0) return; const l = p.x - q.x0 + r, R = q.x1 + r - p.x, u = p.z - q.z0 + r, w = q.z1 + r - p.z, m = Math.min(l, R, u, w); if (m === l) p.x = q.x0 - r; else if (m === R) p.x = q.x1 + r; else if (m === u) p.z = q.z0 - r; else p.z = q.z1 + r; }); }
function steer(f, to, sp, k, dt, always) { a.copy(to).sub(f.p); const l = a.length(); a.multiplyScalar(always ? sp / Math.max(l, .01) : Math.min(sp, l * 1.5) / Math.max(l, .01)); const v = f.v.length();
  if (v > 2) { b.copy(f.v).divideScalar(v); const h = ray(f.p, b, Math.max(8, v * .7)); if (h < Infinity) { a.y += sp * 1.6; a.addScaledVector(b, -sp * .9 * (1 - h / Math.max(8, v * .7))); } }
  f.v.x = damp(f.v.x, a.x, k, dt); f.v.y = damp(f.v.y, a.y, k, dt); f.v.z = damp(f.v.z, a.z, k, dt); f.p.addScaledVector(f.v, dt); const g = Math.max(ground(f.p.x, f.p.z), 0) + 2.5; if (f.p.y < g) f.p.y = g; push(f.p, f.K.r); }

/* The bomber picks a building, lines up and lets go; every bomb can be shot out of the air. */
function bomber(f, dt, t) { const p = f.p, k = f.K; if (!f.prey || f.prey.gone) { f.prey = war.prey(p); f.drops = 4; } const g = f.prey; if (g) c.set(g.x, g.top + 34, g.z); else c.set(f.home.x, 90, f.home.z); if (f.out > 0) { f.out -= dt; c.copy(p).addScaledVector(f.v, 2); c.y = (g?.top || 60) + 40; } a.copy(c).sub(p); const l = Math.hypot(a.x, a.z); if (l < 26 && !(f.out > 0)) { f.dt = (f.dt || 0) - dt; if (f.dt < 0 && f.drops > 0) { f.dt = .42; f.drops--; const q = spawn('bomb', p.x, p.z, { fly: p.y - 2.6 }); q.v.set(f.v.x * .35, -4, f.v.z * .35); q.raid = f.raid; q.goal = g; Snd.tone('sine', 1500, 340, 2.2, .06); } if (f.drops <= 0 || l < 6) { f.out = 5.5; f.drops = 4; } }
  a.setLength(k.sp * (1 + Math.sin(t + f.ph) * .05)); f.v.lerp(a, clamp(dt * .9, 0, 1)); f.v.y = clamp((c.y - p.y) * .7, -30, 16); p.addScaledVector(f.v, dt); const w = Math.atan2(-f.v.x, -f.v.z), turn = angDiff(w, f.yaw); f.yaw += turn * Math.min(1, dt * 1.6); f.g.rotation.set(0, f.yaw, clamp(turn * 1.1, -.5, .5), 'YXZ'); for (const s of [-1, 1]) { b.set(s * 3.6, -.3, 5).applyQuaternion(f.g.quaternion).add(p); F.quad(F.STREAK, b.x, b.y, b.z, .6, 6, 2.2, .5, .8, 0, -f.v.x * .16, 0, -f.v.z * .16); } if (f.hp < f.max * .5) { if (Math.random() < dt * 24) F.emit(F.SMOKE, p, a.set(rnd(-2, 2), 3, rnd(-2, 2)), 2.4, 1.2, 5, [.08, .08, .08], .7); if (Math.random() < dt * 8) F.emit(F.FIRE, p, a.set(0, 4, 0), .7, 1, 3, [2.6, 1, .3], .9); } }
function bomb(f, dt) { const p = f.p; f.v.y -= 15 * dt; if (f.goal) { f.v.x += (f.goal.x - p.x) * dt * .5; f.v.z += (f.goal.z - p.z) * dt * .5; } a.copy(f.v).normalize(); const st = f.v.length() * dt, hit = ray(p, a, st + .8) < Infinity; p.addScaledVector(f.v, dt); f.g.rotation.y += dt * 3; const bl = Math.sin(f.ph += dt * 16) > 0; f.e.visible = bl; if (bl) F.quad(F.GLOW, p.x, p.y + 1.4, p.z, 1.3, 8, .8, .2, .9); if (hit || p.y < Math.max(ground(p.x, p.z), 0) + .5) { removeFoe(f); F.explode(p.clone(), 2.3); F.emit(F.FLAT, p, F.ZERO, .7, 2, 34, [4, 2.4, 1]); war.onBomb(p.clone()); if (war.alive && p.distanceTo(war.target) < 14) war.onHitPlayer(30, p); } }
export function spawnWarden(x, z) { const f = spawn('warden', x, z, { fly: -26 }); f.rise = 9; f.alert = 1e9; f.sweep = 0; f.next = 6; war.warden = f; return f; }
function warden(f, dt, t, d) {                     // rises from the bay; three phases as its hull fails
  const p = f.p, ph = f.hp > f.max * .66 ? 0 : f.hp > f.max * .33 ? 1 : 2;
  if (f.rise > 0) { f.rise -= dt; p.y = lerp(46, -26, clamp(f.rise / 9, 0, 1)); F.shake.add(.25); if (p.y < 22) for (let i = 0; i < 3; i++) { const q = rnd(0, 6.28); F.emit(F.SMOKE, a.set(p.x + Math.cos(q) * 13, .5, p.z + Math.sin(q) * 13), b.set(Math.cos(q) * 6, rnd(8, 18), Math.sin(q) * 6), 1.8, 2, 7, [.8, .85, .85], .6, { g: 12 }); } }
  else { a.set(war.target.x - p.x, 0, war.target.z - p.z); const l = a.length(); if (l > 85) p.addScaledVector(a.divideScalar(l), f.K.sp * (1 + ph * .4) * dt); p.y = damp(p.y, clamp(war.target.y + 8, 34, 120) + Math.sin(t * .6) * 4, .35, dt); }
  f.rings[0].rotation.y += dt * (.5 + ph * .35); f.rings[1].rotation.y -= dt * (.35 + ph * .3); f.rings[0].rotation.x = Math.sin(t * .4) * .25; f.rings[1].rotation.z = Math.cos(t * .33) * .3;
  f.yaw += angDiff(Math.atan2(-(war.target.x - p.x), -(war.target.z - p.z)), f.yaw) * dt * 1.6; f.g.rotation.y = f.yaw; if (f.rise > 0 || !war.alive) return;
  if (Math.random() < dt * ph * 6) F.emit(F.SMOKE, a.copy(p).add(b.set(rnd(-8, 8), rnd(-3, 7), rnd(-8, 8))), b.set(0, 6, 0), 2.4, 2, 8, [.09, .08, .08], .7);
  f.cd -= dt; if (f.cd <= 0 && d < f.K.range) { f.cd = f.K.cd - ph * .35; f.burst = 6 + ph * 3; f.bt = 0; } if (f.burst > 0 && (f.bt -= dt) <= 0) { f.bt = .085; f.burst--; const q = rnd(0, 6.28); foeShot(f, c.set(Math.cos(q) * 5, rnd(-3, 3), Math.sin(q) * 5), 3.5, 115); }
  f.next -= dt; if (f.next <= 0) { const w = f.st++ % 3; f.next = 7 - ph; if (w === 0) { for (let i = 0; i < 6 + ph * 2; i++) rocket(a.copy(p).setY(p.y + 8), b.set(rnd(-22, 22), rnd(20, 34), rnd(-22, 22)), null, 12, true); Snd.warn(); Snd.missile(); } else if (w === 1) { f.sweep = 3.6; Snd.warn(); f.aim = null; } else for (let i = 0; i < 2 + ph; i++) spawn(i % 2 ? 'raptor' : 'drone', p.x + rnd(-20, 20), p.z + rnd(-20, 20), { fly: p.y }).alert = 60; }
  if (f.sweep > 0) { f.sweep -= dt; a.set(0, 0, -9).applyQuaternion(f.g.quaternion).add(p); f.aim ||= war.target.clone(); f.aim.lerp(war.target, 1 - Math.exp(-dt * (f.sweep > 2.4 ? 5 : 1.15))); b.copy(f.aim).sub(a).normalize(); const L = Math.min(ray(a, b, 420), 420); c.copy(a).addScaledVector(b, L);
    if (f.sweep > 2.4) F.line(a, c, .12, [5, .6, .2], .6); else { F.line(a, c, 1.5, [8, 1.6, .5], 1); F.quad(F.GLOW, a.x, a.y, a.z, 9, 8, 1.5, .5, 1); F.sparks(c, [8, 2.5, .8], 3); if (Math.random() < .3) F.emit(F.FIRE, c, b.set(0, 4, 0), .7, 1.5, 4, [2.5, 1, .3]); const s = segD(a, c, war.target); if (s < 2.6) war.onHitPlayer(34 * dt, a, true); } }
}
export function segD(p, q, x) { const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, l = dx * dx + dy * dy + dz * dz, t = l ? clamp(((x.x - p.x) * dx + (x.y - p.y) * dy + (x.z - p.z) * dz) / l, 0, 1) : 0; return Math.hypot(p.x + dx * t - x.x, p.y + dy * t - x.y, p.z + dz * t - x.z); }

export function updateShots(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) { const s = bolts[i], l = s.v.length(), step = l * dt; s.l -= dt; a.copy(s.v).divideScalar(l); let end = s.l <= 0, L = step; const w = ray(s.p, a, step); if (w < Infinity) { end = true; L = w; if (b.copy(s.p).addScaledVector(a, w).distanceTo(war.target) < 260) war.onWall(b, a, s.aoe ? 2.6 : 1, s.foe); }
    b.copy(s.p).addScaledVector(a, L); const wet = s.p.y > 0 && b.y <= 0;
    if (s.foe) { if (war.alive && segD(s.p, b, war.target) < (war.big ? 2.3 : 1.15)) { war.onHitPlayer(s.dmg, s.p); end = true; b.copy(war.target); } }
    else for (const f of foes) { c.copy(f.p); c.y += f.K.h; if (segD(s.p, b, c) < f.K.r + (s.aoe ? .5 : .15)) { end = true; const q = c.sub(s.p).dot(a); b.copy(s.p).addScaledVector(a, Math.max(0, q - f.K.r * .7)); if (!s.aoe) { hurt(f, s.dmg); war.onHit?.(f, s.dmg, b); } break; } }
    if (wet) { F.emit(F.SMOKE, c.copy(b).setY(.1), a.set(0, 5, 0), .7, .4, 1.6, [.8, .9, .9], .6, { g: 9 }); }
    if (end) { if (s.aoe) { F.explode(b, 1.15); F.emit(F.RING, b, F.ZERO, .5, 1, 13, [1.5, 4, 7]); blast(b, s.aoe, s.dmg); } else if (s.l > 0) F.sparks(b, s.foe ? [6, 1.6, .5] : s.c, 5); bolts[i] = bolts[bolts.length - 1]; bolts.pop(); continue; }
    s.p.copy(b); const q = s.len; F.quad(F.STREAK, b.x, b.y, b.z, s.w, s.c[0], s.c[1], s.c[2], 1, 0, s.v.x * q, s.v.y * q, s.v.z * q); if (s.aoe) { F.quad(F.GLOW, b.x, b.y, b.z, 2.6, 2, 5, 8, 1); if (Math.random() < .7) F.emit(F.GLOW, b, F.ZERO, .4, .9, .2, [1.2, 3, 6], .7); } }
  for (let i = rockets.length - 1; i >= 0; i--) { const m = rockets[i]; m.t += dt; const tp = m.at ? m.at : m.foe ? war.target : m.target && !m.target.dead ? m.target.p : null, sp = m.foe ? Math.min(66, 22 + m.t * 32) : Math.min(140, 40 + m.t * 170); let end = m.t > m.l;
    if (tp && m.t > (m.foe ? .5 : .18)) { a.copy(tp).sub(m.p).normalize().multiplyScalar(sp); m.v.lerp(a, clamp(dt * (m.foe ? 1.9 : 7), 0, 1)); } m.v.setLength(damp(m.v.length(), sp, 4, dt)); a.copy(m.v).normalize(); const st = m.v.length() * dt, ahead = ray(m.p, a, Math.max(st, m.foe || m.t > 1.2 ? 0 : 22)); if (ahead <= st) end = true; else if (ahead < Infinity) m.v.y += m.v.length() * dt * 7; b.copy(m.p); m.p.addScaledVector(m.v, dt);
    if (m.at && m.p.distanceTo(m.at) < 4) end = true; if (m.foe) { if (war.alive && segD(b, m.p, war.target) < (war.big ? 3.2 : 2.2)) { end = true; war.onHitPlayer(m.dmg, m.p); } } else for (const f of foes) if (segD(b, m.p, f.p) < f.K.r + .9) { end = true; break; }
    F.shell(m.p, a, m.foe ? 1.5 : .95); { const q = m.foe ? .75 : .48; b.copy(m.p).addScaledVector(a, -q); F.quad(F.GLOW, b.x, b.y, b.z, .42, 8, 3.8, 1.2, 1); F.quad(F.STREAK, b.x - a.x * .7, b.y - a.y * .7, b.z - a.z * .7, .14, 8, 3.6, 1, 1, 0, a.x * 1.5, a.y * 1.5, a.z * 1.5); F.trail(m, b, m.foe ? .5 : .3, m.foe ? 1.6 : .9, [.5, .48, .46], m.foe ? .65 : .5); }
    if (end) { F.explode(m.p, m.at ? 1.7 : m.foe ? .75 : .95); if (m.at) war.onBomb(m.p.clone(), .6); if (!m.foe) blast(m.p, 8, m.dmg); rockets.splice(i, 1); } }
}
