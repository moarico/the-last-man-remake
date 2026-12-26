// The armour: the supplied static model gets a skeleton here, so it can run, fly, aim, kick and land.
import { T, V, damp, clamp, lerp, std, air, sstep } from './core.js';
import { Geo } from './space.js';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';

const S = .000889;                                // source units to metres: 2.05 m tall
export const J = { hips: [0, 1.1, 0], chest: [0, 1.245, 0], head: [0, 1.775, 0], armL: [-.24, 1.69, 0], foreL: [-.322, 1.39, 0], handL: [-.406, 1.158, 0], armR: [.24, 1.69, 0], foreR: [.322, 1.39, 0], handR: [.406, 1.158, 0],
  legL: [-.114, 1.1, 0], shinL: [-.159, .587, 0], footL: [-.18, .136, 0], legR: [.114, 1.1, 0], shinR: [.159, .587, 0], footR: [.18, .136, 0] };
export const PAR = { chest: 'hips', head: 'chest', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
export const NAMES = Object.keys(J), IX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

export const suit = { root: new T.Group(), body: new T.Group(), bone: {}, cur: {}, mats: {}, ready: false, aim: { L: 0, R: 0 }, dirL: V(0, 0, -1), dirR: V(0, 0, -1), mat: null };
suit.root.add(suit.body); suit.body.position.y = 1.1; const inner = new T.Group(); inner.position.y = -1.1; suit.body.add(inner);
for (const n of NAMES) { const b = suit.bone[n] = new T.Bone(), p = PAR[n]; b.position.set(...J[n]); if (p) { b.position.sub(V(...J[p])); suit.bone[p].add(b); } suit.cur[n] = V(); }
inner.add(suit.bone.hips);
for (const [n, b, p] of [['palmL', 'handL', [-.03, -.13, -.02]], ['palmR', 'handR', [.03, -.13, -.02]], ['bootL', 'footL', [0, -.13, .02]], ['bootR', 'footR', [0, -.13, .02]], ['core', 'chest', [0, .32, -.2]]]) { const o = suit[n] = new T.Object3D(); o.position.set(...p); suit.bone[b].add(o); }
for (const s of ['L', 'R']) { const o = suit['jet' + s] = new T.Object3D(); suit.bone['shin' + s].add(o); }

export const glow = { uCore: { value: 0 }, uJet: { value: 0 }, uPL: { value: 0 }, uPR: { value: 0 }, uChar: { value: 0 } };
/* Working parts bolted onto the rig: back air-brakes, calf vents, shoulder missile pods and hip flaps. They open and close with what the suit is doing. */
const parts = {}; {
  const RED_ = [.5, .035, .03], GLD = [.62, .42, .12], GUN = [.12, .125, .135], m = std({ vertexColors: true, metalness: .8, roughness: .3, envMapIntensity: 1.6 });
  const part = (n, bone, pos, build, axis = 'x') => { const g = new Geo(); build(g); const o = new T.Mesh(g.build(), m); o.castShadow = true; const h = new T.Group(); h.position.set(...pos); h.add(o); suit.bone[bone].add(h); parts[n] = { h, v: 0, axis }; if (n.startsWith('pod')) suit[n] = h; return h; };
  suit.flaps = v => { for (const n in parts) if (!n.startsWith('pod')) parts[n].h.visible = v; };
  suit.kickPod = k => { parts['pod' + k].v -= .13; };
  for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R';
    part('brake' + k, 'chest', [s * .085, .4, .152], g => { g.box(0, -.2, 0, .1, .2, .014, RED_); g.box(0, -.17, .006, .07, .13, .008, GLD); g.box(0, -.015, .002, .1, .02, .022, GUN); });
    part('brake2' + k, 'chest', [s * .075, .2, .135], g => { g.box(0, -.15, 0, .085, .15, .013, RED_); g.box(0, -.015, .002, .085, .018, .02, GUN); });
    part('calf' + k, 'shin' + k, [s * .012, -.1, .082], g => { g.box(0, -.17, 0, .07, .17, .012, RED_); g.box(0, -.15, .005, .045, .1, .008, GLD); g.box(0, -.012, .002, .072, .016, .018, GUN); });
    part('pod' + k, 'chest', [s * .185, .47, .045], g => { g.box(0, -.1, 0, .03, .12, .03, [.5, .5, .52]); g.box(0, 0, .0, .1, .085, .15, GUN); g.box(0, .083, .0, .108, .014, .16, RED_); g.box(s * .054, .0, .0, .012, .09, .155, RED_); g.box(0, -.012, 0, .108, .014, .16, GLD); for (let i = 0; i < 9; i++) { g.box((i % 3 - 1) * .029, .008 + (i / 3 | 0) * .026, -.077, .021, .019, .01, [.03, .03, .035]); g.box((i % 3 - 1) * .029, .013 + (i / 3 | 0) * .026, -.081, .01, .01, .012, [.75, .12, .04]); } }); }
}
function drive(dt, st) { const go = (n, t, k = 9) => { const p = parts[n]; p.v = damp(p.v, t, k, dt); return p; }; for (const s of ['L', 'R']) { go('brake' + s, st.brake || 0).h.rotation.x = -parts['brake' + s].v * 1.15; go('brake2' + s, st.brake || 0, 7).h.rotation.x = -parts['brake2' + s].v * .95; go('calf' + s, st.vent || 0).h.rotation.x = -parts['calf' + s].v * .62; const p = go('pod' + s, st.pod || 0, 11), up = clamp(p.v * 1.7, 0, 1), tip = clamp(p.v * 2.2 - 1.2, 0, 1); p.h.visible = p.v > .02; p.h.position.y = .34 + up * .27; p.h.rotation.set((1 - tip) * -1.15, 0, (s === 'L' ? 1 : -1) * .12 * tip); p.h.scale.setScalar(.55 + .55 * up); } }

