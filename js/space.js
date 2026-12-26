// Space: colliders, rays, the merged-geometry builder and the distance-culled instancing helper.
import { T, V, ground, scene, Q } from './core.js';

export const BAY = [1, 3.2, 1.6, 4.8, 3.2, 1];     // window bay width for each facade kind
/* ---------- colliders: axis-aligned boxes in a spatial hash ---------- */
const HS = 26, hashMap = new Map(), key = (i, j) => i * 4096 + j;
export function solid(x, y0, z, w, h, d) {
  const b = { x0: x - w / 2, x1: x + w / 2, y0, y1: y0 + h, z0: z - d / 2, z1: z + d / 2, id: 0 };
  for (let i = Math.floor(b.x0 / HS); i <= Math.floor(b.x1 / HS); i++) for (let j = Math.floor(b.z0 / HS); j <= Math.floor(b.z1 / HS); j++) {
    const k = key(i, j); hashMap.has(k) ? hashMap.get(k).push(b) : hashMap.set(k, [b]); }
  return b;
}
const NONE = [];
export function near(x, z, pad, fn) {
  for (let i = Math.floor((x - pad) / HS); i <= Math.floor((x + pad) / HS); i++) for (let j = Math.floor((z - pad) / HS); j <= Math.floor((z + pad) / HS); j++)
    for (const b of hashMap.get(key(i, j)) || NONE) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) fn(b);
}
/* Distance along a ray to the first wall, roof or ground; Infinity if clear. */
export function ray(o, d, max) {
  let best = Infinity; const n = Math.ceil(max / 13);
  for (let s = 0; s <= n; s++) {
    const t0 = s * 13; if (t0 > best + 14 || t0 > max + 13) break;
    const x = o.x + d.x * t0, y = o.y + d.y * t0, z = o.z + d.z * t0;
    const i = Math.floor(x / HS), j = Math.floor(z / HS);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of hashMap.get(key(i + a, j + b)) || NONE) {
      let lo = 0, hi = best;
      for (const [p, v, m, M] of [[o.x, d.x, q.x0, q.x1], [o.y, d.y, q.y0, q.y1], [o.z, d.z, q.z0, q.z1]]) {
        if (Math.abs(v) < 1e-7) { if (p < m || p > M) { hi = -1; break; } continue; }
        const A = (m - p) / v, B = (M - p) / v; lo = Math.max(lo, Math.min(A, B)); hi = Math.min(hi, Math.max(A, B));
      }
      if (hi >= lo && lo < best) best = lo;
    }
    if (y < ground(x, z)) { let a = Math.max(0, t0 - 13), b = t0; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; o.y + d.y * m < ground(o.x + d.x * m, o.z + d.z * m) ? b = m : a = m; } if (b < best) best = b; break; }
  }
  return best <= max ? best : Infinity;
}
/* Highest thing to stand on at or below y. */
export function floorAt(x, z, y, pad = 0) {
  let f = ground(x, z); near(x, z, pad, b => { if (b.y1 <= y + .7 && b.y1 > f) f = b.y1; }); return f;
}

