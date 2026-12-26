// Sky, ray-marched clouds, sun and moon, weather and time of day.
import { T, V, G, GLSL, lerp, clamp, sstep, damp, rnd, scene, camera, renderer, Q, TOUCH, post, Snd, MIST } from './core.js';

/* Clouds are marched into a texture a strip at a time, then cross-faded, so 28-step clouds cost almost nothing per frame. */
const STR = TOUCH ? 44 : 48; let ct = null, strip = 0, first = true; const cs = new T.Scene(), cc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const SNAP = ['uSunC', 'uZen', 'uHor', 'uNight', 'uT'], cu = { ...G, uCover: { value: .42 }, uDark: { value: 0 }, uSd: { value: V() } }, want_ = { uCover: .42, uDark: 0, uSd: V() }; for (const k of SNAP) cu[k] = { value: G[k].value.clone?.() ?? G[k].value };
/* One bake spans many frames, so it holds the light and weather it started with: changing them half way draws rings in the sky. */
const snap = () => { for (const k of SNAP) if (G[k].value.copy || cu[k].value.copy) cu[k].value.copy(G[k].value); else cu[k].value = G[k].value; cu.uCover.value = want_.uCover; cu.uDark.value = want_.uDark; cu.uSd.value.copy(want_.uSd); };
cs.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: cu, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `${GLSL} uniform float uCover,uDark; uniform vec3 uSd; varying vec2 vU; const float A=700.,B=1900.;
  float den(vec3 p){ float h=(p.y-A)/(B-A); if(h<0.||h>1.) return 0.; vec2 w=vec2(uT*5.,uT*2.); vec2 g=p.xz+w; g+=(texture2D(uNoise,g*.00009+.4).rg-.5)*1500.; g=mat2(.82,.57,-.57,.82)*g; float b=texture2D(uNoise,g*.000071).r*.62+textureLod(uNoise,mat2(.5,.87,-.87,.5)*g*.00027,1.).r*.38; float top=.13+.87*smoothstep(0.,.2,b-(1.-uCover)); float pr=smoothstep(0.,.09,h)*(1.-smoothstep(top*.55,top,h));
    float d=(textureLod(uNoise,p.xz*.0011+p.y*vec2(.0014,-.001),2.4).g+textureLod(uNoise,p.zx*.0012+p.y*vec2(-.0015,-.0012)+.37,2.4).g)*.32+(textureLod(uNoise,p.zx*.0034+p.y*vec2(-.0036,.0028),3.2).g+textureLod(uNoise,p.xz*.0037+p.y*vec2(.0034,.0031)+.7,3.2).g)*.18; return clamp((b-(1.-uCover))*4.2*pr-d*mix(.32,.62,h)*(1.-uDark*.5)+.06*pr,0.,1.)*step(.001,pr); }
  void main(){ float a=(vU.x-.5)*6.2831853, y=vU.y*vU.y*.99+.01, c=sqrt(1.-y*y); vec3 d=vec3(cos(a)*c,y,sin(a)*c); float t0=A/y,t1=min(B/y,t0+9000.), st=(t1-t0)/56.; if(t0>26000.){ gl_FragColor=vec4(0.); return; }
    float mu=dot(d,uSd), T=1.; float ph=.28+.75*pow(max(mu,0.),6.)+1.5*pow(max(mu,0.),40.); vec3 col=vec3(0.); float t=t0+st*hash(vU*917.)*.55;
    for(int i=0;i<56;i++){ vec3 p=d*t; float q=den(p); if(q>.002){ float l=0.; for(int k=1;k<5;k++) l+=den(p+uSd*float(k*k)*28.)*float(k); float h=(p.y-A)/(B-A); float sh=exp(-l*.62)*.82+exp(-l*.16)*.18; float pw=1.-exp(-q*7.); vec3 e=uSunC*sh*ph*1.22*mix(.5,1.,pw)*(1.-uDark*.9)+(uZen*.75+uHor*.55)*(.35+.65*h)*(1.-uDark*.62)+uBolt*vec3(.7,.75,1.)*.5; float al=1.-exp(-q*st*.0085); col+=T*al*e; T*=1.-al; if(T<.02) break; } t+=st; }
    float f=exp(-t0*.000085); gl_FragColor=vec4(col*f*mix(1.,.3,uNight),(1.-T)*f); }` })));