function weigh(x, y, out) {                        // which plates follow which joint
  const s = x < 0 ? 'L' : 'R', a = Math.abs(x); out.length = 0; const add = (n, w) => { if (w > .003) out.push([IX[n], w]); };
  const xb = lerp(.252, .205, sstep(1.13, 1.36, y)), arm = y > .86 ? sstep(xb - .018, xb + .018, a) : 0;
  if (arm > 0) { const u = sstep(1.345, 1.435, y), h = 1 - sstep(1.125, 1.18, y); add('arm' + s, arm * u); add('fore' + s, arm * (1 - u) * (1 - h)); add('hand' + s, arm * (1 - u) * h); }
  const r = 1 - arm; if (r <= 0) return; const leg = (1 - sstep(1.0, 1.13, y - Math.max(0, .06 - a))) * r;
  if (leg > 0) { const th = sstep(.54, .635, y), ft = 1 - sstep(.115, .175, y); add('leg' + s, leg * th); add('shin' + s, leg * (1 - th) * (1 - ft)); add('foot' + s, leg * (1 - th) * ft); }
  const t = r - leg; if (t <= 0) return; const hd = a < .17 ? sstep(1.755, 1.8, y) : 0, ch = sstep(1.19, 1.31, y); add('head', t * hd); add('chest', t * (1 - hd) * ch); add('hips', t * (1 - hd) * (1 - ch));
}
/* Every armour in the collection is the same model in its own paint, with its own strengths. */
export const VARIANTS = [
  { id: 'mk7', n: 'Mark VII', t: 'The all-rounder', cost: 0, base: 1, a: [1, 1, 1], b: [1, 1, 1], hp: 1, dmg: 1, spd: 1, en: 1, msl: 0 },
  { id: 'night', n: 'Midnight', t: 'Fast and hard to spot', cost: 300, a: [.022, .025, .034], b: [.05, .3, .42], rough: 1.25, lit: [1, 4.4, 5.6], hp: .85, dmg: 1, spd: 1.22, en: 1.1, msl: 0, stealth: .5 },
  { id: 'cent', n: 'Centurion', t: 'Thick plates, heavy slam', cost: 650, a: [.5, .035, .03], b: [.62, .64, .68], rough: .8, hp: 1.6, dmg: 1.1, spd: .96, en: 1, msl: 0, slam: 2 },
  { id: 'arse', n: 'Arsenal', t: 'Missiles, and more missiles', cost: 1100, a: [.2, .215, .235], b: [.055, .06, .068], rough: 1.05, lit: [5.6, 1.2, .5], hp: 1.35, dmg: 1.2, spd: .95, en: 1, msl: 8 },
  { id: 'gold', n: 'Goldheart', t: 'A reactor that never sleeps', cost: 1800, a: [.78, .5, .13], b: [.34, .03, .025], rough: .72, hp: 1.1, dmg: 1.35, spd: 1.1, en: 1.8, msl: 2 }
];
export const asm = { uAsm: { value: 1 }, uSpread: { value: 1 } }, off = { uCore: { value: 0 }, uJet: { value: 0 }, uPL: { value: 0 }, uPR: { value: 0 }, uChar: { value: 0 } };
export function suitMat(v, GL, asm_ = asm) { const { map, mr, em } = suit.tex;
  const g_ = GL || glow, pal = new T.MeshPhysicalMaterial({ map, roughnessMap: mr, metalnessMap: mr, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 5, metalness: 1, roughness: .8, envMapIntensity: 1.7, bumpMap: map, bumpScale: 1.6, clearcoat: .8, clearcoatRoughness: .12, side: T.DoubleSide }); pal.defines = { ...pal.defines, RIM: '.55' };
  return air(pal, s => { Object.assign(s.uniforms, g_, asm_, { uA: { value: new T.Color(...v.a) }, uB: { value: new T.Color(...v.b) }, uVar: { value: v.base ? 0 : 1 }, uRf: { value: v.rough ?? 1 }, uRing: { value: v.big ? 4.2 : 2.05 }, uLit: { value: V(...(v.lit || [1.4, 3.6, 5.6])) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (v.big ? 'attribute vec3 aO; ' : '') + 'varying vec3 vO; varying float vLk; attribute vec4 aPl; uniform float uAsm,uRing,uT; mat3 pr(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.-c; return mat3(a.x*a.x*k+c,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.y*a.z*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c); }')
      /* Suit-up: every plate of the model is its own rigid piece, floating out along its own path until its turn comes to lock on. */
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nfloat pk=1.,pS=1.; mat3 pR=mat3(1.); vec3 pO=vec3(0.); vLk=0.; if(uAsm<1.){ float h1=fract(sin(dot(aPl.xyz,vec3(127.1,311.7,74.7)))*43758.5), h2=fract(h1*57.31), h3=fract(h1*131.7), r0=(uAsm*1.1-aPl.w)/.13; pk=clamp(r0,0.,1.); pS=smoothstep(-.8,-.45,r0);
        vec3 rd=vec3(aPl.x,0.,aPl.z*1.5); rd=length(rd)>.02?normalize(rd):vec3(0.,0.,h1>.5?1.:-1.); float an=atan(rd.x,rd.z); an=(floor(an/.5236)+.5)*.5236+(h2-.5)*.16; float R=uRing+h2*.12*uRing, seat=1.-smoothstep(.84,1.,pk);
        vec3 P0=vec3(sin(an)*R,-.25+.5*smoothstep(-.8,0.,r0)+h3*.22,cos(an)*R), P1=aPl.xyz+rd*.12*seat; float ex=smoothstep(.08,.84,pk), ey=smoothstep(.0,.62,pk); vec3 q=vec3(mix(P0.x,P1.x,ex),mix(P0.y,P1.y,ey),mix(P0.z,P1.z,ex)); q.xz+=vec2(rd.z,-rd.x)*sin(ex*3.1416)*.28*(h1>.5?1.:-1.); pO=q-aPl.xyz;
        float tw=1.-smoothstep(.12,.8,pk); pR=pr(vec3(0.,1.,0.),tw*(h1-.5)*3.+(1.-pk)*uT*.0)*pr(vec3(rd.z,0.,-rd.x),tw*(1.25+h3*.5)); vLk=smoothstep(.8,1.,r0)*smoothstep(1.9,1.,r0); pS*=mix(smoothstep(.55,1.15,distance((modelMatrix*vec4(q,1.)).xyz,cameraPosition)),1.,smoothstep(.6,.9,pk)); } objectNormal=pR*objectNormal;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (v.big ? 'vO=aO;' : 'vO=position;') + ' transformed=pR*(position-aPl.xyz)*pS+aPl.xyz+pO;');
    /* Light from the reactor, palms and boots spills over the plates around them, computed in the suit's own space. */
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nvarying vec3 vO; varying float vLk; uniform vec3 uA,uB,uLit; uniform float uVar,uRf; uniform float uCore,uJet,uPL,uPR,uChar;
      float spill(vec3 c,float k){ vec3 d=vO-c; return 1./(1.+dot(d,d)*k); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*.66,.14,.75); float lum=dot(diffuseColor.rgb,vec3(.33)); float redP=smoothstep(.02,.12,diffuseColor.r-diffuseColor.g*1.5); vec3 baseC=diffuseColor.rgb; float goldP=(1.-redP)*smoothstep(.02,.09,baseC.r-baseC.b); diffuseColor.rgb=mix(mix(baseC*1.2,vec3(.92,.5,.115)*clamp(.3+lum*1.25,.3,1.05),goldP),baseC*vec3(1.6,.62,.6),redP); if(uVar>.5){ float lr=clamp(baseC.r*2.6,.05,1.35), lg=clamp(lum*2.7,.05,1.35); diffuseColor.rgb=mix(mix(baseC*.75,uB*lg,goldP),uA*lr,redP); } roughnessFactor=clamp(roughnessFactor*uRf,.12,.9); float wear=smoothstep(.62,.78,texture2D(uNoise,vO.xy*3.1+vO.z).g)*smoothstep(.45,.6,texture2D(uNoise,vO.xy*17.).g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4),wear*.22); diffuseColor.rgb*=1.-uChar*smoothstep(.35,.7,texture2D(uNoise,vO.xy*1.7+.3).g);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(clamp(metalnessFactor,.45,.95),.96,goldP);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat cr=length((vO-vec3(0.,1.565,-.17)).xy); totalEmissiveRadiance*=.8+.2*sin(uT*2.3)+uCore*1.5; vec3 bl=vec3(.35,.8,1.25); float front=smoothstep(.12,-.1,vO.z);
        totalEmissiveRadiance+=diffuseColor.rgb*bl*(spill(vec3(0.,1.565,-.24),150.)*(1.1+uCore*7.)*front+(spill(vec3(-.18,-.02,.02),60.)+spill(vec3(.18,-.02,.02),60.))*uJet*2.2+spill(vec3(-.44,.98,-.02),90.)*uPL*3.+spill(vec3(.44,.98,-.02),90.)*uPR*3.);
        float ring=smoothstep(.009,.0,abs(cr-.036))+smoothstep(.026,.0,cr)*1.3; ring*=.75+.25*sin(atan(vO.y-1.565,vO.x)*10.+uT*2.); totalEmissiveRadiance+=uLit*ring*step(vO.z,-.1)*(1.+uCore*3.); totalEmissiveRadiance+=vec3(1.,2.4,4.)*vLk*(.006+.4*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.)); if(!gl_FrontFacing){ diffuseColor.rgb*=.12; totalEmissiveRadiance*=.1; }`);
  }, v.big ? 'suitB' : 'suit');
}
export function wear(v) { suit.v = v; if (!suit.skins) return; const m = suit.mats[v.id] ||= suitMat(v); suit.mat = m; suit.skins.forEach(q => q.material = m); }
/* A second copy that just stands there, for the glass cases and the hologram table. */
export function display(v, pose = 'hero', mat) {
  const bone = {}, root = new T.Group(), m = mat || suitMat(v, off, { uAsm: { value: 1 }, uSpread: { value: 0 } }); for (const n of NAMES) { const b = bone[n] = new T.Bone(), p = PAR[n]; b.position.set(...J[n]); if (p) { b.position.sub(V(...J[p])); bone[p].add(b); } const q = POSE[pose][n]; if (q) b.rotation.set(...q); } root.add(bone.hips);
  const inv = NAMES.map(n => new T.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2])), sk = new T.Skeleton(NAMES.map(n => bone[n]), inv); for (const q of suit.skins) { const o = new T.SkinnedMesh(q.geometry, m); o.castShadow = !mat; o.receiveShadow = !mat; o.bind(sk, new T.Matrix4()); o.boundingSphere = new T.Sphere(V(0, 1.05, 0), 1.3); root.add(o); } root.bone = bone; return root;
}
/* Which piece each vertex belongs to, and when that piece should lock on: boots first, then up the legs, body, arms, helmet, and the face plate last. */
export function plates(p, ix, to = p) {
  const N = p.length / 3, key = new Map(), w = new Uint32Array(N), u = new Uint32Array(N), out = new Float32Array(N * 4); for (let i = 0; i < N; i++) { u[i] = i; const k = Math.round(p[i * 3] * 4e4) + ',' + Math.round(p[i * 3 + 1] * 4e4) + ',' + Math.round(p[i * 3 + 2] * 4e4), h = key.get(k); if (h === undefined) { key.set(k, i); w[i] = i; } else w[i] = h; }
  const f = x => { while (u[x] !== x) x = u[x] = u[u[x]]; return x; }; for (let i = 0; i < ix.length; i += 3) { const a = f(w[ix[i]]); u[f(w[ix[i + 1]])] = a; u[f(w[ix[i + 2]])] = a; }
  const c = new Map(); for (let i = 0; i < N; i++) { const r = f(w[i]); let e = c.get(r); if (!e) c.set(r, e = [0, 0, 0, 0, 0, 0, 0]); for (let k = 0; k < 3; k++) { e[k] += p[i * 3 + k]; e[4 + k] += to[i * 3 + k]; } e[3]++; }
  for (const e of c.values()) { const x = e[0] / e[3], y = e[1] / e[3], z = e[2] / e[3], a = Math.abs(x), h = Math.abs(Math.sin(x * 913 + y * 377 + z * 151)) * .05; let o; if (y > 1.79) o = z < -.055 && y < 1.92 ? .9 : .78 + h; else if (y > .95 && a > .215) o = lerp(.72, .5, clamp((y - 1.05) / .6, 0, 1)) + h * .6; else o = clamp(y / 1.75, 0, 1) * .56 + h; for (let k = 0; k < 3; k++) e[k] = e[4 + k] / e[3]; e[3] = o; e.length = 4; }
  for (let i = 0; i < N; i++) out.set(c.get(f(w[i])), i * 4); return out;
}
export async function loadSuit(progress) {
  const res = await fetch('assets/suit.json'); if (!res.ok) throw new Error('suit ' + res.status);
  const rd = res.body.getReader(), parts = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / 4821643)); }
  const bin = Uint8Array.from(atob(JSON.parse(await new Blob(parts).text()).data), c => c.charCodeAt(0)).buffer, gl = await new Promise((a, b) => new GLTFLoader().parse(bin, '', a, b)); gl.scene.updateMatrixWorld(true);
  const tex = f => new T.TextureLoader().loadAsync('assets/' + f).then(t => { t.flipY = false; t.anisotropy = 8; return t; });
  const [map, mr, em] = await Promise.all(['suit_base.jpg', 'suit_mr.jpg', 'suit_em.jpg'].map(tex)); map.colorSpace = em.colorSpace = T.SRGBColorSpace;
  suit.tex = { map, mr, em }; suit.mat = suitMat(VARIANTS[0]);
  const skel = new T.Skeleton(NAMES.map(n => suit.bone[n])), v = V(), w = [];
  gl.scene.traverse(o => { if (!o.isMesh) return; const src = o.geometry, pa = src.attributes.position, na = src.attributes.normal, nm = new T.Matrix3().getNormalMatrix(o.matrixWorld), N = pa.count;
    const p = new Float32Array(N * 3), q = new Float32Array(N * 3), si = new Uint8Array(N * 4), sw = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); p[i * 3] = -v.x * S; p[i * 3 + 1] = v.y * S; p[i * 3 + 2] = -v.z * S; weigh(p[i * 3], p[i * 3 + 1], w); w.sort((a, b) => b[1] - a[1]); let t = 0; for (let k = 0; k < 4 && k < w.length; k++) t += w[k][1]; for (let k = 0; k < 4 && k < w.length; k++) { si[i * 4 + k] = w[k][0]; sw[i * 4 + k] = w[k][1] / t; }
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); q[i * 3] = -v.x; q[i * 3 + 1] = v.y; q[i * 3 + 2] = -v.z; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); g.setAttribute('uv', src.attributes.uv); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setIndex(src.index); g.setAttribute('aPl', new T.BufferAttribute(plates(p, src.index.array), 4));
    const m = new T.SkinnedMesh(g, suit.mat); (suit.skins ||= []).push(m); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; inner.add(m); m.bind(skel, new T.Matrix4()); });
  // inverse binds are taken in rig space, so the rig can sit anywhere when this runs
  NAMES.forEach((n, i) => skel.boneInverses[i].makeTranslation(-J[n][0], -J[n][1], -J[n][2]));
  suit.ready = true;
}
/* Poses are joint angles in radians: +x swings a limb forward; z lifts the right arm out, -z the left. */
const POSE = {
  stand: { armL: [.02, 0, .07], armR: [.02, 0, -.07], foreL: [.2, 0, 0], foreR: [.2, 0, 0] },
  crucis: { chest: [.03, 0, 0], head: [.02, 0, 0], armL: [.05, 0, -.62], armR: [.05, 0, .62], foreL: [.16, 0, -.12], foreR: [.16, 0, .12], legL: [0, 0, -.13], legR: [0, 0, .13] },
  hero: { chest: [.05, 0, 0], head: [-.03, .22, 0], armL: [-.06, 0, -.16], armR: [-.06, 0, .16], foreL: [.28, 0, 0], foreR: [.28, 0, 0], legL: [.03, 0, -.13], legR: [-.03, 0, .13], footL: [0, 0, .1], footR: [0, 0, -.1] },
  hover: { chest: [-.05, 0, 0], armL: [-.12, 0, -.3], armR: [-.12, 0, .3], foreL: [.25, 0, 0], foreR: [.25, 0, 0], handL: [-.7, 0, 0], handR: [-.7, 0, 0], legL: [.16, 0, -.06], legR: [-.06, 0, .06], shinL: [-.42, 0, 0], shinR: [-.2, 0, 0], footL: [-.45, 0, 0], footR: [-.45, 0, 0] },
  cruise: { chest: [.12, 0, 0], head: [.55, 0, 0], armL: [-.22, 0, -.06], armR: [-.22, 0, .06], foreL: [.1, 0, 0], foreR: [.1, 0, 0], handL: [-.5, 0, 0], handR: [-.5, 0, 0], legL: [-.05, 0, 0], legR: [.05, 0, 0], shinL: [-.12, 0, 0], shinR: [-.05, 0, 0], footL: [-.95, 0, 0], footR: [-.95, 0, 0] },
  boost: { chest: [.1, 0, 0], head: [.85, 0, 0], armL: [-.1, 0, .14], armR: [-.1, 0, -.14], handL: [-.25, 0, 0], handR: [-.25, 0, 0], legL: [-.02, 0, .05], legR: [-.02, 0, -.05], footL: [-1.15, 0, 0], footR: [-1.15, 0, 0] },
  land: { chest: [-.62, .25, 0], head: [.35, -.15, 0], armR: [.75, 0, -.12], foreR: [.12, 0, 0], armL: [-1.05, 0, -.75], foreL: [.35, 0, 0], legL: [1.75, 0, -.22], shinL: [-1.75, 0, 0], footL: [.15, 0, 0], legR: [.12, 0, .2], shinR: [-1.85, 0, 0], footR: [-.55, 0, 0] },
  fists: { chest: [.1, 0, 0], head: [.85, 0, 0], armL: [2.75, 0, .1], armR: [-.12, 0, -.12], foreL: [.05, 0, 0], handR: [-.2, 0, 0], legL: [-.02, 0, .05], legR: [-.02, 0, -.05], footL: [-1.15, 0, 0], footR: [-1.15, 0, 0] },
  brake: { chest: [-.12, 0, 0], head: [-.15, 0, 0], armL: [.85, 0, -.5], armR: [.85, 0, .5], foreL: [.35, 0, 0], foreR: [.35, 0, 0], handL: [1.1, 0, 0], handR: [1.1, 0, 0], legL: [.7, 0, -.1], legR: [.45, 0, .1], shinL: [-.6, 0, 0], shinR: [-.3, 0, 0], footL: [.1, 0, 0], footR: [.1, 0, 0] },
  carry: { chest: [-.05, 0, 0], head: [.25, 0, 0], armL: [1.05, 0, .12], armR: [1.05, 0, -.12], foreL: [.75, 0, 0], foreR: [.75, 0, 0], legL: [.1, 0, -.05], legR: [-.06, 0, .05], shinL: [-.3, 0, 0], shinR: [-.15, 0, 0], footL: [-.6, 0, 0], footR: [-.6, 0, 0] },
  dive: { chest: [.05, 0, 0], head: [.7, 0, 0], armL: [-.2, 0, .1], armR: [-.2, 0, -.1], legL: [0, 0, .05], legR: [0, 0, -.05], footL: [-1.1, 0, 0], footR: [-1.1, 0, 0] },
  kick: { chest: [.25, 0, 0], armL: [-.7, 0, -.7], armR: [-.7, 0, .7], foreL: [.6, 0, 0], foreR: [.6, 0, 0], legR: [1.5, 0, 0], shinR: [-.05, 0, 0], footR: [-.5, 0, 0], legL: [-.1, 0, 0], shinL: [-1.5, 0, 0] },
  punch: { chest: [-.1, .5, 0], head: [.1, -.4, 0], armR: [1.75, 0, -.1], foreR: [.1, 0, 0], armL: [-.7, 0, -.4], foreL: [1.6, 0, 0], legL: [.3, 0, -.1], legR: [-.5, 0, .1], shinL: [-.5, 0, 0], shinR: [-.6, 0, 0], footL: [-.5, 0, 0], footR: [-.7, 0, 0] },
  beam: { chest: [.16, 0, 0], armL: [-.5, 0, -.55], armR: [-.5, 0, .55], foreL: [.5, 0, 0], foreR: [.5, 0, 0], legL: [.2, 0, -.12], legR: [-.2, 0, .12], shinL: [-.3, 0, 0], shinR: [-.3, 0, 0] }
};
const Z = [0, 0, 0], qa = new T.Quaternion(), qb = new T.Quaternion(), dv = V(), REST = { L: V(-.298, -.955, 0), R: V(.298, -.955, 0) };
let phase = 0;
/* st: {pose, run 0..1, pitch, roll, drop, rate} */
export function animate(dt, st, t) {
  const p = POSE[st.pose], k = st.rate || 9; phase += dt * (5.2 + st.run * 7.4) * (st.run > .03 ? 1 : 0);
  const s = Math.sin(phase), c = Math.cos(phase), r = st.run, run = r > .03 && {
    chest: [-.12 - .22 * r, s * .16 * r, 0], head: [.1 + .16 * r, -s * .1, 0], legL: [s * (.45 + .5 * r) + .1, 0, 0], legR: [-s * (.45 + .5 * r) + .1, 0, 0], shinL: [-.2 - Math.max(0, c) * (.7 + .9 * r), 0, 0], shinR: [-.2 - Math.max(0, -c) * (.7 + .9 * r), 0, 0],
    footL: [-.1 + s * .3, 0, 0], footR: [-.1 - s * .3, 0, 0], armL: [-s * (.35 + .5 * r), 0, .02], armR: [s * (.35 + .5 * r), 0, -.02], foreL: [.5 + r * .9, 0, 0], foreR: [.5 + r * .9, 0, 0] };
  for (const n of NAMES) { const q = (run || p)[n] || Z, u = suit.cur[n], kk = run ? 18 : k; u.x = damp(u.x, q[0], kk, dt); u.y = damp(u.y, q[1], kk, dt); u.z = damp(u.z, q[2], kk, dt); suit.bone[n].rotation.set(u.x, u.y, u.z); }
  if (!run) { suit.bone.chest.rotation.x += Math.sin(t * 1.7) * .012; const lx = st.lx || 0, lz = st.lz || 0; if (st.fly) { const B = suit.bone; B.legL.rotation.z += -lx * .2; B.legR.rotation.z += -lx * .2; B.legL.rotation.x += lz * .25 + Math.sin(t * 9) * .012; B.legR.rotation.x += -lz * .1; B.armL.rotation.z += lx * .22; B.armR.rotation.z += lx * .22; B.chest.rotation.y += -(st.yawr || 0) * .22; B.head.rotation.y += (st.yawr || 0) * .3; B.footL.rotation.x += Math.sin(t * 5.1) * .05; B.footR.rotation.x += Math.sin(t * 4.3) * .05; } if (st.pose === 'hover' || st.pose === 'carry') { suit.body.position.y += Math.sin(t * 1.9) * .0018; suit.bone.legL.rotation.x += Math.sin(t * 2.1) * .05; suit.bone.legR.rotation.x -= Math.sin(t * 1.8) * .05; } }
  suit.body.rotation.x = damp(suit.body.rotation.x, st.pitch, st.spin ? 60 : 6.5, dt); { const R = suit.body.rotation, wrap = v => Math.atan2(Math.sin(v), Math.cos(v)); R.z = st.spinZ ?? damp(wrap(R.z), st.roll, 5, dt); R.y = st.spinY ?? damp(wrap(R.y), st.bank || 0, 5.5, dt); }
  suit.body.position.y = damp(suit.body.position.y, 1.1 - st.drop - (run ? Math.abs(c) * .05 * r : 0), 16, dt);
  drive(dt, st); suit.root.updateMatrixWorld(true);
  for (const h of ['L', 'R']) { const w = suit.aim[h] = Math.max(0, suit.aim[h] - dt * 2.2), f = clamp(w * 2.5, 0, 1); if (f <= 0) continue;   // raise the firing arm to the target
    const b = suit.bone['arm' + h]; b.parent.getWorldQuaternion(qa).invert(); dv.copy(h === 'L' ? suit.dirL : suit.dirR).applyQuaternion(qa).normalize(); qb.setFromUnitVectors(REST[h], dv); b.quaternion.slerp(qb, f);
    suit.bone['fore' + h].rotation.x *= 1 - f; suit.bone['hand' + h].rotation.set(lerp(suit.bone['hand' + h].rotation.x, 1.15, f), 0, 0); }
  suit.root.updateMatrixWorld(true);
}
