// Effects: one instanced quad batch draws every spark, flame, smoke puff, ring, tracer and beam.
import { T, V, G, GLSL, rnd, clamp, scene, camera, std, TOUCH, Q, Snd, post } from './core.js';
import { Geo, near } from './space.js';

const MAX = TOUCH ? 1400 : 3200;
const A = { aP: 3, aX: 3, aS: 3, aC: 4 }, buf = {};
const geo = new T.InstancedBufferGeometry();
geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
for (const k in A) { buf[k] = new Float32Array(MAX * A[k]); geo.setAttribute(k, new T.InstancedBufferAttribute(buf[k], A[k]).setUsage(T.DynamicDrawUsage)); }
const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: G,
  vertexShader: `attribute vec3 aP,aX,aS; attribute vec4 aC; varying vec2 vU; varying vec4 vC; varying float vK,vSz; varying vec3 vW;
  void main(){ vU=position.xy; vC=aC; vK=aS.z; vSz=aS.x; vec3 c=aP; float l=length(aX); vec3 w;
    if(l>.0001){ vec3 ax=aX/l, s=normalize(cross(ax,cameraPosition-c)); w=c+ax*(position.y*l*.5)+s*position.x*aS.x; }
    else { float a=aS.y; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*aS.x; if(vK>4.5) w=c+vec3(q.x,0.,q.y);
      else w=c+vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*q.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*q.y; }
    vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
  fragmentShader: `${GLSL} varying vec2 vU; varying vec4 vC; varying float vK,vSz; varying vec3 vW;
  void main(){ float r=length(vU), a=0.; vec3 c=vC.rgb; float cover=0.;
    if(vK<.5){ a=pow(max(1.-r,0.),2.2); }                                                      // glow
    else if(vK<1.5){ float x=abs(vU.x),y=abs(vU.y); a=pow(max(1.-x,0.),1.6)*smoothstep(1.,.55,y); c+=vec3(1.)*pow(max(1.-x*2.6,0.),2.)*max(max(c.r,c.g),c.b)*.8; } // streak
    else if(vK<2.5){ vec2 u=vU*.16+vC.a*3.+vW.xz*.004; float n=texture2D(uNoise,u).r*.6+texture2D(uNoise,u*3.).g*.5; a=smoothstep(1.,.1,r+(.55-n)*1.1); cover=1.; c*=.55+n*.9; c*=uSunC*.2+uHor*.75+.02; } // smoke
    else if(vK>5.5){ float x=abs(vU.x); vec2 u=vec2(vW.x+vW.z,vW.y+vW.z*.6)*.16; float n=texture2D(uNoise,u).r*.6+texture2D(uNoise,u*2.7).g*.5; a=smoothstep(1.,.15,x+(.55-n)*.9)*smoothstep(1.,.8,abs(vU.y)); cover=1.; c*=.55+n*.9; c*=uSunC*.2+uHor*.75+.02; } // ribbon
    else if(vK<3.5||vK>4.5){ float q=atan(vU.y,vU.x)*.32, n=texture2D(uNoise,vec2(q*2.,r*.5+vSz*.02)).r*.6+texture2D(uNoise,vec2(q*7.,r)).g*.5; r-=(n-.55)*.12; a=smoothstep(.72,.93,r)*smoothstep(1.,.95,r)*(.35+n)+.03*smoothstep(.5,.95,r)*step(r,.97); }   // ring
    else { vec2 u=vU*.2+vC.a*5.; float n=texture2D(uNoise,u).r*.5+texture2D(uNoise,u*3.3).g*.6; float e=1.-clamp(vC.a,0.,1.), d=smoothstep(1.05,.0,r+(.5-n)*1.55+e*.55); a=smoothstep(0.,.22,d); c=mix(vec3(.32,.028,.004),c,smoothstep(.05,.7,d))*(.3+d*d*3.); cover=.5+.35*e; } // fire
    float al=vK>5.5||vK>1.5&&vK<2.5||vK>3.5&&vK<4.5?clamp(vC.a,0.,1.):vC.a; a*=al; if(a<.003) discard;
    if(vK>1.5&&vK<4.5&&vK!=3.) a*=mix(1.,smoothstep(0.,2.6,vW.y-(vW.z<276.&&abs(vW.x)<440.&&abs(vW.y-4.)<6.?3.6:-9.)),step(3.,vSz)); if(cover>.9) c=airFog(c,vW,cameraPosition); gl_FragColor=vec4(c*a,a*cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.layers.set(1); mesh.keep = 1; scene.add(mesh);

let n = 0;
export const GLOW = 0, STREAK = 1, SMOKE = 2, RING = 3, FIRE = 4, FLAT = 5;
/* Draw one quad this frame only. ax/ay/az, when non-zero, stretch it along an axis. */
export function quad(k, x, y, z, s, r, g, b, a, rot = 0, ax = 0, ay = 0, az = 0) {
  if (n >= MAX) return; const i = n * 3, j = n * 4; n++;
  buf.aP[i] = x; buf.aP[i + 1] = y; buf.aP[i + 2] = z; buf.aX[i] = ax; buf.aX[i + 1] = ay; buf.aX[i + 2] = az; buf.aS[i] = s; buf.aS[i + 1] = rot; buf.aS[i + 2] = k;
  buf.aC[j] = r; buf.aC[j + 1] = g; buf.aC[j + 2] = b; buf.aC[j + 3] = a;
}
export const line = (a, b, w, c, al = 1) => quad(STREAK, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, w, c[0], c[1], c[2], al, 0, b.x - a.x, b.y - a.y, b.z - a.z);

/* ---------- particles ---------- */
const ps = []; const pool = [];
export function emit(k, p, v, life, s0, s1, c, a = 1, o = {}) {
  if (ps.length > MAX * .8) return; const e = pool.pop() || {};
  e.k = k; e.x = p.x; e.y = p.y; e.z = p.z; e.vx = v.x; e.vy = v.y; e.vz = v.z; e.t = 0; e.l = life; e.s0 = s0; e.s1 = s1; e.c = c; e.a = a; e.g = o.g || 0; e.d = o.d || 0; e.st = o.st || 0; e.r = rnd(0, 6); e.w = k === FLAT ? 0 : rnd(-1, 1); ps.push(e);
}
const tv = V();
export const spray = (cnt, p, sp, up, fn) => { for (let i = 0; i < cnt; i++) { const a = rnd(0, 6.28), f = rnd(-1, 1), s = Math.sqrt(1 - f * f), q = sp * rnd(.25, 1); tv.set(Math.cos(a) * s * q, f * q + up, Math.sin(a) * s * q); fn(tv); } };

/* ---------- pooled lights and debris: allocated once so nothing recompiles mid-fight ---------- */
const lights = Array.from({ length: TOUCH ? 2 : 4 }, () => { const l = new T.PointLight(0xffffff, 0, 50, 1.6); l.keep = 1; scene.add(l); return { l, t: 0, d: 1, i: 0 }; }); let lc = 0;
export function flash(p, col, i, dist, dur) { const e = lights[lc = (lc + 1) % lights.length]; e.l.position.copy(p); e.l.color.setRGB(...col); e.l.distance = dist; e.i = i; e.t = e.d = dur; }
const dg = new Geo(); { const Q = (n, r, s) => Array.from({ length: n }, (_, k) => { const a = -k / n * 6.283; return [Math.sin(a) * r * (1 + .3 * Math.sin(k * 2.7)), s, Math.cos(a) * r * (.7 + .25 * Math.sin(k * 1.9))]; }); dg.skin([Q(7, .2, -.2), Q(7, .42, -.06), Q(7, .36, .1), Q(7, .14, .2)], () => [[.1, .1, .105], 0], { a: [[.13, .12, .11], 0], b: [[.17, .16, .15], 0], crease: .95, flip: true }); }
const DN = TOUCH ? 40 : 110, dm = new T.InstancedMesh(dg.build(), std({ vertexColors: true, metalness: .6, roughness: .6 }), DN), ds = Array.from({ length: DN }, () => ({ p: V(0, -999, 0), v: V(), r: V(), w: V(), l: 0, s: 1 })); let dc = 0; dm.frustumCulled = false; dm.castShadow = true; scene.add(dm);
export function debris(p, cnt, pw) { for (let i = 0; i < cnt; i++) { const e = ds[dc = (dc + 1) % DN]; e.p.copy(p); const a = rnd(0, 6.28); e.v.set(Math.cos(a) * rnd(.2, 1), rnd(.2, 1.1), Math.sin(a) * rnd(.2, 1)).multiplyScalar(pw); e.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); e.l = rnd(1.5, 3.5); e.s = .12 + Math.random() ** 2 * .5; } }

/* ---------- scorch and crack decals: a ring buffer, so old damage quietly gives way to new ---------- */
const DM = TOUCH ? 40 : 110; let dn2 = 0; const dcv = document.createElement('canvas'); dcv.width = dcv.height = 512; { const g = dcv.getContext('2d'), R = Math.random, q = g.createRadialGradient(256, 256, 8, 256, 256, 200); q.addColorStop(0, 'rgba(10,9,9,.92)'); q.addColorStop(.3, 'rgba(16,15,14,.62)'); q.addColorStop(1, 'rgba(20,18,17,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { const a = R() * 6.28, d = 20 + Math.pow(R(), .7) * 150; g.fillStyle = `rgba(12,11,10,${.25 * (1 - d / 175)})`; g.beginPath(); g.ellipse(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 4 + R() * 16, 2 + R() * 7, a, 0, 7); g.fill(); }
  const crack = (x, y, a, w, l) => { for (let k = 0; k < l && w > .5; k++) { const x0 = x, y0 = y; a += (R() - .5) * .9; const s = 9 + R() * 15; x += Math.cos(a) * s; y += Math.sin(a) * s; const f = Math.max(0, 1 - Math.hypot(x - 256, y - 256) / 245); g.strokeStyle = `rgba(6,6,7,${.9 * f})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); g.strokeStyle = `rgba(190,186,178,${.28 * f})`; g.lineWidth = Math.max(.6, w * .35); g.beginPath(); g.moveTo(x0 + w * .6, y0 + w * .6); g.lineTo(x + w * .6, y + w * .6); g.stroke(); if (R() < .28) crack(x, y, a + (R() < .5 ? -1 : 1) * (.5 + R() * .7), w * .6, l - k - 1); w *= .88; } }; g.lineCap = 'round'; for (let i = 0; i < 13; i++) crack(256, 256, i / 13 * 6.28 + R() * .35, 5 + R() * 2.5, 11); }
const dtx = new T.CanvasTexture(dcv); dtx.colorSpace = T.SRGBColorSpace; const dcm = new T.InstancedMesh(new T.PlaneGeometry(1, 1), std({ map: dtx, transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), DM); dcm.frustumCulled = false; dcm.count = 0; dcm.renderOrder = 1; scene.add(dcm); const DO = new T.Object3D(), dnrm = V();
export function decal(p, d, size) { let best = .9, n = null; near(p.x, p.z, .7, q => { if (p.y < q.y0 - .7 || p.y > q.y1 + .7) return; for (const [e, x, y, z] of [[p.x - q.x0, -1, 0, 0], [q.x1 - p.x, 1, 0, 0], [p.z - q.z0, 0, 0, -1], [q.z1 - p.z, 0, 0, 1], [q.y1 - p.y, 0, 1, 0]]) if (Math.abs(e) < best && d.x * x + d.y * y + d.z * z < .05) { best = Math.abs(e); n = dnrm.set(x, y, z); } }); if (!n) { if (d.y < -.3) n = dnrm.set(0, 1, 0); else return null; }
  DO.position.copy(p).addScaledVector(n, .05); DO.up.set(n.y ? 1 : 0, n.y ? 0 : 1, 0); DO.lookAt(DO.position.x + n.x, DO.position.y + n.y, DO.position.z + n.z); DO.rotateZ(Math.random() * 6); DO.scale.setScalar(size * (1.1 + Math.random() * .5)); DO.updateMatrix(); dcm.setMatrixAt(dn2 = (dn2 + 1) % DM, DO.matrix); dcm.count = Math.max(dcm.count, dn2 + 1); dcm.instanceMatrix.needsUpdate = true; return n; }
export let pop = null; export const setPop = f => { pop = f; };
export const shake = { v: 0, add(a) { this.v = Math.min(1.1, Math.max(this.v, a)); } };
export const ZERO = V(), hooks = [];
const fires = [], shed = [], ribs = []; let gnd = () => 0;
/* A missile or bomb body for this frame. */
const mg = new Geo(); { const w = [.62, .63, .65], N = 14, ring = (y, r) => Array.from({ length: N }, (_, k) => { const a = -k / N * 6.283; return [Math.sin(a) * r, y, Math.cos(a) * r]; }); mg.skin([[-.5, .055], [-.46, .085], [.2, .09], [.32, .08], [.42, .05], [.5, .008]].map(q => ring(...q)), i => [i < 1 ? [.1, .1, .11] : i === 2 ? [.7, .12, .06] : i > 2 ? [.16, .16, .17] : w, 0], { a: [[.05, .05, .05], 0], crease: .8, flip: true }); for (let k = 0; k < 4; k++) { const a = k * 1.571 + .785, S = Math.sin(a), C = Math.cos(a), P = (r, y, e) => [S * r + C * e, y, C * r - S * e]; for (const e of [.006, -.006]) { const q = [P(.07, -.48, e), P(.2, -.52, e), P(.2, -.38, e), P(.07, -.2, e)]; if (e < 0) q.reverse(); mg.quad(...q, [C * Math.sign(e), 0, -S * Math.sign(e)], 1, 1, [.3, .31, .33], 0, 0); } } }
const MM = 60, mm = new T.InstancedMesh(mg.build(), std({ vertexColors: true, metalness: .55, roughness: .38, side: T.DoubleSide }), MM), MO = new T.Object3D(), UP = V(0, 1, 0); let mc = 0; mm.frustumCulled = false; mm.count = 0; scene.add(mm);
export function shell(p, dir, l = 1, fat = 1) { if (mc >= MM) return; MO.position.copy(p); MO.quaternion.setFromUnitVectors(UP, dir); MO.scale.set(l * fat, l, l * fat); MO.updateMatrix(); mm.setMatrixAt(mc++, MO.matrix); }
/* A smoke ribbon that stays behind whatever is laying it. Call every frame with the same holder. */
export function trail(o, p, w = .5, life = 1.2, c = [.6, .58, .55], a = .6) { let r = o.rib; if (!r) { r = o.rib = { l: [], w, life, c, a, live: 1 }; ribs.push(r); } r.live = .2; const q = r.l[r.l.length - 1]; if (!q || (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > 9) r.l.push({ x: p.x, y: p.y, z: p.z, t: 0, k: Math.random() }); r.hx = p.x; r.hy = p.y; r.hz = p.z; }
/* Dead machines do not blink out: they fall, burning, and hit the city. */
export function wreck(g, v, o = {}) { shed.push({ g, v: v.clone(), w: V(rnd(-3, 3), rnd(-2, 2), rnd(-4, 4)).multiplyScalar(o.spin ?? 1), t: 0, s: o.s || 1, bang: o.bang ?? .8, rest: 0, stand: o.stand || 0, life: o.life || 9 }); }
export const clearWrecks = () => { for (const e of shed) scene.remove(e.g); shed.length = 0; fires.length = 0; };
export function splash(p, s = 1) { const q = tv2.set(p.x, .15, p.z); emit(FLAT, q, ZERO, 1.5, 1.5 * s, 11 * s, [.75, .85, .88], .6); emit(FLAT, q, ZERO, 1, 1 * s, 6 * s, [.9, 1, 1], .7);
  for (let i = 0; i < 26 + s * 7; i++) { const a = rnd(0, 6.28), k = rnd(.4, 1.6) * s; emit(STREAK, tv3.set(p.x + Math.cos(a) * k, .2, p.z + Math.sin(a) * k), tv.set(Math.cos(a) * rnd(1, 4.5) * Math.sqrt(s), rnd(5, 15) * Math.sqrt(s), Math.sin(a) * rnd(1, 4.5) * Math.sqrt(s)), rnd(.7, 1.6), .05 * s, .02, [1, 1.15, 1.2], .8, { g: 17, st: .05 + .02 * s }); }
  for (let i = 0; i < 7 + s * 2; i++) { const a = rnd(0, 6.28); emit(SMOKE, tv3.set(p.x + Math.cos(a) * s * .5, .8 * s, p.z + Math.sin(a) * s * .5), tv.set(Math.cos(a) * 2.2 * s, rnd(3, 8) * Math.sqrt(s), Math.sin(a) * 2.2 * s), rnd(.6, 1.2), .5 * s, 1.9 * s, [.95, 1, 1.02], .42, { g: 12, d: .6 }); } }
const tv2 = V(), tv3 = V();
export function explode(p, s = 1, quiet) {
  const d = p.distanceTo(camera.position);
  if (p.y < -.6) { for (let i = 0; i < 30 * s; i++) { const a = rnd(0, 6.28), k = rnd(0, 2.4) * s; emit(GLOW, tv3.set(p.x + Math.cos(a) * k, p.y + rnd(-1, 1) * s, p.z + Math.sin(a) * k), tv.set(Math.cos(a) * 3 * s, rnd(2, 7), Math.sin(a) * 3 * s), rnd(.8, 1.9), rnd(.08, .3), rnd(.2, .5), [.35, .6, .65], .7, { d: 1.6 }); } emit(GLOW, p, ZERO, .3, 3 * s, 6 * s, [1.6, 2.4, 2], .7); splash(p, 1.6 * s); }
  else {
    emit(GLOW, p, ZERO, .13, 4 * s, 7 * s, [5, 3.4, 1.8], .95); emit(RING, p, ZERO, .2, 2 * s, 8 * s, [1.5, 1.05, .7], .3);
    spray(9 + 6 * s | 0, p, 7 * s, 1.5, v => emit(FIRE, p, v, rnd(.45, 1.05), 1.1 * s, 3.9 * s, [3, 1.2, .3], 1, { d: 2.6 }));
    for (let i = 0; i < 3 + 2 * s; i++) emit(FIRE, p, tv.set(rnd(-2, 2) * s, rnd(4, 9) * s, rnd(-2, 2) * s), rnd(.7, 1.3), 1 * s, 3 * s, [2.4, .9, .22], .95, { d: 1.7 });
    spray(6 + 3 * s | 0, p, 6 * s, 3.5, v => emit(SMOKE, p, v, rnd(1.8, 3.8), 1.6 * s, 5.8 * s, [.12, .108, .1], .85, { d: 1.5 }));
    for (let i = 0; i < 3 + 3 * s; i++) emit(SMOKE, tv3.copy(p).addScaledVector(UP, i * .8 * s), tv.set(rnd(-1, 1), (3 + i * 1.5) * Math.sqrt(s), rnd(-1, 1)), rnd(3, 5.5), 1.5 * s, (4 + i * .5) * s, [.09, .082, .078], .8, { d: .55 });
    spray(20 * s + 6 | 0, p, 34 * Math.sqrt(s), 7, v => emit(STREAK, p, v, rnd(.35, 1.3), .06, .02, [7, 3.2, .9], 1, { g: 22, d: .8, st: .035 }));
    const g = gnd(p.x, p.z); if (p.y - g < 5 * s && p.y > g - 2) { emit(FLAT, tv3.set(p.x, g + .25, p.z), ZERO, .5, 2 * s, 14 * s, [.9, .75, .6], .35); for (let i = 0; i < 10; i++) { const a = i * .628 + rnd(0, .5); emit(SMOKE, tv3.set(p.x + Math.cos(a) * s, g + .8, p.z + Math.sin(a) * s), tv.set(Math.cos(a) * 15 * s, rnd(.4, 2), Math.sin(a) * 15 * s), rnd(1.2, 2.4), 1.2 * s, 3.6 * s, [.4, .37, .33], .5, { d: 2.3 }); }
      if (s > .7 && g > .5) for (let i = 0; i < 2 + s * 2; i++) { if (fires.length > (TOUCH ? 8 : 22)) fires.shift(); const a = rnd(0, 6.28), k = rnd(.3, 2.6) * s; fires.push({ x: p.x + Math.cos(a) * k, y: g + .2, z: p.z + Math.sin(a) * k, t: rnd(4, 10), s: rnd(.35, .8) * Math.min(s, 2) }); } }
    else if (g < .5 && p.y < 6 * s) splash(p, s);
  }
  debris(p, 6 * s | 0, 15 * Math.sqrt(s)); flash(p, [1, .55, .22], 130 * s, 48 * s, .34); shake.add(clamp(s * 14 / Math.max(d, 8), 0, 1)); if (!quiet) Snd.boom(clamp(s * 34 / Math.max(d, 24), .08, 1.1)); for (const h of hooks) h(p, s);
}
function after(dt) {
  for (let i = fires.length - 1; i >= 0; i--) { const e = fires[i]; e.t -= dt; if (e.t < 0) { fires.splice(i, 1); continue; } const k = Math.min(1, e.t / 2) * e.s; if (Math.random() < dt * 13) emit(FIRE, tv3.set(e.x + rnd(-.3, .3), e.y, e.z + rnd(-.3, .3)), tv.set(.3, rnd(1.4, 3), .1), rnd(.4, .8), .75 * k, .3 * k, [2.6, 1, .24], .95); if (Math.random() < dt * 3.5) emit(SMOKE, tv3.set(e.x, e.y + 1.2 * k, e.z), tv.set(.7, rnd(2, 3.4), .2), rnd(2, 3.4), .5 * k, 2.6 * k, [.1, .095, .09], .5); }
  for (let i = shed.length - 1; i >= 0; i--) { const e = shed[i], p = e.g.position; e.t += dt; if (e.t > e.life) { scene.remove(e.g); shed.splice(i, 1); continue; } const g = Math.max(gnd(p.x, p.z), -9);
    if (e.stand) { e.rest = Math.min(1, e.rest + dt * (.4 + e.rest * 3)); e.g.rotation.z = e.rest * e.rest * 1.35; p.y -= dt * (e.rest < 1 ? e.stand * .55 : e.t > e.life - 1.5 ? 2.5 : 0); if (e.rest >= 1 && !e.hit) { e.hit = 1; explode(p.clone(), e.bang); } if (Math.random() < dt * 14) emit(FIRE, tv3.copy(p).add(tv.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)).multiplyScalar(e.s)), tv.set(0, 3, 0), .6, .5 * e.s, 1.2 * e.s, [2.6, 1, .25], .9); }
    else if (!e.hit) { e.v.y -= 19 * dt; p.addScaledVector(e.v, dt); e.g.rotation.x += e.w.x * dt; e.g.rotation.y += e.w.y * dt; e.g.rotation.z += e.w.z * dt; trail(e, p, .9 * e.s, 2, [.09, .085, .08], .85); if (Math.random() < dt * 26) emit(FIRE, p, tv.copy(e.v).multiplyScalar(.3), rnd(.3, .6), .7 * e.s, 1.6 * e.s, [2.8, 1.1, .28], 1);
      let wall = 0; near(p.x, p.z, .4, q => { if (p.y > q.y0 && p.y < q.y1 - 1 && p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1) wall = 1; }); if (p.y < g + .4 * e.s || g < .5 && p.y < 0 || wall) { e.hit = 1; explode(p.clone(), e.bang); if (g < .5 && p.y < 1) { splash(p, 2.2 * e.s); e.t = e.life - 1.4; e.sink = 1; } else { p.y = Math.max(p.y, g + .35 * e.s); if (wall) e.t = e.life; else { decal(tv3.set(p.x, g, p.z), tv.set(0, -1, 0), 4 * e.s); e.t = Math.max(e.t, e.life - 7); } } } }
    else { p.y -= dt * (e.sink ? 5 : e.t > e.life - 1.5 ? 1.6 : 0); if (!e.sink && Math.random() < dt * 16) emit(FIRE, tv3.copy(p).add(tv.set(rnd(-.8, .8), .2, rnd(-.8, .8)).multiplyScalar(e.s)), tv.set(.2, 3, 0), .7, .7 * e.s, .25 * e.s, [2.6, 1, .25], .9); if (!e.sink && Math.random() < dt * 6) emit(SMOKE, p, tv.set(.6, 4, .2), 3, .7 * e.s, 3 * e.s, [.08, .075, .07], .7); } }
  for (let i = ribs.length - 1; i >= 0; i--) { const r = ribs[i]; r.live -= dt; for (const q of r.l) q.t += dt; while (r.l.length && r.l[0].t > r.life) r.l.shift(); if (!r.l.length && r.live < 0) { ribs.splice(i, 1); continue; }
    for (let k = 0; k < r.l.length; k++) { const q = r.l[k], n = r.l[k + 1] || (r.live > 0 ? { x: r.hx, y: r.hy, z: r.hz, t: 0 } : null); if (!n) continue; const u = q.t / r.life, dx = n.x - q.x, dy = n.y - q.y, dz = n.z - q.z; quad(6, q.x + dx * .5, q.y + dy * .5 + u * .5, q.z + dz * .5, r.w * (.35 + u * 1.3), r.c[0], r.c[1], r.c[2], r.a * (1 - u) * .98, q.k * 9, dx * 1.12, dy * 1.12, dz * 1.12); } }
}
export const sparks = (p, c = [6, 3.4, 1.1], cnt = 7) => { emit(GLOW, p, ZERO, .1, .9, 1.4, c, .8); spray(cnt, p, 13, 3, v => emit(STREAK, p, v, rnd(.15, .45), .035, .01, c, 1, { g: 20, st: .03 })); };

const O = new T.Object3D();
export function updateFx(dt, ground) {
  gnd = ground; after(dt);
  for (let i = ps.length - 1; i >= 0; i--) { const e = ps[i]; e.t += dt; const k = e.t / e.l; if (k >= 1) { pool.push(e); ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
    const f = Math.max(0, 1 - e.d * dt); e.vx *= f; e.vy = e.vy * f - e.g * dt; e.vz *= f; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    const s = e.s0 + (e.s1 - e.s0) * (1 - (1 - k) * (1 - k)), al = e.a * (e.k === SMOKE ? Math.min(1, k * 9) * (1 - k) : 1 - k * k);
    if (e.k === STREAK) quad(1, e.x, e.y, e.z, s, e.c[0], e.c[1], e.c[2], al, 0, e.vx * e.st || .001, e.vy * e.st, e.vz * e.st); else quad(e.k, e.x, e.y, e.z, s, e.c[0], e.c[1], e.c[2], al, e.r + e.w * e.t); }
  for (const e of lights) { e.t = Math.max(0, e.t - dt); e.l.intensity = e.i * (e.t / e.d) ** 2; }
  ds.forEach((e, i) => { if (e.l > 0) { e.l -= dt; e.v.y -= 24 * dt; e.p.addScaledVector(e.v, dt); e.r.addScaledVector(e.w, dt); const g = ground(e.p.x, e.p.z) + .15; if (e.p.y < g) { e.p.y = g; e.v.y *= -.35; e.v.x *= .6; e.v.z *= .6; e.w.multiplyScalar(.5); } if (e.l <= 0) e.p.y = -999; }
    O.position.copy(e.p); O.rotation.set(e.r.x, e.r.y, e.r.z); O.scale.setScalar(e.s * clamp(e.l * 2, .01, 1)); O.updateMatrix(); dm.setMatrixAt(i, O.matrix); }); dm.instanceMatrix.needsUpdate = true;
  shake.v = Math.max(0, shake.v - dt * 1.9);
}
export function flushFx() { mm.count = mc; mc = 0; mm.instanceMatrix.needsUpdate = true; geo.instanceCount = n; for (const k in A) { const a = geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * A[k]); a.needsUpdate = true; } n = 0; }