function cloudTargets() { ct?.forEach(t => t.dispose()); const w = Q().cloud; ct = [0, 1, 2].map(() => new T.WebGLRenderTarget(w, w >> 1, { type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping })); first = true; strip = 0; }
function bakeClouds() { if (window.__nodraw) return; if (window.__rebake) { first = true; strip = 0; window.__rebake = 0; }
  const w = Q().cloud, h = w >> 1, [a, b, c] = ct, n = first ? STR : 1; const au = renderer.autoClear; renderer.autoClear = false;
  for (let i = 0; i < n; i++) { if (!strip) snap(); const y0 = Math.floor(strip * h / STR), y1 = Math.floor((strip + 1) * h / STR); c.scissorTest = true; c.scissor.set(0, y0, w, y1 - y0); renderer.setRenderTarget(c); renderer.render(cs, cc); strip++; }
  renderer.setRenderTarget(null); renderer.autoClear = au; G.uClM.value = strip / STR;
  if (strip >= STR) { strip = 0; ct = [b, c, a]; G.uCl0.value = ct[0].texture; G.uCl1.value = ct[1].texture; G.uClM.value = 0; if (first) { G.uCl0.value = G.uCl1.value = c.texture; first = false; } }
}

const blocks = new T.MeshBasicMaterial(), floorM = new T.MeshBasicMaterial(); let skyMesh, sun, hemi, pm, envRT, envScene, envT = 0, extent = 0; export const amb = { value: new T.Color() };
/* mode: auto runs the clock; the others hold one look. */
export const Day = { h: 16.9, mode: 'auto', storm: 0, stormT: 0, bolt: 0, next: 200 };
export const MODES = { auto: 'Changing', day: 'Day', golden: 'Golden hour', night: 'Night', storm: 'Storm' };
export function makeSky() {
  cloudTargets(); G.uCl0.value = G.uCl1.value = ct[0].texture;
  const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: G, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${GLSL} varying vec3 vD; void main(){ vec3 d=normalize(vD); if(uUnder>.5){ gl_FragColor=vec4(deep(d),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return; } vec3 c=skyBase(d); float s=max(dot(d,uSun),0.); vec4 k=clouds(d); vec3 sd=uSunC*smoothstep(.99990,.99996,s)*14.;
      if(uNight>.01 && d.y>0.){ vec2 q=d.xz/(d.y+.35)*210.; vec2 id=floor(q), f=fract(q)-.5; float h=hash(id); c+=smoothstep(.32,.0,length(f))*step(.985,h)*uNight*(h-.985)*70.*smoothstep(0.,.25,d.y)*(.7+.3*sin(uT*3.+h*900.)); float mw=pow(max(1.-abs(dot(d,normalize(vec3(.6,.35,.7)))),0.),7.); c+=uNight*mw*vec3(.05,.055,.09)*texture2D(uNoise,d.xz*.7).r;
        vec3 md=normalize(vec3(.42,.5,.55)); float mm=dot(d,md); vec3 off=d-md; c+=vec3(.9,.93,1.)*uNight*(smoothstep(.99965,.99972,mm)*2.2*(.6+.5*texture2D(uNoise,off.xy*9.).r)+pow(max(mm,0.),700.)*.35+pow(max(mm,0.),40.)*.03); }
      c+=sd*(1.-k.a); c=c*(1.-k.a)+k.rgb; if(d.y<0.) c=mix(c,uHor*.6,smoothstep(0.,-.2,d.y)); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  skyMesh = new T.Mesh(new T.SphereGeometry(10, 48, 32), mat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -1; scene.add(skyMesh); envScene = new T.Scene(); envScene.add(new T.Mesh(skyMesh.geometry, mat)); { const g = []; for (let i = 0; i < 26; i++) { const a = i * .2417, h = 1.5 + (i * 7919 % 13) / 13 * 4.5, m = new T.Mesh(new T.BoxGeometry(1.1 + i % 3 * .4, h, .4), blocks); m.position.set(Math.sin(a) * 9, h / 2 - 1.6, Math.cos(a) * 9); m.lookAt(0, m.position.y, 0); envScene.add(m); } void g; const f = new T.Mesh(new T.CircleGeometry(9.5, 30).rotateX(-Math.PI / 2), floorM); f.position.y = -1.6; envScene.add(f); } pm = new T.PMREMGenerator(renderer);
  hemi = new T.HemisphereLight(0xffffff, 0x445533, .4); scene.add(hemi); sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(Q().shadow); sun.shadow.camera.near = 10; sun.shadow.camera.far = 1500; scene.add(sun, sun.target);
}
addEventListener('quality', () => { if (!sun) return; if (sun.shadow.mapSize.x !== Q().shadow) { sun.shadow.mapSize.setScalar(Q().shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } cloudTargets(); });
//        elevation  zenith             horizon             sunlight          glow near the sun  fog
const KEY = [[-.35, [.004, .009, .03], [.02, .035, .075], [.08, .11, .2], [.03, .045, .09], .00055], [-.07, [.02, .045, .15], [.16, .13, .2], [.35, .2, .2], [.5, .2, .16], .00045],
  [.05, [.07, .13, .33], [.6, .38, .3], [5.2, 1.9, .55], [1.9, .74, .26], .00034], [.2, [.08, .2, .44], [.56, .52, .52], [5.5, 3.1, 1.45], [1.4, .85, .46], .00028], [.5, [.075, .205, .52], [.42, .58, .76], [5.4, 4.7, 3.8], [.7, .8, .92], .00022], [1.1, [.07, .195, .5], [.42, .59, .78], [5.6, 5.1, 4.4], [.6, .76, .94], .0002]];
const GREY = [new T.Color(.075, .09, .115), new T.Color(.17, .2, .235)], tmp = new T.Color();
export function updateSky(dt, t, focus) {
  if (first) bakeClouds(); const D = Day, want = { day: 10.6, golden: 17.5, night: 21.6, storm: 13.5 }[D.mode];
  if (want === undefined) { D.h = (D.h + dt / (D.h > 19.5 || D.h < 5 ? 34 : 62)) % 24; D.next -= dt; if (D.next < 0) { D.next = D.stormT > 0 ? rnd(260, 420) : 0; D.stormT = D.stormT > 0 ? 0 : 110; if (D.stormT) D.next = 110; } } else { const g = (want - D.h + 36) % 24 - 12; D.h = (D.h + clamp(g, -1, 1) * Math.min(1, dt * 3.4) * Math.min(1, Math.abs(g) + .02) + 24) % 24; }
  D.storm = damp(D.storm, D.mode === 'storm' || want === undefined && D.stormT > 0 ? 1 : 0, .45, dt); const st = D.storm;
  const a = (D.h - 6) / 12 * Math.PI, sd = G.uSun.value.set(Math.cos(a), Math.sin(a) * .95, .46).normalize(), e = sd.y; let i = 0; while (i < KEY.length - 2 && e > KEY[i + 1][0]) i++; const A = KEY[i], B = KEY[i + 1], k = clamp((e - A[0]) / (B[0] - A[0]), 0, 1), mix = (u, n) => u.value.setRGB(...[0, 1, 2].map(c => lerp(A[n][c], B[n][c], k))); mix(G.uZen, 1); mix(G.uHor, 2); mix(G.uSunC, 3); mix(G.uHaze, 4);
  G.uNight.value = Math.max(1 - sstep(-.12, .07, e), st * .62); const day = sstep(-.1, .15, e); G.uZen.value.lerp(tmp.copy(GREY[0]).multiplyScalar(.1 + day * .9), st * .9); G.uHor.value.lerp(tmp.copy(GREY[1]).multiplyScalar(.12 + day * .88), st * .9); G.uSunC.value.multiplyScalar(1 - st * .9); G.uHaze.value.lerp(G.uHor.value, st);
  G.uDens.value = lerp(lerp(A[5], B[5], k) * .42, .0009, st); G.uT.value = t; G.uWet.value = Math.max(st, (1 - sstep(-.12, .05, e)) * .55); want_.uCover = lerp(.535, .82, st); want_.uDark = st;
  D.bolt = Math.max(0, D.bolt - dt * 3.2); if (st > .7 && Math.random() < dt * .16) { D.bolt = 1; const q = rnd(0, 6.28), r = rnd(260, 700); D.at = V(focus.x + Math.cos(q) * r, 0, focus.z + Math.sin(q) * r); D.seed = Math.random() * 99; setTimeout(() => Snd.thunder(r), r * 1.6); } const fl = D.bolt * (D.bolt > .6 || Math.sin(t * 70) > 0 ? 1 : .3); G.uBolt.value = fl;
  const night = e < -.02, dir = night ? want_.uSd.set(.42, .5, .55).normalize() : want_.uSd.copy(sd); if (!night && dir.y < .07) { dir.y = .07; dir.normalize(); }
  sun.color.copy(night ? tmp.setRGB(.42, .55, .95) : G.uSunC.value); sun.intensity = night ? 1.05 * sstep(-.02, -.12, e) * (1 - st * .8) : sstep(-.02, .06, e) * 1.0;
  /* The shadow box grows with altitude in steps: crisp at street level, city-wide from the air. */
  const above = focus.y, ex = above < 24 ? 75 : above < 70 ? 150 : above < 150 ? 270 : 430; if (ex !== extent) { extent = ex; const c = sun.shadow.camera; c.left = c.bottom = -ex; c.right = c.top = ex; c.updateProjectionMatrix(); sun.shadow.bias = -.00018 * ex / 75; sun.shadow.normalBias = .1 + ex * .0026; sun.shadow.radius = 10 + 1490 * .0085 / ex; } const g = ex * 2 / Q().shadow * 8;
  const fw = camera.getWorldDirection(V()).setY(0).multiplyScalar(ex * .45); sun.target.position.set(Math.round((focus.x + fw.x) / g) * g, Math.round(focus.y * .5 / 8) * 8, Math.round((focus.z + fw.z) / g) * g); sun.position.copy(sun.target.position).addScaledVector(dir, 800);
  { const lum = G.uHor.value.r * .3 + G.uHor.value.g * .6 + G.uHor.value.b * .1; hemi.color.copy(G.uZen.value).lerp(G.uHor.value, .6).lerp(tmp.setRGB(lum * 1.03, lum, lum * .97), .78).addScalar(.012 + fl * .7).add(tmp.setRGB(.045, .066, .105).multiplyScalar(G.uNight.value * (1 - st))); hemi.groundColor.copy(G.uSunC.value).multiplyScalar(.05).add(tmp.setRGB(lum, lum, lum).multiplyScalar(.45)).addScalar(.01); } hemi.intensity = 1.9; amb.value.copy(hemi.color).multiplyScalar(1.3).addScalar(.02);
  bakeClouds(); envT -= dt; if (envT <= 0) { envT = TOUCH ? 20 : want !== undefined && Math.abs(D.h - want) < .05 ? 12 : 2.5; blocks.color.copy(G.uHor.value).multiplyScalar(.42).add(tmp.setRGB(.5, .36, .2).multiplyScalar(G.uNight.value * .16)); floorM.color.copy(G.uHor.value).multiplyScalar(.3).add(tmp.copy(G.uSunC.value).multiplyScalar(.045)); const old = envRT, tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; envRT = pm.fromScene(envScene, 0, .1, 100); renderer.toneMapping = tm; scene.environment = envRT.texture; scene.environmentIntensity = .8; old?.dispose(); }
  { const low = 1 - sstep(.12, .6, e), dn = lerp(.0009, .0024, low) + st * .0045; MIST.uMist.value.set(3, lerp(8, 12, st), dn, 340); MIST.uMn.value = 1; MIST.uMs.value = night ? 0 : lerp(2.6, 1.25, low); MIST.uMc.value.set(G.uHor.value.r, G.uHor.value.g, G.uHor.value.b).multiplyScalar(.62).add(V(G.uZen.value.r, G.uZen.value.g, G.uZen.value.b).multiplyScalar(.2)); if (sun.shadow.map) { MIST.tSh.value = sun.shadow.map.texture; MIST.uShM.value = sun.shadow.matrix; } else MIST.uMs.value = 0; G.uMa.value = post.vol ? 0 : dn * .55;
    G.uRim.value.set(G.uHor.value.r, G.uHor.value.g, G.uHor.value.b).multiplyScalar(.5).add(V(G.uZen.value.r, G.uZen.value.g, G.uZen.value.b).multiplyScalar(.35)).add(V(.03, .055, .1).multiplyScalar(G.uNight.value)); G.uRimS.value = 1 - G.uNight.value; }
  if (post.u) { post.u.uExp.value = lerp(lerp(1.55, 1, day), 1.5, st * day); post.u.uFl.value = 0; }
}
