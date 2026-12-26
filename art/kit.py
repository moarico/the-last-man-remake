"""Shared Blender kit for the suit. Metres, Z up, the suit faces -Y, its LEFT is +X. Height about 1.95.
Surf    a smooth tube through rings; S(u,v)->(point,normal). u: 0 front, .25 its left (+X), .5 back, .75 right. v: 0 first ring, 1 last.
plate   an armour plate cut out of a Surf: any outline in (u,v), real thickness, rounded edge, grooves and raised steps.
"""
import bpy, math, os, random
from mathutils import Vector as V, Matrix, geometry
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = HERE + '/cache/'; OUT = HERE + '/out/'; os.makedirs(OUT, exist_ok=True)

# joints of the left side (mirror x for the right). Slight A-pose.
J = dict(ankle=V((.135, .015, .10)), knee=V((.125, -.005, .53)), hip=V((.105, 0, .98)), waist=V((0, 0, 1.08)), chest=V((0, 0, 1.38)), neck=V((0, .015, 1.60)), head=V((0, -.005, 1.73)),
         shoulder=V((.225, .01, 1.50)), elbow=V((.395, .03, 1.235)), wrist=V((.525, -.02, 1.005)), hand=V((.575, -.045, .915)))

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()

def _cr(p, t):
    n = len(p) - 1; x = min(max(t, 0), 1) * n; i = min(int(x), n - 1); f = x - i
    a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n)]
    return b + (c - a) * (f * .5) + (a * 2 - b * 5 + c * 4 - d) * (f * f * .5) + (b * 3 - a - c * 3 + d) * (f * f * f * .5)

class Surf:
    """rings: list of (centre, rx, front, back[, squareness]). squareness 2 = ellipse, 3 = boxier. follow=True tilts rings along the path (limbs)."""
    def __init__(s, rings, follow=False):
        s.c = [V(r[0]) for r in rings]; s.r = [V((r[1], r[2], r[3])) for r in rings]; s.q = [V(((r[4] if len(r) > 4 else 2), 0, 0)) for r in rings]; s.follow = follow
        s.len = sum((s.c[i + 1] - s.c[i]).length for i in range(len(s.c) - 1)); s.circ = 2 * math.pi * sum((r.x + (r.y + r.z) / 2) / 2 for r in s.r) / len(s.r)
    def p(s, u, v):
        c, r, q = _cr(s.c, v), _cr(s.r, v), max(_cr(s.q, v).x, 1.2); a = 2 * math.pi * u; sx, cy = math.sin(a), -math.cos(a)
        k = (abs(sx) ** q + abs(cy) ** q) ** (-1 / q); x = sx * k * r.x; y = cy * k * (r.y if cy < 0 else r.z)
        if not s.follow: return c + V((x, y, 0))
        t = (_cr(s.c, min(v + .01, 1)) - _cr(s.c, max(v - .01, 0))).normalized(); fy = (V((0, 1, 0)) - t * t.y).normalized(); fx = fy.cross(t); fx = fx if fx.x > 0 else -fx
        return c + fx * x + fy * y
    def __call__(s, u, v):
        e = .004; v = min(max(v, 0), 1); p = s.p(u, v); du = s.p(u + e, v) - s.p(u - e, v); dv = s.p(u, min(v + e, 1)) - s.p(u, max(v - e, 0)); n = du.cross(dv)
        n = n.normalized() if n.length > 1e-12 else V((0, 0, 1)); return p, (n if n.dot(p - _cr(s.c, v)) >= 0 else -n)