/* ---------- geometry builder: everything static in a cell becomes one mesh ---------- */
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.b = []; this.i = []; }
  quad(a, b, c, d, n, w, h, col, seed, kind, u0 = 0, v0 = 0) {
    const s = this.p.length / 3; for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(...n); this.c.push(...col); this.b.push(seed, kind); }
    this.u.push(u0, v0, u0 + w, v0, u0 + w, v0 + h, u0, v0 + h); this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /* An upright prism over any convex outline; it can taper (top) and twist. Windows are snapped to whole bays per edge. */
  prism(cx, cz, pts, y0, h, col, kind = 0, seed = 0, o = {}) {
    const n = pts.length, tp = o.top ?? 1, tw = o.twist || 0, bay = BAY[kind] || 1, R = (p, k, a) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (p[0] * c + p[1] * s) * k, cz + (-p[0] * s + p[1] * c) * k]; };
    const A = pts.map(p => R(p, o.base ?? 1, o.a0 || 0)), B = pts.map(p => R(p, tp, (o.a0 || 0) + tw)), y1 = y0 + h; let u = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = A[i], b = A[j], c = B[j], d = B[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), W = Math.max(1, Math.round(L / bay)) * bay, nx = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(nx, nz) || 1;
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], [-nx / l, 0, -nz / l], W, h, col, seed + i, kind, u, o.v0 || 0); u += W; }
    if (o.cap !== false) { const s = this.p.length / 3; this.p.push(cx, y1, cz); this.n.push(0, 1, 0); this.u.push(0, 0); this.c.push(...(o.cc || col)); this.b.push(seed, 0); for (const q of B) { this.p.push(q[0], y1, q[1]); this.n.push(0, 1, 0); this.u.push(q[0] - cx, q[1] - cz); this.c.push(...(o.cc || col)); this.b.push(seed, 0); } for (let i = 0; i < n; i++) this.i.push(s, s + 1 + i, s + 1 + (i + 1) % n); }
    return B.map(q => [q[0] - cx, q[1] - cz]);
  }
  box(x, y, z, w, h, d, col, kind = 0, seed = 0, rot = null) {
    const X = w / 2, Z = d / 2, m = rot, P = (a, b, c) => { if (!m) return [x + a, y + b, z + c]; const v = V(a, b, c).applyMatrix4(m); return [x + v.x, y + v.y, z + v.z]; };
    const N = (a, b, c) => { if (!m) return [a, b, c]; const v = V(a, b, c).transformDirection(m); return [v.x, v.y, v.z]; };
    this.quad(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), N(0, 0, 1), w, h, col, seed, kind);
    this.quad(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), N(0, 0, -1), w, h, col, seed + 3, kind);
    this.quad(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), N(1, 0, 0), d, h, col, seed + 5, kind);
    this.quad(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), N(-1, 0, 0), d, h, col, seed + 7, kind);
    this.quad(P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), N(0, 1, 0), w, d, col, seed, kind > 5 ? kind : 0);
    if (y > 5 || m) this.quad(P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), N(0, -1, 0), w, d, col, seed, kind > 5 ? kind : 0);
  }
  cyl(x, y, z, r0, r1, h, seg, col, cap = true, kind = 0) {
    for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832, m = (a + b) / 2, S = Math.sin, C = Math.cos;
      this.quad([x + S(a) * r0, y, z + C(a) * r0], [x + S(b) * r0, y, z + C(b) * r0], [x + S(b) * r1, y + h, z + C(b) * r1], [x + S(a) * r1, y + h, z + C(a) * r1], [S(m), 0, C(m)], 1, h, col, 0, kind);
      if (cap && r1 > .01) this.quad([x, y + h, z], [x + S(a) * r1, y + h, z + C(a) * r1], [x + S(b) * r1, y + h, z + C(b) * r1], [x, y + h, z], [0, 1, 0], 1, 1, col, 0, kind > 5 ? kind : 0); }
  }
  /* A straight beam between two points. */
  rod(a, b, t, col, kind = 0) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const q = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); this.box(a[0], a[1], a[2], t, l, t, col, kind, 0, q); }
  /* A smooth skin over a row of outlines. look(i, k) gives each patch its [colour, kind]; edges sharper than the crease angle stay crisp. */
  skin(rings, look, o = {}) {
    const n = rings[0].length, loop = o.open ? n - 1 : n, F = [], at = new Map(), id = p => p.map(v => Math.round(v * 2e3)).join(), cr = o.crease ?? .62;
    const add = (q, c) => { const [a, b, d] = [q[0], q[1], q[2]], e = q[3] || q[0], ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = e[0] - b[0], vy = e[1] - b[1], vz = e[2] - b[2], t = q[3] ? 1 : 0; let N;
      if (t) N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; else { const A = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], B = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; N = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; }
      const l = Math.hypot(...N); if (l < 1e-9) return; const f = { q, N, l, c }; F.push(f); for (const p of q) { const k = id(p); at.has(k) ? at.get(k).push(f) : at.set(k, [f]); } };
    const S = o.flip ? -1 : 1, quad = (a, b, c, d, L) => add(S > 0 ? [a, b, c, d] : [a, d, c, b], L);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < loop; k++) { const j = (k + 1) % n, L = look(i, k); if (L) quad(rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k], L); }
    const cap = (r, L, s) => { const c = [0, 1, 2].map(a => r.reduce((t, p) => t + p[a], 0) / n); for (let k = 0; k < n; k++) { const j = (k + 1) % n; add(s * S > 0 ? [c, r[k], r[j]] : [c, r[j], r[k]], L); } };
    if (o.a) cap(rings[0], o.a, -1); if (o.b) cap(rings[rings.length - 1], o.b, 1);
    for (const f of F) { const s = this.p.length / 3; for (const p of f.q) { let x = 0, y = 0, z = 0; for (const g of at.get(id(p))) if ((g.N[0] * f.N[0] + g.N[1] * f.N[1] + g.N[2] * f.N[2]) / (g.l * f.l) > cr) { x += g.N[0]; y += g.N[1]; z += g.N[2]; } const l = Math.hypot(x, y, z) || 1; this.p.push(...p); this.n.push(x / l, y / l, z / l); this.u.push(p[0] + p[2], p[1]); this.c.push(...f.c[0]); this.b.push(o.id || 0, f.c[1] || 0); } this.i.push(s, s + 1, s + 2); if (f.q[3]) this.i.push(s, s + 2, s + 3); }
    return this;
  }
  build() {
    const g = new T.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aB', this.b, 2); g.setIndex(this.i); return g;
  }
}

/* ---------- level of detail: far things are skipped entirely, near things are frustum culled by three ---------- */
const lods = []; let lk = 0;
export function lod(obj, x, z, r, k = 1, far) { lods.push({ obj, x, z, r, k, far }); scene.add(obj); return obj; }
export function updateLod(c) { const D = Q().detail; for (let i = lk = (lk + 1) % 6; i < lods.length; i += 6) { const e = lods[i]; const near = Math.hypot(c.x - e.x, c.z - e.z, c.y * .6) - e.r < D * e.k; e.obj.visible = e.far ? !near : near; } }
/* Instances are split into map tiles so off-screen and far tiles cost nothing. */
export function scatter(geo, mat, list, place, o = {}) {
  const S = o.tile || 234, m = new Map(), O = new T.Object3D(); for (const e of list) { const k = Math.floor(e.x / S) + ',' + Math.floor(e.z / S); m.has(k) ? m.get(k).push(e) : m.set(k, [e]); }
  for (const [k, l] of m) { const I = new T.InstancedMesh(geo, mat, l.length), [i, j] = k.split(',').map(Number); l.forEach((e, q) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); place(O, e); O.updateMatrix(); I.setMatrixAt(q, O.matrix); if (e.c) I.setColorAt(q, e.c); }); I.castShadow = !!o.shadow; I.receiveShadow = true; I.computeBoundingSphere(); lod(I, (i + .5) * S, (j + .5) * S, S * .7, o.k || 1, o.far); }
}
