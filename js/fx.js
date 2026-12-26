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
    else if(vK<3.5||vK>4.5){ a=smoothstep(.72,.93,r)*smoothstep(1.,.95,r)+.12*smoothstep(.3,.95,r)*step(r,.97); }   // ring
    else { vec2 u=vU*.2+vC.a*5.; float n=texture2D(uNoise,u).r*.5+texture2D(uNoise,u*3.3).g*.6; float d=smoothstep(1.05,.0,r+(.5-n)*1.3); a=d; c=mix(vec3(.5,.06,.01),c,d)*(.4+d*d*2.6); cover=.25; } // fire
    float al=vK>1.5&&vK<2.5||vK>3.5&&vK<4.5?clamp(vC.a,0.,1.):vC.a; a*=al; if(a<.003) discard;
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
const dg = new Geo(); dg.box(0, -.25, 0, .7, .5, .35, [.09, .09, .1]); dg.box(.2, -.1, .2, .3, .3, .5, [.16, .15, .14]);
const DN = TOUCH ? 40 : 110, dm = new T.InstancedMesh(dg.build(), std({ vertexColors: true, metalness: .6, roughness: .6 }), DN), ds = Array.from({ length: DN }, () => ({ p: V(0, -999, 0), v: V(), r: V(), w: V(), l: 0, s: 1 })); let dc = 0; dm.frustumCulled = false; dm.castShadow = true; scene.add(dm);
export function debris(p, cnt, pw) { for (let i = 0; i < cnt; i++) { const e = ds[dc = (dc + 1) % DN]; e.p.copy(p); const a = rnd(0, 6.28); e.v.set(Math.cos(a) * rnd(.2, 1), rnd(.2, 1.1), Math.sin(a) * rnd(.2, 1)).multiplyScalar(pw); e.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); e.l = rnd(1.5, 3.5); e.s = rnd(.2, .8); } }

