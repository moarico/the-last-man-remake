// Core: maths, settings, renderer, shared shader environment, post, audio, save.
import * as T from 'three';
import { UnrealBloomPass } from '../lib/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from '../lib/postprocessing/Pass.js';

export { T };
export const $ = id => document.getElementById(id);
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const rnd = (a, b) => a + Math.random() * (b - a);
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export function rng(seed) {                      // the city is the same city every time
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const TOUCH = matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints > 0;

/* ---------- save + settings ---------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: play on */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* same */ } }
};
export const Save = { read: () => store.get('ironman.v1'), write: o => store.set('ironman.v1', o), clear: () => store.del('ironman.v1') };
export const cfg = Object.assign({ q: TOUCH ? 'low' : 'med', sens: 1, vol: .7, inv: false }, store.get('ironman.cfg'));
export const saveCfg = () => store.set('ironman.cfg', cfg);
export const QUAL = {
  low:  { dpr: 1.15, post: TOUCH, msaa: 0, shadow: 1024, grass: 4000,  mirror: 0, rays: 0, ao: 0, ssr: 0, cloud: 768, detail: 170, cars: 150, peds: 50 },
  med:  { dpr: 1.4,  post: true, msaa: 2, shadow: 2048, grass: 14000, mirror: TOUCH ? 0 : 384, rays: TOUCH ? 0 : 14, ao: TOUCH ? 0 : 8, ssr: TOUCH ? 0 : 18, cloud: 1536, detail: 300, cars: 300, peds: 120 },
  high: { dpr: 2,    post: true, msaa: 4, shadow: 4096, grass: 32000, mirror: 768, rays: 24, ao: 14, ssr: 30, cloud: 2048, detail: 460, cars: 420, peds: 220 }
};
export const Q = () => QUAL[cfg.q];

/* ---------- renderer ---------- */
export const renderer = new T.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.NoToneMapping;
export const scene = new T.Scene();
export const camera = new T.PerspectiveCamera(68, 1, .15, 5000);
scene.fog = new T.FogExp2(0xffffff, .001);