class Shell:
    """a closed helmet-like shell. prof: {degrees: (radius, halfwidth)} seen from the side: 0 front, 90 top, 180 back, 270 under. S(u,v): u = degrees/360, v = 0 right side .. .5 middle .. 1 left side"""
    def __init__(s, centre, prof, q=2.5):
        s.o = V(centre); s.q = q; s.k = sorted(prof); s.v = [V((*prof[k], 0)) for k in s.k]; s.circ = 2 * math.pi * sum(x.x for x in s.v) / len(s.v); s.len = math.pi * sum(x.y for x in s.v) / len(s.v) * 1.05
    def _pr(s, d):
        d %= 360; n = len(s.k); i = max([j for j in range(n) if s.k[j] <= d], default=n - 1); a, b = s.k[i], s.k[(i + 1) % n]; w = (b - a) % 360 or 360; f = ((d - a) % 360) / w; P = [s.v[(i + j) % n] for j in (-1, 0, 1, 2)]
        f2, f3 = f * f, f * f * f; m0 = (P[2] - P[0]) * .5; m1 = (P[3] - P[1]) * .5; return P[1] * (2 * f3 - 3 * f2 + 1) + m0 * (f3 - 2 * f2 + f) + P[2] * (-2 * f3 + 3 * f2) + m1 * (f3 - f2)
    def p(s, u, v):
        r = s._pr(u * 360); a = 2 * math.pi * u; f = (2 * v - 1) * math.pi / 2; x, k = math.sin(f), math.cos(f); m = (abs(x) ** s.q + abs(k) ** s.q) ** (-1 / s.q); return s.o + V((x * m * r.y, -math.cos(a) * k * m * r.x, math.sin(a) * k * m * r.x))
    def __call__(s, u, v):
        e = .004; p = s.p(u, v); n = (s.p(u + e, v) - s.p(u - e, v)).cross(s.p(u, v + e) - s.p(u, v - e)); n = n.normalized() if n.length > 1e-12 else V((1 if v > .5 else -1, 0, 0)); return p, (n if n.dot(p - s.o) >= 0 else -n)

def link(name, verts, faces, mat, smooth=True, mats=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in verts], [], faces); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(M(mat) if isinstance(mat, str) else mat)
    for f in me.polygons: f.use_smooth = smooth
    return o

def body(S, mat='rubber', off=0, nu=64, nv=64, v0=0, v1=1, name='body', caps=True):
    """the whole tube, for the soft black layer underneath"""
    P = []; F = []
    for j in range(nv + 1):
        for i in range(nu): p, n = S(i / nu, v0 + (v1 - v0) * j / nv); P.append(p + n * off)
    for j in range(nv):
        for i in range(nu): a = j * nu + i; b = j * nu + (i + 1) % nu; F.append((a, b, b + nu, a + nu))
    if caps: F += [tuple(range(nu))[::-1], tuple(nv * nu + i for i in range(nu))]
    return link(name, P, F, mat)

def _dseg(p, a, b): d = b - a; t = max(0, min(1, (p - a).dot(d) / max(d.dot(d), 1e-12))); return (p - a - d * t).length
def _dist(p, L, closed=True): return min(_dseg(p, L[i], L[(i + 1) % len(L)]) for i in range(len(L) if closed else len(L) - 1))
def _inside(p, L):
    r = False; j = len(L) - 1
    for i in range(len(L)):
        a, b = L[i], L[j]
        if (a.y > p.y) != (b.y > p.y) and p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x: r = not r
        j = i
    return r
def _round(L, r, k=5):
    """round the corners of a polygon by r"""
    out = []
    for i, p in enumerate(L):
        a, b = L[i - 1], L[(i + 1) % len(L)]; da, db = a - p, b - p; m = min(r, da.length * .45, db.length * .45)
        if m < 1e-5: out.append(p); continue
        s, e = p + da.normalized() * m, p + db.normalized() * m
        for q in range(k + 1): t = q / k; out.append(s * (1 - t) ** 2 + p * (2 * t * (1 - t)) + e * t * t)
    return out
def _dens(L, step, closed=True):
    out = []
    for i in range(len(L) if closed else len(L) - 1):
        a, b = L[i], L[(i + 1) % len(L)]; n = max(1, int((b - a).length / step + .5)); out += [a.lerp(b, q / n) for q in range(n)]
    if not closed: out.append(L[-1])
    return out
def _side(L, d, closed=True):
    out = []; n = len(L)
    for i, p in enumerate(L):
        a = L[i - 1] if (closed or i) else p; b = L[(i + 1) % n] if (closed or i < n - 1) else p; t = (b - a)
        if t.length > 1e-9: t.normalize(); out.append(p + V((-t.y, t.x)) * d)
    return out