/* ---------- scorch and crack decals: a ring buffer, so old damage quietly gives way to new ---------- */
const DM = TOUCH ? 40 : 110; let dn2 = 0; const dcv = document.createElement('canvas'); dcv.width = dcv.height = 256; { const g = dcv.getContext('2d'), q = g.createRadialGradient(128, 128, 6, 128, 128, 88); q.addColorStop(0, 'rgba(8,8,9,.95)'); q.addColorStop(.35, 'rgba(14,13,13,.75)'); q.addColorStop(1, 'rgba(20,18,17,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(215,228,235,.75)'; for (let i = 0; i < 19; i++) { let a = i / 19 * 6.28 + Math.random() * .3, x = 128, y = 128; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); const n = 3 + Math.random() * 5; for (let k = 0; k < n; k++) { a += (Math.random() - .5) * .7; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); } g.stroke(); } }
const dtx = new T.CanvasTexture(dcv); dtx.colorSpace = T.SRGBColorSpace; const dcm = new T.InstancedMesh(new T.PlaneGeometry(1, 1), std({ map: dtx, transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), DM); dcm.frustumCulled = false; dcm.count = 0; dcm.renderOrder = 1; scene.add(dcm); const DO = new T.Object3D(), dnrm = V();
export function decal(p, d, size) { let best = .9, n = null; near(p.x, p.z, .7, q => { if (p.y < q.y0 - .7 || p.y > q.y1 + .7) return; for (const [e, x, y, z] of [[p.x - q.x0, -1, 0, 0], [q.x1 - p.x, 1, 0, 0], [p.z - q.z0, 0, 0, -1], [q.z1 - p.z, 0, 0, 1], [q.y1 - p.y, 0, 1, 0]]) if (Math.abs(e) < best && d.x * x + d.y * y + d.z * z < .05) { best = Math.abs(e); n = dnrm.set(x, y, z); } }); if (!n) { if (d.y < -.3) n = dnrm.set(0, 1, 0); else return null; }
  DO.position.copy(p).addScaledVector(n, .05); DO.up.set(n.y ? 1 : 0, n.y ? 0 : 1, 0); DO.lookAt(DO.position.x + n.x, DO.position.y + n.y, DO.position.z + n.z); DO.rotateZ(Math.random() * 6); DO.scale.setScalar(size * (1.1 + Math.random() * .5)); DO.updateMatrix(); dcm.setMatrixAt(dn2 = (dn2 + 1) % DM, DO.matrix); dcm.count = Math.max(dcm.count, dn2 + 1); dcm.instanceMatrix.needsUpdate = true; return n; }
export let pop = null; export const setPop = f => { pop = f; };
export const shake = { v: 0, add(a) { this.v = Math.min(1.1, Math.max(this.v, a)); } };
export const ZERO = V(), hooks = [];
export function explode(p, s = 1, quiet) {
  const d = p.distanceTo(camera.position);
  emit(GLOW, p, ZERO, .14, 4.5 * s, 9 * s, [4.6, 3, 1.5], .9); emit(RING, p, ZERO, .4, 2 * s, 17 * s, [2.4, 1.3, .6], .8);
  spray(8 + 5 * s | 0, p, 6 * s, 1.5, v => emit(FIRE, p, v, rnd(.4, .85), 1.4 * s, 4.6 * s, [2.8, 1.25, .35], 1, { d: 2.4 }));
  spray(7 + 4 * s | 0, p, 5 * s, 3, v => emit(SMOKE, p, v, rnd(1.6, 3.6), 1.8 * s, 6.5 * s, [.17, .15, .14], .72, { d: 1.4 }));
  spray(22 * s | 0, p, 34 * Math.sqrt(s), 7, v => emit(STREAK, p, v, rnd(.35, 1.1), .06, .02, [7, 3.2, .9], 1, { g: 22, d: .8, st: .035 }));
  debris(p, 6 * s | 0, 15 * Math.sqrt(s)); flash(p, [1, .55, .22], 230 * s, 48 * s, .38); shake.add(clamp(s * 14 / Math.max(d, 8), 0, 1)); if (!quiet) Snd.boom(clamp(s * 34 / Math.max(d, 24), .08, 1.1)); for (const h of hooks) h(p, s);
}
export const sparks = (p, c = [6, 3.4, 1.1], cnt = 7) => { emit(GLOW, p, ZERO, .1, .9, 1.4, c, .8); spray(cnt, p, 13, 3, v => emit(STREAK, p, v, rnd(.15, .45), .035, .01, c, 1, { g: 20, st: .03 })); };

const O = new T.Object3D();
export function updateFx(dt, ground) {
  for (let i = ps.length - 1; i >= 0; i--) { const e = ps[i]; e.t += dt; const k = e.t / e.l; if (k >= 1) { pool.push(e); ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
    const f = Math.max(0, 1 - e.d * dt); e.vx *= f; e.vy = e.vy * f - e.g * dt; e.vz *= f; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    const s = e.s0 + (e.s1 - e.s0) * (1 - (1 - k) * (1 - k)), al = e.a * (e.k === SMOKE ? Math.min(1, k * 9) * (1 - k) : 1 - k * k);
    if (e.k === STREAK) quad(1, e.x, e.y, e.z, s, e.c[0], e.c[1], e.c[2], al, 0, e.vx * e.st || .001, e.vy * e.st, e.vz * e.st); else quad(e.k, e.x, e.y, e.z, s, e.c[0], e.c[1], e.c[2], al, e.r + e.w * e.t); }
  for (const e of lights) { e.t = Math.max(0, e.t - dt); e.l.intensity = e.i * (e.t / e.d) ** 2; }
  ds.forEach((e, i) => { if (e.l > 0) { e.l -= dt; e.v.y -= 24 * dt; e.p.addScaledVector(e.v, dt); e.r.addScaledVector(e.w, dt); const g = ground(e.p.x, e.p.z) + .15; if (e.p.y < g) { e.p.y = g; e.v.y *= -.35; e.v.x *= .6; e.v.z *= .6; e.w.multiplyScalar(.5); } if (e.l <= 0) e.p.y = -999; }
    O.position.copy(e.p); O.rotation.set(e.r.x, e.r.y, e.r.z); O.scale.setScalar(e.s * clamp(e.l * 2, .01, 1)); O.updateMatrix(); dm.setMatrixAt(i, O.matrix); }); dm.instanceMatrix.needsUpdate = true;
  shake.v = Math.max(0, shake.v - dt * 1.9);
}
export function flushFx() { geo.instanceCount = n; for (const k in A) { const a = geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * A[k]); a.needsUpdate = true; } n = 0; }