/* ---------- uniforms every material shares ---------- */
export const G = {
  uT: { value: 0 }, uSun: { value: V(-.8, .25, .5) }, uSunC: { value: new T.Color() }, uZen: { value: new T.Color() },
  uHor: { value: new T.Color() }, uHaze: { value: new T.Color() }, uNight: { value: 0 }, uDens: { value: .00085 },
  uNoise: { value: null }, uUnder: { value: 0 }, uWet: { value: 0 }, uCells: { value: null }, uCl0: { value: null }, uCl1: { value: null }, uClM: { value: 0 }, uBolt: { value: 0 }
};
(function noiseTex() {                            // tileable fbm, two scales
  const N = 256, r = rng(7), d = new Uint8Array(N * N * 4), lat = {};
  const L = (o, p) => lat[o + '_' + p] ||= Float32Array.from({ length: p * p }, r);
  const vn = (o, p, x, y) => { const g = L(o, p), fx = x * p / N, fy = y * p / N, i = fx | 0, j = fy | 0;
    let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const i1 = (i + 1) % p, j1 = (j + 1) % p;
    return lerp(lerp(g[j * p + i], g[j * p + i1], u), lerp(g[j1 * p + i], g[j1 * p + i1], u), v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    d[k] = 255 * (vn(0, 4, x, y) * .5 + vn(0, 8, x, y) * .27 + vn(0, 16, x, y) * .14 + vn(0, 32, x, y) * .09);
    d[k + 1] = 255 * (vn(1, 16, x, y) * .5 + vn(1, 32, x, y) * .3 + vn(1, 64, x, y) * .2);
    d[k + 2] = 255 * r(); d[k + 3] = 255;
  }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4; t.needsUpdate = true; G.uNoise.value = t;
})();

export const CITY = 429;                          // half extent of the street grid
export const CELL = 78, SHORE = 276;
export const LAB = { x: -215, z: -640, r: 30, y: 34, top: 50, shaft: 7 };   // the facility under the plateau
/* Ground height. The JS and GLSL versions must stay identical: grass, water and roads use the GLSL one. */
const ab = Math.abs, sn = Math.sin;
export function terrain(x, z) {
  const s1 = sn(x * .0052 + 1.7 * sn(z * .0041)), s2 = sn(x * .0131 + z * .0092 + 2 * sn(x * .004)), r = 1.02 - Math.sqrt(s1 * s1 + .02), q = 1.02 - Math.sqrt(s2 * s2 + .02);
  let h = 4 - 9 * sstep(SHORE - 2, SHORE + 5, z) - 14 * sstep(290, 450, z) + 24 * sstep(960, 1010, z);
  h += sstep(500, 860, -z) * (22 + 118 * r * (.4 + .6 * r) + 62 * q * r + 9 * sn(x * .041 + 3 * q) * sn(z * .037 + 3 * r)) + sstep(760, 1400, ab(x)) * (1 - sstep(120, 280, z)) * (20 + 110 * r * q);
  h = lerp(h, 62, (1 - sstep(95, 165, ab(x + 170))) * sstep(512, 523, -z) * (1 - sstep(735, 800, -z)));
  return h - 10 * (1 - sstep(16, 25, Math.hypot(x + 170, z + 490)));
}
export const inLab = (x, z) => ab(x - LAB.x) < LAB.r && ab(z - LAB.z) < LAB.r;
export const ground = (x, z) => inLab(x, z) ? LAB.y : terrain(x, z);
export const GLSL = `
uniform float uT,uNight,uDens,uUnder,uWet,uClM,uBolt; uniform vec3 uSun,uSunC,uZen,uHor,uHaze; uniform sampler2D uNoise,uCells,uCl0,uCl1;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ground(vec2 p){ float s1=sin(p.x*.0052+1.7*sin(p.y*.0041)), s2=sin(p.x*.0131+p.y*.0092+2.*sin(p.x*.004)), r=1.02-sqrt(s1*s1+.02), q=1.02-sqrt(s2*s2+.02);
  float h=4.-9.*smoothstep(274.,281.,p.y)-14.*smoothstep(290.,450.,p.y)+24.*smoothstep(960.,1010.,p.y);
  h+=smoothstep(500.,860.,-p.y)*(22.+118.*r*(.4+.6*r)+62.*q*r+9.*sin(p.x*.041+3.*q)*sin(p.y*.037+3.*r))+smoothstep(760.,1400.,abs(p.x))*(1.-smoothstep(120.,280.,p.y))*(20.+110.*r*q);
  h=mix(h,62.,(1.-smoothstep(95.,165.,abs(p.x+170.)))*smoothstep(512.,523.,-p.y)*(1.-smoothstep(735.,800.,-p.y)));
  return h-10.*(1.-smoothstep(16.,25.,distance(p,vec2(-170.,-490.)))); }
float inCity(vec2 p){ return step(abs(p.x),438.)*step(-438.,p.y)*step(p.y,273.); }
float cellType(vec2 p){ return floor(texture2D(uCells,(floor((p+39.)/78.)+vec2(8.5))/16.).r*255.+.5); }
/* Street lamps are analytic: one pool of light every 26 m on both kerbs, with no light objects to pay for. */
float lamps(vec3 w){ vec2 q=abs(mod(w.xz+39.,78.)-39.), e=39.-q; vec2 a=abs(mod(w.xz+13.,26.)-13.); float k=max(w.y-4.,0.);
  float d1=(e.x-9.6)*(e.x-9.6)+a.y*a.y, d2=(e.y-9.6)*(e.y-9.6)+a.x*a.x; float h2=(7.5-min(k,7.5)); h2*=h2;
  return (1./(1.+(d1+h2*.35)*.075)+1./(1.+(d2+h2*.35)*.075))*(1.-smoothstep(9.,20.,k))*inCity(w.xz); }
vec3 skyBase(vec3 d){ float h=max(d.y,0.), s=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-h*4.2)); c=mix(c,uHaze,(pow(s,6.)*.75+pow(s,2.)*.12)*exp(-h*3.4)); return c+uSunC*(pow(s,220.)*.3+pow(s,24.)*.028); }
vec4 clouds(vec3 d){ if(d.y<.012) return vec4(0.); vec2 u=vec2(atan(d.z,d.x)*.1591549+.5,sqrt((d.y-.01)/.99)); return mix(texture2D(uCl0,u),texture2D(uCl1,u),uClM); }
vec3 airFog(vec3 col, vec3 wp, vec3 cam){ vec3 v=wp-cam; float d=length(v); vec3 r=v/max(d,.001);
  if(uUnder>.5){ return mix(col*vec3(.45,.8,.85),vec3(.012,.085,.1)*(1.-uNight*.7),1.-exp(-d*.03)); }
  float a=1.-exp(-d*uDens*mix(1.5,.5,clamp(max(wp.y,cam.y*.6)/200.,0.,1.)));
  vec3 f=mix(mix(uHor,uZen,.18)*.88,uHaze,pow(max(dot(r,uSun),0.),6.)*.55)+uBolt*.06; return mix(col,f,a); }`;
/* Swap three's fog for one that glows toward the sun, thins with altitude and turns teal underwater. */
T.ShaderChunk.fog_pars_vertex = 'varying vec3 vWP;';
T.ShaderChunk.fog_vertex = `{ vec4 fw=vec4(transformed,1.);
#ifdef USE_INSTANCING
 fw=instanceMatrix*fw;
#endif
 vWP=(modelMatrix*fw).xyz; }`;
T.ShaderChunk.fog_pars_fragment = 'varying vec3 vWP;\n' + GLSL;
T.ShaderChunk.fog_fragment = `
#ifdef STANDARD
if(uNight>.02){ float ty=cellType(vWP.xz); vec3 lc=vec3(1.,.74,.42); if(ty>3.5&&ty<4.5) lc=mix(vec3(.95,.2,.75),vec3(.15,.75,1.),step(.5,hash(floor(vWP.xz/26.+.5)))); gl_FragColor.rgb+=diffuseColor.rgb*lamps(vWP)*uNight*lc*1.5; }
#endif
gl_FragColor.rgb=airFog(gl_FragColor.rgb,vWP,cameraPosition);`;
export function air(mat, patch, key) {            // every lit material passes through here
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, G); if (patch) patch(s); };
  mat.customProgramCacheKey = () => key || 'air';
  return mat;
}
export const std = (o, patch, key) => air(new T.MeshStandardMaterial(o), patch, key);