def plate(S, outline, mat='bone', off=.012, thick=.008, edge=.003, corner=.008, grooves=(), steps=(), holes=(), crown=0, step=.009, back=.006, name='plate', mirror=False, shape=None, screws=False):
    """outline: [(u,v),...] corners, in order. off: height of the plate's face above the surface. thick: visible depth of its side. edge: rounded edge radius. corner: corner radius.
    grooves: [(points[(u,v)..], width, depth)] cut lines. steps: [(outline, height, slope)] raised (+) or sunk (-) panels. holes: [outline] cut right through.
    crown: extra bulge in the middle. shape: f(u,v)->extra height, for sculpted forms. mirror=True also makes the right-hand copy."""
    W, H = S.circ, S.len; to = lambda q: V((q[0] * W, q[1] * H)); fr = lambda p: (p.x / W, p.y / H)
    def poly(o, r):
        L = [to(q) for q in o]; A = sum(L[i - 1].x * L[i].y - L[i].x * L[i - 1].y for i in range(len(L))); L = L if A > 0 else L[::-1]; return _dens(_round(L, r), step * .55)
    B = poly(outline, corner); Hs = [poly(h, corner * .6) for h in holes]; St = [(poly(o, corner * .7), h, w) for o, h, w in steps]; Gr = [(_dens([to(q) for q in g], step * .55, False), w, d) for g, w, d in grooves]
    pts = list(B); nb = len(B); loops = [(0, nb)]
    for h in Hs: loops.append((len(pts), len(h))); pts += h
    nfix = len(pts); ed = [(s + i, s + (i + 1) % n) for s, n in loops for i in range(n)]
    ok = lambda p, m: _inside(p, B) and not any(_inside(p, h) for h in Hs) and min([_dist(p, B)] + [_dist(p, h) for h in Hs]) >= m
    ex = []
    for L, sg in [(B, 1)] + [(h, -1) for h in Hs]:
        for d in (.12, .4, .75, 1.05): ex += [p for p in _side(L, edge * d * sg) if ok(p, edge * d * .9)]
    for L, h, w in St:
        for d in (-w * .8, -w * .5, -w * .25, 0, w * .25, w * .5, w * .8): ex += [p for p in _side(L, d) if ok(p, edge * .9)]
    for L, w, d in Gr:
        for q in (-.9, -.5, -.3, 0, .3, .5, .9): ex += [p for p in (_side(L, w * q, False)) if ok(p, edge * .5)]
    xs = [p.x for p in B]; ys = [p.y for p in B]; y = min(ys); j = 0
    near = [L for L, *_ in St] ; seen = {(round(p.x / (step * .3)), round(p.y / (step * .3))) for p in ex}
    while y < max(ys):
        x = min(xs) + (step / 2 if j % 2 else 0)
        while x < max(xs):
            p = V((x, y))
            if ok(p, edge * 1.4) and all(_dist(p, L) > w * 1.0 for L, a, w in St) and all(_dist(p, L, False) > w * 1.1 for L, w, a in Gr) and not any((round(x / (step * .3)) + a, round(y / (step * .3)) + b) in seen for a in (-1, 0, 1) for b in (-1, 0, 1)): ex.append(p)
            x += step
        y += step * .87; j += 1
    r = geometry.delaunay_2d_cdt([p for p in pts + ex], ed, [], 0, 1e-6); P2, F2 = r[0], [f for f in r[2]]
    F2 = [f for f in F2 if (lambda c: _inside(c, B) and not any(_inside(c, h) for h in Hs))(sum((P2[i] for i in f), V((0, 0))) / len(f))]
    cx = max(min(max(xs) - min(xs), max(ys) - min(ys)) * .5, 1e-6); top = []; low = []
    for p in P2:
        d = min([_dist(p, B)] + [_dist(p, h) for h in Hs]); t = min(d / edge, 1); h = off - edge * (1 - math.sqrt(max(0, 1 - (1 - t) ** 2)))
        if crown: q = min(d / cx, 1); h += crown * (1 - (1 - q) ** 2)
        for L, a, w in St: s = _dist(p, L) * (1 if _inside(p, L) else -1); k = min(max(s / w + .5, 0), 1); h += a * k * k * (3 - 2 * k)
        for L, w, a in Gr: k = max(0, 1 - _dist(p, L, False) / (w * .5)); h -= a * min(1, k * 1.8)
        u, v = fr(p); 
        if shape: h += shape(u, v)
        q, n = S(u, v); top.append(q + n * h); low.append(q + n * (min(off - edge, h) - thick))
    n = len(top); a, b, c = (top[F2[0][0]], top[F2[0][1]], top[F2[0][2]]); nn = S(*fr(P2[F2[0][0]]))[1]; fl = (b - a).cross(c - a).dot(nn) < 0
    F = [tuple(f[::-1]) if fl else tuple(f) for f in F2]; cnt = {}
    for f in F:
        for i in range(len(f)): e = (f[i], f[(i + 1) % len(f)]); cnt[e] = 1
    rim = [e for e in cnt if (e[1], e[0]) not in cnt]; F += [(b_, a_, a_ + n, b_ + n) for a_, b_ in rim]
    o = link(name, top + low, F, mat); o['part'] = name
    if screws:
        c = sum((to(q) for q in outline), V((0, 0))) / len(outline)
        for q in outline:
            p = to(q); p = p + (c - p).normalized() * (edge + .0105)
            if not ok(p, edge + .005) or any(_dist(p, L) < w + .004 for L, h, w in St) or any(_dist(p, L, False) < w + .003 for L, w, d in Gr): continue
            a, b = fr(p); bolt(S, a, b, off + (shape(a, b) if shape else 0) - .0004, .0034, 'steel', mirror)
    return [o, mirrored(o)] if mirror else o

def mirrored(o):
    c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_R'; bpy.context.scene.collection.objects.link(c); c.matrix_world = Matrix.Scale(-1, 4, (1, 0, 0)) @ o.matrix_world
    c.data.transform(c.matrix_world); c.data.flip_normals(); c.matrix_world = Matrix(); return c

def lathe(prof, at=(0, 0, 0), axis=(0, 0, 1), mat='steel', n=40, name='lathe', mirror=False):
    """spin a profile [(radius, height)...] round an axis: bolts, jets, lenses, pistons"""
    q = V((0, 0, 1)).rotation_difference(V(axis).normalized()); at = V(at); P = [at + q @ V((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), h)) for r, h in prof for i in range(n)]
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)] + [tuple(range(n))[::-1], tuple((len(prof) - 1) * n + i for i in range(n))]
    o = link(name, P, F, mat); smooth_by_angle(o); return [o, mirrored(o)] if mirror else o

def tube(pts, r=.004, mat='rubber', name='cable', mirror=False):
    """a cable or hose through points"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = min(4, len(pts))
    for a, p in zip(s.points, pts): a.co = (*p, 1)
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.clear(); o.data.materials.append(M(mat)); [setattr(f, 'use_smooth', True) for f in me.polygons]; return [o, mirrored(o)] if mirror else o

def smooth_by_angle(o, deg=35):
    me = o.data; me.update(); en = {}
    for f in me.polygons:
        f.use_smooth = True
        for k in f.edge_keys: en.setdefault(k, []).append(f.normal.copy())
    for e in me.edges: L = en.get(e.key, []); e.use_edge_sharp = len(L) == 2 and L[0].angle(L[1], 0) > math.radians(deg)

def bolt(S, u, v, off, r=.004, mat='steel', mirror=False):
    p, n = S(u, v); return lathe([(r, -.004), (r, .0006), (r * .85, .0016), (r * .5, .0016), (r * .42, .0004), (.0002, .0004)], p + n * off, n, mat, 20, 'bolt', mirror)

# ---------- materials: paint worn at the edges, brushed gold, dust in the corners ----------
_m = {}
def M(k):
    if k in _m: return _m[k]
    m = bpy.data.materials.new(k); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; I = b.inputs
    def nd(t, **a):
        x = N.new(t)
        for q, w in a.items():
            if q.startswith('i_'): x.inputs[q[2:].replace('_', ' ')].default_value = w
            else: setattr(x, q, w)
        return x
    if k in ('hot', 'white'): I['Base Color'].default_value = (.05, .02, .01, 1); I['Emission Color'].default_value = (1, .105, .008, 1) if k == 'hot' else (1, .62, .32, 1); I['Emission Strength'].default_value = 2.6 if k == 'hot' else 9; _m[k] = m; return m
    P = dict(bone=((.47, .40, .30), 0, .36, .30), black=((.022, .022, .025), .85, .40, .25), steel=((.36, .36, .37), 1, .34, .2), gun=((.075, .075, .08), .95, .38, .22), rubber=((.010, .010, .011), 0, .6, .12), cloth=((.018, .018, .02), 0, .85, .05))[k]
    co = nd('ShaderNodeTexCoord'); mp = nd('ShaderNodeMapping'); L.new(co.outputs['Object'], mp.inputs[0])
    big = nd('ShaderNodeTexNoise', i_Scale=7, i_Detail=6); fine = nd('ShaderNodeTexNoise', i_Scale=90, i_Detail=5, i_Roughness=.7)
    for x in (big, fine): L.new(mp.outputs[0], x.inputs['Vector'])
    I['Metallic'].default_value = P[1]; rg = nd('ShaderNodeMapRange', i_To_Min=P[2] - P[3] * .5, i_To_Max=P[2] + P[3]); L.new(big.outputs[0], rg.inputs[0]); rad = nd('ShaderNodeMath', operation='ADD'); L.new(rg.outputs[0], rad.inputs[0])
    if k in ('rubber', 'cloth'): I['Base Color'].default_value = (*P[0], 1); L.new(rg.outputs[0], I['Roughness']); _m[k] = m; return m
    # thin scratches: stretched noise, thresholded
    sc = nd('ShaderNodeMapping'); sc.inputs['Scale'].default_value = (420, 12, 40); sc.inputs['Rotation'].default_value = (.5, .7, .4); L.new(co.outputs['Object'], sc.inputs[0]); sn = nd('ShaderNodeTexNoise', i_Scale=1.6, i_Detail=2); L.new(sc.outputs[0], sn.inputs['Vector']); sr = nd('ShaderNodeMapRange', i_From_Min=.70, i_From_Max=.74); L.new(sn.outputs[0], sr.inputs[0])
    # worn edges: difference between the true and the bevelled normal
    bv = nd('ShaderNodeBevel', samples=4); bv.inputs['Radius'].default_value = .0050 if k == 'bone' else .0026; ge = nd('ShaderNodeNewGeometry'); dt = nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(bv.outputs[0], dt.inputs[0]); L.new(ge.outputs['Normal'], dt.inputs[1])
    ew = nd('ShaderNodeMapRange', i_From_Min=.995, i_From_Max=.93); L.new(dt.outputs['Value'], ew.inputs[0]); wn = nd('ShaderNodeMapRange', i_From_Min=.48, i_From_Max=.62); L.new(fine.outputs[0], wn.inputs[0]); wm = nd('ShaderNodeMath', operation='MULTIPLY'); L.new(ew.outputs[0], wm.inputs[0]); L.new(wn.outputs[0], wm.inputs[1])
    s2 = nd('ShaderNodeMath', operation='MULTIPLY'); s2.inputs[1].default_value = .16; L.new(sr.outputs[0], s2.inputs[0]); mx = nd('ShaderNodeMath', operation='MAXIMUM'); L.new(wm.outputs[0], mx.inputs[0]); L.new(s2.outputs[0], mx.inputs[1])
    bare = nd('ShaderNodeMix', data_type='RGBA'); bare.inputs[6].default_value = (*P[0], 1); bare.inputs[7].default_value = (.13, .12, .115, 1) if k == 'bone' else (.34, .33, .32, 1); L.new(mx.outputs[0], bare.inputs[0])
    st = nd('ShaderNodeMapping'); st.inputs['Scale'].default_value = (30, 30, 2.2); L.new(co.outputs['Object'], st.inputs[0]); sk = nd('ShaderNodeTexNoise', i_Scale=1.5, i_Detail=5, i_Roughness=.65); L.new(st.outputs[0], sk.inputs['Vector']); kr = nd('ShaderNodeMapRange', i_From_Min=.47, i_From_Max=.74, i_To_Max=.62 if k == 'bone' else .25); L.new(sk.outputs[0], kr.inputs[0])
    bl = nd('ShaderNodeMapRange', i_From_Min=.46, i_From_Max=.70, i_To_Max=.50 if k == 'bone' else .2); L.new(big.outputs[0], bl.inputs[0]); gm = nd('ShaderNodeMath', operation='MAXIMUM'); L.new(kr.outputs[0], gm.inputs[0]); L.new(bl.outputs[0], gm.inputs[1])
    soot = nd('ShaderNodeMix', data_type='RGBA'); soot.inputs[7].default_value = (.085, .058, .038, 1) if k == 'bone' else (.05, .042, .036, 1); L.new(gm.outputs[0], soot.inputs[0]); L.new(bare.outputs[2], soot.inputs[6])
    ao = nd('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .02; ar = nd('ShaderNodeMapRange', i_From_Min=.88, i_From_Max=.35, i_To_Max=.9); L.new(ao.outputs['AO'], ar.inputs[0]); dr = nd('ShaderNodeMix', data_type='RGBA'); dr.inputs[7].default_value = (.02, .016, .013, 1); L.new(soot.outputs[2], dr.inputs[6]); L.new(ar.outputs[0], dr.inputs[0]); L.new(dr.outputs[2], I['Base Color'])
    rad.inputs[1].default_value = 0; ra = nd('ShaderNodeMath', operation='MULTIPLY_ADD'); ra.inputs[1].default_value = .3; L.new(ar.outputs[0], ra.inputs[0]); L.new(rad.outputs[0], ra.inputs[2]); L.new(ra.outputs[0], I['Roughness'])
    if k == 'bone': I['Coat Weight'].default_value = .30; I['Coat Roughness'].default_value = .22
    if k in ('steel', 'gun'): I['Anisotropic'].default_value = .55; tg = nd('ShaderNodeTangent', direction_type='RADIAL', axis='Z'); L.new(tg.outputs[0], I['Tangent'])
    bp = nd('ShaderNodeBump', i_Strength=.16, i_Distance=.0008); L.new(fine.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], I['Normal']); _m[k] = m; return m

# ---------- pictures ----------
def studio(hdri='studio_small_09', strength=.55, bg=(.012, .013, .016), floor=True):
    import urllib.request, json
    f = CACHE + hdri + '.hdr'
    if not os.path.exists(f): u = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + hdri, headers={'User-Agent': 'Mozilla/5.0'})))['hdri']['2k']['hdr']['url']; open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})).read())
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links; e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f); b = N['Background']; b.inputs[1].default_value = strength; L.new(e.outputs[0], b.inputs[0])
    b2 = N.new('ShaderNodeBackground'); b2.inputs[0].default_value = (*bg, 1); lp = N.new('ShaderNodeLightPath'); mx = N.new('ShaderNodeMixShader'); L.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); L.new(b.outputs[0], mx.inputs[1]); L.new(b2.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N['World Output'].inputs[0])
    def area(at, to, size, power, col=(1, 1, 1)): l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
    area((-2.6, -2.2, 3.2), (0, 0, 1.3), .7, 230, (1, .90, .78)); area((2.7, 1.7, 2.3), (0, 0, 1.3), .5, 420, (.50, .70, 1)); area((-2.3, 2.3, 1.9), (0, 0, 1.2), .5, 330, (1, .62, .36)); area((1.8, -2.8, .5), (0, 0, .9), 1.2, 22, (.6, .75, 1))
    if floor:                                                                   # wet concrete that fades into the dark
        bpy.ops.mesh.primitive_plane_add(size=40); o = bpy.context.object; m = bpy.data.materials.new('floor'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = N['Principled BSDF']; q = p.inputs; q['Base Color'].default_value = (.018, .018, .02, 1)
        co = N.new('ShaderNodeNewGeometry'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 4.5; n.inputs['Detail'].default_value = 8; L.new(co.outputs['Position'], n.inputs['Vector']); r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value = .42; r.inputs[2].default_value = .60; r.inputs[3].default_value = .16; r.inputs[4].default_value = .42; L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], q['Roughness'])
        le = N.new('ShaderNodeVectorMath'); le.operation = 'LENGTH'; L.new(co.outputs['Position'], le.inputs[0]); f = N.new('ShaderNodeMapRange'); f.interpolation_type = 'SMOOTHSTEP'; f.inputs[1].default_value = 1.0; f.inputs[2].default_value = 4.2; L.new(le.outputs['Value'], f.inputs[0]); t = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeMixShader'); L.new(f.outputs[0], x.inputs[0]); L.new(p.outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs[0]); o.data.materials.append(m)

def shot(path, cam, to, lens=70, w=720, h=960, samples=48):
    s = bpy.context.scene; c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); c.location = cam; c.rotation_euler = (V(to) - V(cam)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; s.camera = c
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.render.resolution_x = w; s.render.resolution_y = h; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.filepath = path if path.startswith('/') else OUT + path; bpy.ops.render.render(write_still=True)