/* ---------- post: scene -> occlusion -> wet-road reflections -> bloom -> grade ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uIP,uP; uniform vec2 uPx; varying vec2 vUv;
  float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  vec3 vpos(vec2 u){ vec4 q=uIP*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return q.xyz/q.w; }
  vec3 vnor(vec2 u,vec3 p){ vec3 a=vpos(u+vec2(uPx.x,0.))-p,b=p-vpos(u-vec2(uPx.x,0.)),c=vpos(u+vec2(0.,uPx.y))-p,d=p-vpos(u-vec2(0.,uPx.y)); return normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)); }`;
const sm = (u, f, d) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, defines: d, depthTest: false, depthWrite: false });
const cam = { uIP: { value: new T.Matrix4() }, uP: { value: new T.Matrix4() }, uPx: { value: new T.Vector2() }, tDepth: { value: null }, uCW: { value: new T.Matrix4() } };
const aoM = n => sm({ ...cam }, `${DEPTH} void main(){ if(texture2D(tDepth,vUv).r>.99999){ gl_FragColor=vec4(1.); return; } vec3 p=vpos(vUv),n=vnor(vUv,p); float R=clamp(-p.z*.035,.35,3.2), o=0., r0=h(gl_FragCoord.xy)*6.283;
  for(int i=0;i<N;i++){ float f=(float(i)+.5)/float(N), a=r0+float(i)*2.39996; vec3 s=vec3(cos(a),sin(a),0.)*sqrt(f); s=s-n*dot(s,n)+n*(.25+.6*f); vec3 q=p+s*R; vec4 c=uP*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; float z=vpos(u).z; float dz=z-q.z; o+=step(.02*R,dz)*smoothstep(R*2.2,R*.4,dz)*step(abs(u.x-.5),.5)*step(abs(u.y-.5),.5); }
  gl_FragColor=vec4(1.-o/float(N)); }`, { N: n });
const mixM = (ao, ssr) => sm({ ...cam, ...G, tC: { value: null }, tA: { value: null } }, `${GLSL}\n${DEPTH} uniform sampler2D tC,tA; uniform mat4 uCW;
  void main(){ vec3 col=texture2D(tC,vUv).rgb; float dz=texture2D(tDepth,vUv).r;
  #if AO>0 || SSR>0
  if(dz<.99999 && uUnder<.5){ vec3 p=vpos(vUv); vec3 w=(uCW*vec4(p,1.)).xyz; float fogK=exp(-length(p)*.0016);
    #if AO>0
    float a=0.,t=0.; for(int i=-1;i<=2;i++) for(int j=-1;j<=2;j++){ vec2 u=vUv+(vec2(float(i),float(j))-.5)*uPx*2.; float q=1./(1.+abs(vpos(u).z-p.z)*3.); a+=texture2D(tA,u).r*q; t+=q; } a/=t; col*=mix(1.,a*a,.72*fogK);
    #endif
    #if SSR>0
    if(uWet>.02 && w.y<4.35 && w.y>3.6 && inCity(w.xz)>.5){ vec3 n=vnor(vUv,p); vec3 wn=normalize(mat3(uCW)*n); if(wn.y>.9){ float pd=smoothstep(.36,.62,texture2D(uNoise,w.xz*.021).g+uWet*.22); vec3 up=normalize((vec4(0.,1.,0.,0.)*uCW).xyz); vec2 rp=(texture2D(uNoise,w.xz*.35+uT*.05).rg-.5)*.05*(1.-pd*.6); vec3 nn=normalize(up+vec3(rp,0.)); vec3 v=normalize(p), r=reflect(v,nn);
      float st=.35+h(gl_FragCoord.xy+uT*13.)*.4; vec3 q=p; vec3 hit=vec3(0.); float ok=0.; for(int i=0;i<SSR;i++){ q+=r*st; st*=1.19; vec4 c=uP*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.x>1.||u.y>1.||u.y<0.) break; float z=vpos(u).z; if(z>q.z+.05 && z<q.z+st*1.6+.6){ hit=texture2D(tC,u).rgb; vec2 e=smoothstep(.5,.4,abs(u-.5)); ok=e.x*e.y; break; } }
      float fr=.05+.95*pow(1.-max(dot(-v,up),0.),4.); vec3 wr=(uCW*vec4(r,0.)).xyz; vec3 sk=skyBase(normalize(vec3(wr.x,abs(wr.y),wr.z)))*.5; col=mix(col,mix(sk*(1.-ok)+hit*ok,col,ok>0.?0.:.6),clamp(fr*1.5+.1,0.,.85)*uWet*(.35+.65*pd)*fogK); } }
    #endif
  }
  #endif
  gl_FragColor=vec4(min(col,vec3(5.)),1.); }`, { AO: ao, SSR: ssr });
const finalM = rays => sm({ tDiffuse: { value: null }, uSpd: { value: 0 }, uHurt: { value: 0 }, uUnd: { value: 0 }, uTm: { value: 0 }, uSP: { value: new T.Vector3() }, uRay: { value: 0 }, uAsp: { value: 1 }, uFl: { value: 0 }, uExp: { value: 1 }, uRain: { value: 0 }, uBars: { value: 0 } },
  `uniform sampler2D tDiffuse; uniform float uSpd,uHurt,uUnd,uTm,uRay,uAsp,uFl,uExp,uRain,uBars; uniform vec3 uSP; varying vec2 vUv;
  vec3 aces(vec3 x){ x*=.6; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ if(abs(vUv.y-.5)>.5-uBars*.11){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec2 uv=vUv, c=uv-.5; float r=dot(c,c);
    if(uUnd>.5) uv+=vec2(sin(uv.y*22.+uTm*2.),cos(uv.x*18.+uTm*1.7))*.0022;
    if(uRain>.01){ vec2 g=uv*vec2(uAsp*14.,9.); vec2 id=floor(g); vec2 f=fract(g)-.5; float k=h(id), t=fract(uTm*.35+k); vec2 o=(vec2(h(id+3.),h(id+5.))-.5)*.6; float d=length((f-o)*vec2(1.,.8)); float m=smoothstep(.09*(1.-t),.0,d)*step(.8,k); uv+=(f-o)*m*uRain*.35; }
    vec3 col=texture2D(tDiffuse,uv).rgb; float s=uSpd*r;
    if(s>.006){ float n=h(uv+fract(uTm)); vec3 a=vec3(0.); for(int i=0;i<10;i++){ a+=texture2D(tDiffuse,uv-c*(float(i)+n*.7)*s*.019).rgb; } col=mix(col,a/10.,smoothstep(.006,.05,s)); }
    else { vec2 o=c*r*(.0016+uHurt*.03); col.r=mix(col.r,texture2D(tDiffuse,uv+o).r,.6); col.b=mix(col.b,texture2D(tDiffuse,uv-o).b,.6); }
    #if RAYS>0
    if(uRay>.01){ vec2 d=(uSP.xy-uv)/float(RAYS)*.8; vec2 p=uv+d*h(uv*1.7+fract(uTm)); float w=1.; vec3 a=vec3(0.);
      for(int i=0;i<RAYS;i++){ vec3 q=min(texture2D(tDiffuse,p).rgb,vec3(5.)); vec2 e=(p-uSP.xy)*vec2(uAsp,1.); a+=q*step(abs(p.x-.5),.5)*step(abs(p.y-.5),.5)*smoothstep(1.5,3.4,dot(q,vec3(.33)))*w*exp(-dot(e,e)*26.); w*=.95; p+=d; } col+=a/float(RAYS)*uRay*vec3(1.,.88,.7)*.7;
      vec2 fd=uSP.xy-.5; for(int i=1;i<5;i++){ vec2 q=(uv-(.5-fd*(float(i)*.42-.5)))*vec2(uAsp,1.); float z=.018+float(i)*.012; col+=smoothstep(z,z*.7,length(q))*uRay*vec3(.05,.07,.1)*(i==2?vec3(1.4,.8,.5):vec3(1.))*.45; } }
    #endif
    col=aces((col+uFl)*uExp); float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.07); col=mix(col,col*col*(3.-2.*col),.32);
    col*=vec3(1.03,1.,.955); col*=1.-smoothstep(.2,.7,r)*.42; col=mix(col,vec3(.75,.05,.02),uHurt*smoothstep(.08,.5,r)*.7);
    col=pow(max(col,0.),vec3(1./2.2)); gl_FragColor=vec4(col+(h(uv+fract(uTm))-.5)*.016,1.); }`, { RAYS: rays });
export const post = { u: null, bloom: null };
let scale = 1, P = null; const fsq = new FullScreenQuad();
export function applyQuality() {
  const q = Q(), w = innerWidth || 800, h = innerHeight || 600, dpr = Math.min(devicePixelRatio, q.dpr) * scale, W = Math.max(1, w * dpr | 0), H = Math.max(1, h * dpr | 0);
  if (P) { P.a.depthTexture.dispose(); for (const k of ['a', 'b', 'ao']) P[k]?.dispose(); P.bloom.dispose(); for (const m of [P.mix, P.fin, P.aoM]) m?.dispose(); P = null; post.u = null; }
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (q.post) {
    const depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType);
    P = { a: new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: q.msaa, depthTexture }), b: new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false }), ao: q.ao ? new T.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false }) : null, aoM: q.ao ? aoM(q.ao) : null, mix: mixM(q.ao, q.ssr), fin: finalM(q.rays), bloom: new UnrealBloomPass(new T.Vector2(W / 2, H / 2), TOUCH ? .22 : .34, .5, 1.6) };
    P.bloom.setSize(W / 2, H / 2); cam.uPx.value.set(1 / W, 1 / H); cam.tDepth.value = depthTexture; post.u = P.fin.uniforms; post.u.uAsp.value = w / h; post.bloom = P.bloom;
  }
  const tm = q.post ? T.NoToneMapping : T.ACESFilmicToneMapping;
  if (renderer.toneMapping !== tm) { renderer.toneMapping = tm; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); }
  dispatchEvent(new Event('quality'));
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(applyQuality, 120); });
const pass = (m, rt) => { fsq.material = m; renderer.setRenderTarget(rt); fsq.render(renderer); };
export const stats = { calls: 0, tris: 0 };
export function draw() {
  renderer.info.autoReset = false; renderer.info.reset();
  if (!P) { renderer.setRenderTarget(null); renderer.render(scene, camera); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; return; }
  renderer.setRenderTarget(P.a); renderer.clear(); renderer.render(scene, camera); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  cam.uP.value.copy(camera.projectionMatrix); cam.uIP.value.copy(camera.projectionMatrixInverse); cam.uCW.value.copy(camera.matrixWorld);
  if (P.ao) { pass(P.aoM, P.ao); P.mix.uniforms.tA.value = P.ao.texture; }
  P.mix.uniforms.tC.value = P.a.texture; pass(P.mix, P.b); P.bloom.render(renderer, null, P.b, 0, false); post.u.tDiffuse.value = P.b.texture; pass(P.fin, null);
}
/* Hold the frame rate by trading resolution, a step at a time, instead of dropping whole effects. */
let fa = 0, fn = 0; export let fps = 60;
export function watchFps(dt) {
  fa += dt; fn++;
  if (fa < 2) return;
  fps = fn / fa; fa = fn = 0;
  if (document.hidden) return;
  if (fps < 42 && scale > .5) { scale = Math.max(.5, scale * .85); applyQuality(); }
  else if (fps > 57 && scale < .8) { scale = Math.min(1, scale * 1.08); applyQuality(); }
}
export const resetScale = () => { scale = 1; };

/* ---------- audio: everything is synthesised ---------- */
let ctx, master, nb, loops = {}, musicT = 0, chord = 0;
export const Snd = {
  start() {
    if (ctx) { ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = ctx.createGain(); master.gain.value = cfg.vol;
    const c = ctx.createDynamicsCompressor(); master.connect(c); c.connect(ctx.destination);
    nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0); let l = 0;
    for (let i = 0; i < d.length; i++) { l = (l + .04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 6; }
    const loop = (type, f, q) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return { fl, g }; };
    loops.wind = loop('bandpass', 420, .5); loops.jet = loop('lowpass', 200, 1); loops.rain = loop('highpass', 2600, .3); loops.city = loop('lowpass', 210, .7); loops.roar = loop('bandpass', 1300, .8);
    const osc = (type, ff) => { const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = type; fl.type = 'lowpass'; fl.frequency.value = ff; g.gain.value = 0; o.connect(fl).connect(g).connect(master); o.start(); return { o, fl, g }; };
    loops.eng = osc('sawtooth', 500); loops.beam = osc('sawtooth', 900); loops.beam.o.frequency.value = 82;
  },
  vol(v) { if (master) master.gain.value = v; },
  pause(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); },
  set(jet, spd, eng, beam, under) {
    if (!ctx) return; const t = ctx.currentTime, k = (p, v) => p.setTargetAtTime(v, t, .09);
    k(loops.roar.g.gain, Math.max(0, jet - .7) * .5); k(loops.jet.g.gain, jet * .5); k(loops.jet.fl.frequency, under ? 140 : 160 + jet * 900);
    k(loops.wind.g.gain, under ? .02 : .1 + Math.min(spd / 170, 1) * .55); k(loops.wind.fl.frequency, 380 + spd * 7);
    k(loops.eng.g.gain, eng > 0 ? .1 + eng * .08 : 0); k(loops.eng.o.frequency, 42 + eng * 170); k(loops.eng.fl.frequency, 300 + eng * 1700);
    k(loops.beam.g.gain, beam * .28);
  },
  env(rain, city) { if (!ctx) return; const t = ctx.currentTime; loops.rain.g.gain.setTargetAtTime(rain * .5, t, .6); loops.city.g.gain.setTargetAtTime(city * .32, t, .6); },
  gate(i) { const f = 523 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + (i / 5 | 0) * .5); this.tone('sine', f, f, .35, .16); this.tone('triangle', f * 2, f * 2, .2, .06, .03); },
  mission() { [[196, 0], [294, .14], [392, .28]].forEach(([f, d]) => { this.tone('sawtooth', f, f, .5, .05, d); this.tone('sine', f / 2, f / 2, .7, .16, d); }); },
  tone(type, a, b, d, v, del = 0) {
    if (!ctx) return; const t = ctx.currentTime + del, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(master); o.start(t); o.stop(t + d + .05);
  },
  hiss(d, a, b, v, type = 'bandpass', del = 0) {
    if (!ctx) return; const t = ctx.currentTime + del, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nb; s.loop = true; f.type = type; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + d);
    g.gain.setValueAtTime(v * 1.6, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + d);
  },
  repulsor() { this.tone('sine', 1900, 380, .16, .16); this.tone('sawtooth', 900, 120, .13, .09); this.hiss(.12, 3200, 700, .3); },
  gat() { this.tone('square', 900, 260, .05, .07); this.hiss(.06, 3000, 1200, .3); },
  plasma() { this.tone('sine', 120, 38, .5, .5); this.tone('sawtooth', 500, 60, .4, .16); this.hiss(.4, 1500, 150, .5, 'lowpass'); },
  missile() { this.hiss(.6, 2200, 300, .5); }, kick() { this.hiss(.35, 500, 3000, .6); this.tone('sine', 200, 70, .25, .3); },
  hit() { this.tone('triangle', 1500, 900, .05, .12); }, kill() { this.tone('triangle', 900, 1800, .09, .14); },
  hurt() { this.tone('sawtooth', 150, 45, .25, .25); this.hiss(.2, 900, 200, .5, 'lowpass'); },
  boom(v = 1) { this.hiss(1.1, 1400, 45, v, 'lowpass'); this.tone('sine', 88, 24, .9, v * .7); },
  slam() { this.tone('sine', 74, 22, 1.1, .9); this.hiss(.9, 1700, 60, 1, 'lowpass'); this.tone('triangle', 420, 90, .25, .2); },
  scan() { this.tone('sine', 1400, 260, .9, .16); this.tone('sine', 700, 1400, .5, .06, .25); },
  found() { [523, 659, 784, 1046].forEach((f, i) => this.tone('sine', f, f, .7, .15, i * .13)); },
  pick() { this.tone('sine', 880, 1500, .12, .14); }, ui() { this.tone('sine', 700, 950, .06, .1); },
  step() { this.hiss(.07, 700, 160, .22, 'lowpass'); this.tone('triangle', 170, 90, .05, .07); },
  thunder(d) { const v = Math.min(1, 320 / d); this.hiss(2.8, 700, 35, v, 'lowpass'); this.hiss(.5, 3000, 200, v * .4); this.tone('sine', 60, 22, 2.4, v * .5, .1); },
  horn() { const f = rnd(330, 440); this.tone('sawtooth', f, f, .3, .03); this.tone('sawtooth', f * 1.26, f * 1.26, .3, .025); },
  crashAt(d) { const v = Math.min(1, 16 / Math.max(d, 8)); if (v < .06) return; this.hiss(.4, 1900, 120, v * .7, 'lowpass'); this.tone('square', 190, 60, .16, v * .12); },
  glass() { this.hiss(.5, 7000, 3200, .22, 'highpass'); for (let i = 0; i < 4; i++) this.tone('sine', rnd(2400, 5200), rnd(2000, 4200), .12, .03, i * .04); },
  suitUp() { [0, .16, .3, .42, .55].forEach((d, i) => { this.tone('square', 190 + i * 60, 90, .07, .06, d); this.hiss(.09, 2400, 700, .3, 'bandpass', d); }); this.tone('sine', 60, 420, 1.1, .16, .5); },
  servo(v = .05) { this.tone('triangle', rnd(300, 420), rnd(520, 700), .13, v); },
  splash() { this.hiss(.6, 2600, 300, .6); }, warn() { this.tone('square', 620, 620, .08, .05); this.tone('square', 620, 620, .08, .05, .14); },
  crash() { this.hiss(.5, 1800, 90, .9, 'lowpass'); this.tone('square', 160, 45, .25, .2); },
  music(dt, heat) {                               // slow pads; a pulse appears when machines hunt you
    if (!ctx) return; musicT -= dt; if (musicT > 0) return;
    const C = [[110, 164.8, 261.6, 329.6], [87.3, 174.6, 220, 329.6], [130.8, 196, 246.9, 392], [98, 146.8, 246.9, 293.7]][chord++ % 4]; musicT = 7.5;
    const t = ctx.currentTime;
    C.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = rnd(-7, 7);
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(220, t); fl.frequency.linearRampToValueAtTime(620 + heat * 900, t + 4); fl.frequency.linearRampToValueAtTime(200, t + 9);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.028, t + 2.6); g.gain.linearRampToValueAtTime(0, t + 9.5);
      o.connect(fl).connect(g).connect(master); o.start(t + i * .05); o.stop(t + 9.7); });
    const sc = [1, 1.5, 2, 2.5, 3, 4]; if (heat <= .3) for (let k = 0; k < 8; k++) { if (Math.random() < .55) this.tone('sine', C[0] * sc[(k * 2 + chord) % 6] * 2, C[0] * sc[(k * 2 + chord) % 6] * 2, 1.4, .022, k * .93); }
    if (heat > .3) for (let k = 0; k < 16; k++) { if (k % 2 === 0) this.tone('sine', 130, 38, .22, .42 * heat, k * .468); if (k % 4 === 2) this.hiss(.16, 2400, 900, .28 * heat, 'bandpass', k * .468); this.hiss(.04, 8000, 6000, .1 * heat, 'highpass', k * .468 + .234); if (k % 8 === 0) { this.tone('sawtooth', C[1] * 2, C[1] * 2, .5, .04 * heat, k * .468); this.tone('sawtooth', C[2] * 2, C[2] * 2, .5, .03 * heat, k * .468); } }
    if (heat > .3) for (let k = 0; k < 16; k++) this.tone('triangle', C[0] / (k % 4 === 3 ? 1 : 2) * 1.0, C[0] / 2.2, .2, .13 * heat, k * .468);
  }
};
