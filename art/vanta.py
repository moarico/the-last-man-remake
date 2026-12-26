"""VANTA: bone ceramic over black forged metal, a furnace in the spine. Original design."""
from kit import *
HIP, KNEE, ANK = V((.108, .0, .96)), V((.135, -.018, .53)), V((.150, .02, .11)); SH, EL, WR = V((.272, .012, 1.475)), V((.385, .035, 1.20)), V((.462, -.035, .955))
T = Surf([((0, .012, .90), .120, .095, .105, 2.4), ((0, .005, .97), .150, .108, .125, 2.5), ((0, 0, 1.05), .138, .100, .108, 2.4), ((0, 0, 1.13), .126, .095, .092, 2.3), ((0, -.004, 1.22), .146, .112, .104, 2.4), ((0, -.008, 1.32), .190, .140, .130, 2.6), ((0, -.008, 1.42), .222, .150, .150, 2.7), ((0, .004, 1.50), .205, .125, .145, 2.5), ((0, .015, 1.56), .120, .090, .105, 2.2), ((0, .015, 1.63), .066, .066, .070, 2)])
def vz(z, S=T):
    a, b = 0, 1
    for _ in range(22): m = (a + b) / 2; a, b = (m, b) if S.p(0, m).z < z else (a, m)
    return a
Q = lambda L: [(u, vz(z)) for u, z in L]
sym = lambda L: L + [(-u, z) for u, z in L[::-1]]
def bump(x, c, w): t = max(0, 1 - abs(x - c) / w); return t * t * (3 - 2 * t)
def both(o): return [o, mirrored(o)]
def torso():
    body(T, 'rubber', nu=80, nv=90)
    P = lambda L, m='bone', **k: plate(T, Q(L), m, **{**dict(mirror=True, edge=.0030, corner=.007, step=.0085), **k})
    keel = lambda u, v: .013 * bump(((u + .5) % 1) - .5, 0, .13)
    # heat seen deep in the gaps
    for L in ([(.012, 1.30), (.095, 1.345), (.095, 1.352), (.012, 1.312)], [(.02, 1.225), (.115, 1.262), (.115, 1.270), (.02, 1.236)]): P(L, 'hot', off=.004, thick=.003, edge=.001, corner=.001)
    # chest: two big swept plates that meet in a sharp keel, open at the throat
    P([(.006, 1.495), (.050, 1.525), (.115, 1.520), (.168, 1.470), (.180, 1.405), (.130, 1.372), (.060, 1.345), (.006, 1.318)], off=.024, thick=.016, edge=.004, shape=keel, name='chest', screws=True,
      steps=[(Q([(.052, 1.500), (.110, 1.498), (.148, 1.458), (.150, 1.420), (.100, 1.440), (.045, 1.462)]), -.0045, .004)], grooves=[(Q([(.180, 1.440), (.128, 1.428), (.060, 1.400), (.006, 1.378)]), .0030, .004)])
    P([(.008, 1.505), (.030, 1.545), (.060, 1.560), (.075, 1.534), (.050, 1.530)], 'black', off=.016, thick=.010)
    # ribs: overlapping blades sweeping down to the middle
    for i, (z, o, m) in enumerate(((1.300, .019, 'black'), (1.252, .0165, 'bone'), (1.204, .0145, 'black'), (1.158, .0125, 'bone'))):
        k = .010 * i; P([(.008, z), (.070, z + .026), (.150 - k, z + .062), (.205 - k, z + .066), (.212 - k, z + .030), (.150 - k, z + .016), (.070, z - .016), (.008, z - .040)], m, off=o, thick=.011, shape=lambda u, v: .5 * keel(u, v), name='rib', grooves=[(Q([(.150 - k, z + .062), (.150 - k, z + .016)]), .0025, .003)])
    for i in range(3): z = 1.114 - .026 * i; P([(.0, z), (.10, z + .010), (.22, z + .020), (.22, z + .001), (.10, z - .010), (.0, z - .020)], 'gun', off=.008, thick=.006, edge=.002, corner=.003)
    # side intake
    P([(.196, 1.455), (.250, 1.450), (.285, 1.400), (.280, 1.315), (.235, 1.290), (.215, 1.350)], 'black', off=.016, thick=.012, steps=[(Q([(.215, 1.430), (.250, 1.425), (.268, 1.395), (.265, 1.330), (.238, 1.318), (.226, 1.360)]), -.008, .004)])
    for i in range(4): z = 1.405 - .022 * i; P([(.226, z), (.262, z - .003), (.262, z - .010), (.226, z - .007)], 'steel', off=.0135, thick=.004, edge=.001, corner=.001)
    # hips and belt
    P([(.008, 1.052), (.070, 1.058), (.105, 1.030), (.060, .965), (.008, .915)], off=.019, thick=.013, edge=.0035, shape=lambda u, v: .6 * keel(u, v), name='belt', screws=True, grooves=[(Q([(.008, 1.010), (.092, 1.014)]), .0028, .0035)])
    P([(.115, 1.048), (.190, 1.066), (.245, 1.062), (.250, .985), (.205, .935), (.130, .965)], 'black', off=.018, thick=.012, steps=[(Q([(.140, 1.032), (.225, 1.044), (.228, .992), (.198, .960), (.148, .982)]), .005, .004)])
    P([(.262, 1.058), (.380, 1.055), (.450, 1.075), (.455, .960), (.380, .925), (.268, .950)], off=.017, thick=.012, crown=.005, grooves=[(Q([(.262, 1.010), (.455, 1.015)]), .0028, .0035)])
    # back
    P([(.300, 1.500), (.370, 1.530), (.438, 1.530), (.446, 1.400), (.400, 1.330), (.318, 1.340), (.292, 1.410)], off=.022, thick=.015, edge=.004, crown=.004, name='shoulderblade', screws=True, steps=[(Q([(.330, 1.480), (.415, 1.500), (.418, 1.415), (.380, 1.375), (.326, 1.395)]), -.005, .004)])
    for i, m in enumerate(('black', 'bone', 'black')): z = 1.310 - .062 * i; P([(.300, z + .010), (.390, z), (.446, z + .034), (.446, z - .030), (.390, z - .052), (.285, z - .042)], m, off=.017 - .0015 * i, thick=.011)
    P([(.262, 1.128), (.380, 1.112), (.446, 1.138), (.446, 1.088), (.262, 1.076)], 'gun', off=.010, thick=.008)
    # furnace spine: glowing column with black vertebrae clamped over it
    plate(T, Q([(.478, 1.560), (.522, 1.560), (.522, .985), (.478, .985)]), 'hot', off=.010, thick=.006, edge=.002, corner=.004)
    for i in range(15):
        z = 1.548 - i * .0385; w = .036 - .0006 * i; plate(T, Q([(.5 - w, z + .004), (.5, z + .013), (.5 + w, z + .004), (.5 + w * .8, z - .014), (.5, z - .010), (.5 - w * .8, z - .014)]), 'black' if i % 3 else 'steel', off=.026, thick=.018, edge=.0028, corner=.003, step=.007, shape=lambda u, v: .010 * bump(u, .5, .04), name='vertebra')
    # neck muscles in black metal, and hoses down the throat
    P([(.095, 1.535), (.200, 1.500), (.300, 1.520), (.300, 1.580), (.200, 1.588), (.110, 1.580)], 'black', off=.012, thick=.010, grooves=[(Q([(.10, 1.556), (.30, 1.548)]), .0025, .003)]); P([(.310, 1.542), (.440, 1.540), (.440, 1.592), (.310, 1.588)], 'black', off=.014, thick=.010)
    for i in range(3): x = .016 + .017 * i; tube([V((x, -.060 + .004 * i, 1.655)), V((x * 1.1, -.078 + .005 * i, 1.60)), V((x * 1.5, -.098 + .006 * i, 1.545)), V((x * 1.9, -.115 + .010 * i, 1.50))], .0062, 'gun' if i % 2 else 'rubber', 'hose', True)
    # collar
    C = Surf([((0, .012, 1.535), .150, .108, .118, 2.4), ((0, .020, 1.60), .124, .100, .108, 2.4), ((0, .034, 1.672), .120, .108, .110, 2.4)])
    plate(C, [(.055, .0), (.25, .0), (.44, .0), (.44, .62), (.36, .98), (.26, .92), (.15, .50), (.075, .28)], 'bone', off=.010, thick=.012, edge=.0035, corner=.010, step=.0085, mirror=True, name='collar', steps=[([(.17, .14), (.41, .14), (.41, .56), (.35, .80), (.27, .74), (.19, .42)], -.004, .004)])
    N = Surf([((0, .015, 1.54), .062, .060, .066), ((0, .012, 1.68), .056, .056, .062)]); body(N, 'rubber')
    for i in range(6): z = .12 + .13 * i; plate(N, [(0, z), (.5, z), (1, z), (1, z + .07), (.5, z + .07), (0, z + .07)], 'gun', off=.005, thick=.004, edge=.0015, corner=.001, step=.008)
def head():
    c = V((0, -.028, 1.765)); S = Shell(c, {0: (.112, .072), 25: (.120, .077), 60: (.124, .080), 95: (.122, .082), 140: (.134, .080), 180: (.122, .076), 225: (.116, .066), 270: (.100, .056), 300: (.120, .048), 325: (.128, .052), 345: (.116, .064)}, 2.35); d = lambda a: a / 360
    P = lambda L, m, **k: plate(S, [(d(a), v) for a, v in L], m, **{**dict(edge=.0028, corner=.006, step=.0062, thick=.009), **k})
    n = 48; pts = [S(i / n, .01 + .98 * j / n)[0] for j in range(n + 1) for i in range(n)]; pts = [c + (p - c) * .96 for p in pts]; link('inner', pts, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(n) for i in range(n)], 'rubber')
    ridge = lambda u, v: .010 * bump(v, .5, .17) + .004 * bump(((u * 360 + 180) % 360) - 180, 14, 14)
    slit = [(d(6.5), .315), (d(3.6), .50), (d(6.5), .735), (d(8.6), .735), (d(6.8), .50), (d(8.0), .315)]
    # the mask: one blank black blade, one slit, set off-centre
    P([(40, .36), (30, .235), (6, .195), (-22, .225), (-46, .33), (-62, .44), (-62, .56), (-46, .67), (-22, .775), (6, .805), (30, .765), (40, .64)], 'black', off=.013, holes=[slit], shape=ridge, name='mask', grooves=[([(d(-14), .215), (d(-24), .34), (d(-60), .455)], .0026, .0035), ([(d(-14), .785), (d(-24), .66), (d(-60), .545)], .0026, .0035)])
    P([(1, .29), (1, .76), (12, .76), (12, .29)], 'white', off=.004, thick=.003, edge=.001, corner=.002, shape=ridge)
    # bone: brow-to-nape blade and jaw guards
    P([(43, .40), (52, .455), (52, .545), (43, .60), (100, .635), (165, .60), (205, .56), (205, .44), (165, .40), (100, .365)], 'bone', off=.017, crown=.007, name='crest', grooves=[([(d(62), .5), (d(200), .5)], .0030, .004)])
    for s in (0, 1):
        m = lambda L: [(a, 1 - v if s else v) for a, v in L]; g = lambda L: [(d(a), v) for a, v in m(L)]
        P(m([(41, .345), (100, .345), (160, .375), (196, .40), (190, .24), (140, .17), (80, .165), (34, .215)]), 'black', off=.012, steps=[(g([(62, .300), (110, .310), (150, .330), (150, .245), (90, .205), (56, .235)]), -.004, .003)], name='temple')
        P(m([(26, .205), (60, .145), (20, .075), (-30, .085), (-64, .22), (-66, .40), (-46, .305), (-22, .200), (4, .172)]), 'bone', off=.014, name='jaw', grooves=[(g([(14, .10), (-28, .16), (-56, .30)]), .0026, .0032)])
        P(m([(186, .215), (212, .30), (212, .42), (240, .42), (246, .22), (215, .13)]), 'gun', off=.009)
def limbs():
    # thigh
    L = Surf([(HIP + V((0, 0, .03)), .092, .100, .112), (HIP.lerp(KNEE, .30), .096, .108, .108, 2.4), (HIP.lerp(KNEE, .7), .076, .086, .082, 2.4), (KNEE + V((0, 0, .02)), .062, .070, .068)], True); both(body(L, 'rubber', nu=48, nv=40)); P = lambda S, o, m='bone', **k: plate(S, o, m, **{**dict(mirror=True, edge=.0032, corner=.008, step=.0095, off=.014, thick=.012), **k})
    P(L, [(-.13, .22), (.0, .14), (.10, .20), (.14, .55), (.08, .86), (-.04, .90), (-.12, .60)], shape=lambda u, v: .006 * bump(((u + .5) % 1) - .5, 0, .14), steps=[([(-.06, .32), (.0, .27), (.06, .32), (.07, .56), (.0, .66), (-.06, .56)], -.004, .004)], name='thigh', screws=True)
    P(L, [(.13, .10), (.36, .10), (.38, .45), (.30, .74), (.17, .78), (.165, .50)], 'black', grooves=[([(.13, .34), (.38, .34)], .003, .004)]); P(L, [(.41, .16), (.60, .16), (.62, .60), (.52, .80), (.42, .70)], 'bone', off=.012, grooves=[([(.41, .50), (.62, .50)], .003, .004)])
    P(L, [(.65, .2), (.83, .24), (.84, .62), (.74, .80), (.66, .66)], 'black', off=.010)
    # knee
    lathe([(.040, -.012), (.040, .010), (.034, .014), (.022, .014), (.020, .009), (.0002, .009)], KNEE + V((.060, .005, 0)), (1, 0, 0), 'gun', 40, 'pivot', True)
    K = Surf([(KNEE + V((0, 0, .085)), .066, .076, .070, 2.6), (KNEE, .068, .090, .070, 2.6), (KNEE - V((0, 0, .075)), .068, .078, .070, 2.6)], True)
    P(K, [(-.10, .12), (.0, .0), (.10, .12), (.12, .52), (.0, .96), (-.12, .52)], off=.020, thick=.016, edge=.004, shape=lambda u, v: .012 * bump(((u + .5) % 1) - .5, 0, .13), step=.0085, name='knee')
    # shin and calf
    B = Surf([(KNEE - V((0, 0, .02)), .062, .068, .066), (KNEE.lerp(ANK, .32), .072, .070, .100, 2.4), (KNEE.lerp(ANK, .7), .056, .056, .068, 2.4), (ANK, .050, .054, .060)], True); both(body(B, 'rubber', nu=48, nv=40))
    P(B, [(-.14, .16), (-.06, .24), (.06, .24), (.14, .16), (.17, .50), (.13, .96), (.0, 1.0), (-.13, .96), (-.17, .50)], off=.016, thick=.013, shape=lambda u, v: .012 * bump(((u + .5) % 1) - .5, 0, .16), name='shin', screws=True, grooves=[([(-.155, .62), (0, .72), (.155, .62)], .003, .004)])
    P(B, [(.17, .10), (.34, .06), (.44, .16), (.44, .60), (.34, .82), (.20, .70), (.21, .45)], 'black', off=.018, thick=.014, crown=.006, steps=[([(.25, .20), (.38, .20), (.39, .54), (.33, .66), (.26, .56)], -.006, .004)], name='calf'); P(B, [(.56, .16), (.66, .06), (.83, .10), (.80, .45), (.80, .70), (.66, .82), (.56, .60)], 'black', off=.016, thick=.012)
    P(B, [(.455, .16), (.545, .16), (.545, .84), (.455, .84)], 'hot', off=.004, thick=.004, corner=.003)
    for i in range(6): v = .20 + .105 * i; P(B, [(.445, v), (.5, v + .03), (.555, v), (.555, v + .055), (.5, v + .085), (.445, v + .055)], 'gun', off=.018, thick=.012, corner=.003, edge=.0022, step=.0075)
    # foot
    F = Surf([((.150, .115, .050), .042, .040, .040, 2.8), ((.151, .05, .068), .054, .062, .062, 2.8), ((.155, -.04, .055), .060, .050, .050, 2.8), ((.160, -.125, .036), .058, .032, .032, 2.8), ((.160, -.185, .026), .036, .020, .022, 2.8)], False)
    def foot(name, y0, y1, off, m):
        PP = []; n, k = 14, 40; R = [((.150, .120), (.040, .085)), ((.150, .06), (.055, .135)), ((.154, -.01), (.060, .118)), ((.158, -.08), (.062, .082)), ((.160, -.14), (.054, .060)), ((.160, -.185), (.034, .040))]
        for j in range(n + 1):
            y = y0 + (y1 - y0) * j / n; i = max(q for q in range(5) if R[q][0][1] >= y - 1e-9 or q == 0); t = (R[i][0][1] - y) / (R[i][0][1] - R[i + 1][0][1]); t = max(0, min(1, t)); x = R[i][0][0] * (1 - t) + R[i + 1][0][0] * t; w = (R[i][1][0] * (1 - t) + R[i + 1][1][0] * t) + off; h = R[i][1][1] * (1 - t) + R[i + 1][1][1] * t + off; e = min(1, .86 + .14 * min(j, n - j) / 1.5)
            for q in range(k): a = 2 * math.pi * q / k; c, s = math.cos(a), math.sin(a); PP.append(V((x + w * e * math.copysign(abs(c) ** .6, c), y, h * .5 + (h * .5 - .001) * e * math.copysign(abs(s) ** (.75 if s > 0 else .35), s))))
        o = link(name, PP, [(j * k + q, j * k + (q + 1) % k, (j + 1) * k + (q + 1) % k, (j + 1) * k + q) for j in range(n) for q in range(k)] + [tuple(range(k)), tuple(n * k + q for q in range(k))[::-1]], m); bpy.context.view_layer.objects.active = o; o.data.validate(); smooth_by_angle(o, 40); return both(o)
    foot('sole', .125, -.186, -.006, 'rubber'); foot('heel', .124, .052, .004, 'black'); foot('arch', .040, -.030, .003, 'bone'); foot('arch2', -.040, -.092, .003, 'black'); foot('toe', -.102, -.190, .005, 'bone')
    # arm
    A = Surf([(SH, .062, .066, .066), (SH.lerp(EL, .45), .064, .070, .070), (EL, .048, .052, .052)], True); both(body(A, 'rubber', nu=40, nv=30))
    P(A, [(.02, .30), (.25, .26), (.48, .30), (.46, .76), (.25, .88), (.05, .76)], 'black', off=.012, thick=.010, grooves=[([(.03, .56), (.47, .56)], .003, .004)]); P(A, [(.60, .34), (.90, .34), (.88, .76), (.62, .76)], 'gun', off=.007, thick=.006)
    lathe([(.034, -.02), (.034, .010), (.029, .014), (.018, .014), (.016, .009), (.0002, .009)], EL + V((.044, .006, .012)), (1, 0, .4), 'steel', 40, 'elbow', True)
    G = Surf([(EL + (EL - WR) * .06, .056, .062, .068, 2.5), (EL.lerp(WR, .30), .070, .072, .086, 2.6), (EL.lerp(WR, .72), .056, .058, .064, 2.6), (WR, .044, .048, .050, 2.5)], True); both(body(G, 'rubber', nu=48, nv=36))
    P(G, [(.06, .06), (.25, -.0), (.44, .06), (.45, .50), (.36, .92), (.25, .99), (.14, .92), (.05, .50)], off=.018, thick=.014, edge=.004, shape=lambda u, v: .009 * bump(u, .25, .16), steps=[([(.15, .20), (.25, .16), (.35, .20), (.34, .50), (.25, .66), (.16, .50)], -.005, .004)], name='forearm', screws=True)
    P(G, [(.52, .10), (.70, .06), (.70, .88), (.60, .92), (.52, .60)], 'black', off=.014); P(G, [(.79, .06), (.98, .10), (.98, .60), (.90, .92), (.79, .88)], 'black', off=.014); P(G, [(.72, .12), (.77, .12), (.77, .84), (.72, .84)], 'hot', off=.003, thick=.003, corner=.002)
    # shoulder: three thick overlapping shells
    U = Surf([(V((.165, .010, 1.590)), .045, .100, .110, 2.6), (V((.255, .010, 1.600)), .052, .122, .130, 3.0), (V((.352, .012, 1.560)), .056, .122, .128, 3.1), (V((.402, .018, 1.440)), .042, .100, .104, 3.0)], True)
    for i, (v0, v1, o, m) in enumerate(((.68, 1.0, .004, 'black'), (.40, .84, .013, 'bone'), (.02, .56, .023, 'bone'))):
        e = .06 * i; P(U, [(-.03 + e * .3, v0 + .05), (.12, v0), (.38, v0), (.53 - e * .3, v0 + .05), (.51, v1 - .10), (.36, v1 - .02), (.25, v1), (.14, v1 - .02), (-.01, v1 - .10)], m, off=o, thick=.014, edge=.004, corner=.012, name='pauldron', screws=True, shape=lambda u, v: .006 * bump(u, .25, .22), grooves=[([(.05, (v0 + v1) / 2), (.45, (v0 + v1) / 2)], .003, .004)] if i == 1 else [], steps=[([(.10, v0 + .10), (.40, v0 + .10), (.38, v1 - .14), (.12, v1 - .14)], -.005, .005)] if i == 2 else [])
def hands():
    d = V((.02, -.10, -.99)).normalized(); f = (V((0, -1, 0)) - d * V((0, -1, 0)).dot(d)).normalized(); inn = d.cross(f).normalized(); inn = inn if inn.x < 0 else -inn; w = WR + d * .012
    H = Surf([(w, .034, .038, .038, 2.8), (w + d * .045, .030, .048, .046, 3), (w + d * .088, .026, .050, .046, 3)], True); both(body(H, 'rubber', nu=40, nv=16)); plate(H, [(.06, .06), (.44, .06), (.47, .60), (.42, .96), (.08, .96), (.03, .60)], 'bone', off=.010, thick=.008, edge=.0026, corner=.006, step=.007, mirror=True, grooves=[([(.10, .55), (.40, .55)], .0025, .003)]); plate(H, [(.60, .15), (.90, .15), (.90, .85), (.60, .85)], 'gun', off=.004, thick=.004, edge=.0015, corner=.004, step=.008, mirror=True)
    def seg(a, b, r, m='black'):
        ax = b - a; l = ax.length; lathe([(r * .82, 0), (r, l * .10), (r, l * .72), (r * .86, l * .90), (r * .5, l)], a, ax, m, 18, 'finger', True)
    for i in range(4):
        q = w + d * .092 + f * (.036 - .024 * i); l = (.043, .048, .045, .037)[i]; dd = d; p = q; 
        for k, (sc, c) in enumerate(((1, .22 + .05 * i), (.72, .62 + .05 * i), (.58, .50))):
            dd = (dd * math.cos(c) + inn * math.sin(c)).normalized() if k == 0 else (dd * math.cos(c) + (inn - dd * inn.dot(dd)).normalized() * math.sin(c)).normalized(); e = p + dd * l * sc; seg(p, e, .0118 - .0012 * k, 'black' if k != 1 else 'bone'); lathe([(.0002, -.0085), (.006, -.0075), (.0088, 0), (.006, .0075), (.0002, .0085)], p, f, 'steel', 14, 'knuckle', True); p = e
    p = w + d * .030 + f * .040 + inn * .010
    for k, (l, v) in enumerate(((.042, d * .7 + f * .62 + inn * .35), (.034, d * .86 + f * .2 + inn * .5), (.026, d * .85 + inn * .6))): e = p + v.normalized() * l; seg(p, e, .0135 - .0015 * k, 'bone' if k == 1 else 'black'); p = e
def fins():
    def blade(P, t, m, inset=None):
        P = [V(p) for p in P]; n = (P[1] - P[0]).cross(P[-1] - P[0]).normalized() * t / 2; k = len(P); c = sum(P, V((0, 0, 0))) / k; I = [c + (p - c) * .86 for p in P]
        W = [p + n * .15 for p in P] + [p - n * .15 for p in P] + [p + n for p in I] + [p - n for p in I]
        o = link('fin', W, [tuple(range(2 * k, 3 * k)), tuple(range(3 * k, 4 * k))[::-1]] + [f for i in range(k) for j in [(i + 1) % k] for f in ((i, i + k, j + k, j), (i, j, j + 2 * k, i + 2 * k), (j + k, i + k, i + 3 * k, j + 3 * k))], m, False); b = o.modifiers.new('b', 'BEVEL'); b.width = .0022; b.segments = 3
        q = mirrored(o); b = q.modifiers.new('b', 'BEVEL'); b.width = .0022; b.segments = 3
    for (x, y, z), (dx, dy, dz), l, w in (((.075, .165, 1.475), (.30, .52, .80), .46, .135), ((.070, .160, 1.390), (.42, .74, .50), .44, .125), ((.064, .145, 1.305), (.46, .86, .10), .36, .105), ((.058, .130, 1.225), (.42, .84, -.34), .28, .085)):
        a = V((x, y, z)); d = V((dx, dy, dz)).normalized(); s = V((1, 0, 0)).cross(d).normalized(); s = s if s.z < 0 else -s; s = (s - d * s.dot(d)).normalized()
        blade([a - s * w * .38, a + d * l * .28 - s * w * .55, a + d * l - s * w * .12, a + d * l * .96 + s * w * .06, a + d * l * .60 + s * w * .42, a + d * l * .05 + s * w * .45], .022, 'bone'); blade([a + d * .01 + s * w * .47, a + d * l * .60 + s * w * .45, a + d * l * .90 + s * w * .13, a + d * l * .60 + s * w * .53, a + d * .01 + s * w * .56], .010, 'hot')
        blade([a - s * w * .5 - d * .05, a - s * w * .62 + d * l * .22, a + s * w * .3 + d * l * .30, a + s * w * .68 + d * l * .10, a + s * w * .55 - d * .05], .036, 'black'); lathe([(.017, -.022), (.017, .022), (.012, .025), (.0002, .025)], a, (1, 0, 0), 'steel', 28, 'hinge', True)
def pose():
    """weight on both feet, one step forward, head turned, arms ready"""
    for o in list(bpy.data.objects):
        if o.type != 'MESH': continue
        n = len(o.data.vertices); c = sum((v.co for v in o.data.vertices), V((0, 0, 0))) / n; s = 1 if c.x > 0 else -1; g = o['g']
        if g == 'head': R = Matrix.Translation((0, .01, 1.68)) @ Matrix.Rotation(-.30, 4, 'Z') @ Matrix.Rotation(.10, 4, 'X') @ Matrix.Translation((0, -.01, -1.68))
        elif g in ('limbs', 'hands') and abs(c.x) < .24 and c.z < 1.0:
            for v in o.data.vertices: k = max(0, .97 - v.co.z); v.co.x += s * k * .115; v.co.y += k * (-.13 if s < 0 else .12)
            continue
        elif g in ('limbs', 'hands') and not (o.get('part') == 'pauldron' or (o.name.startswith('bolt') and c.z > 1.33)) and abs(c.x) > .24:
            p = V((s * SH.x, SH.y, SH.z)); e = V((s * EL.x, EL.y, EL.z)); up = Matrix.Translation(p) @ Matrix.Rotation(.16 if s < 0 else -.14, 4, 'X') @ Matrix.Rotation(-s * .07, 4, 'Y') @ Matrix.Translation(-p); R = up
            if c.z < 1.185 or 'forearm' in o.name: R = up @ Matrix.Translation(e) @ Matrix.Rotation(-.62 if s < 0 else -.34, 4, 'X') @ Matrix.Rotation(s * .16, 4, 'Y') @ Matrix.Translation(-e)
        else: continue
        o.data.transform(R)
def build(posed=True):
    for f in (torso, head, limbs, hands, fins):
        old = set(bpy.data.objects); f()
        for o in set(bpy.data.objects) - old: o['g'] = f.__name__
    if posed: pose()
if __name__ == '__main__':
    import sys, time; t = time.time(); reset(); build(); print('DONE build', round(time.time() - t), 's', len(bpy.data.objects)); n = int(sys.argv[1]) if len(sys.argv) > 1 else 24
    studio(strength=.16, bg=(.0035, .004, .005)); which = os.environ.get('V', 'fbc')
    for k, c, to, l in (('d', (-.42, -.95, 1.47), (.0, -.13, 1.375), 80), ('f', (-1.5, -4.7, .72), (0, .03, 1.02), 74), ('b', (2.3, 4.3, 1.5), (0, .08, 1.04), 72), ('c', (-.80, -1.65, 1.50), (0, 0, 1.50), 74)):
        if k in which: shot(f'v_{k}.png', c, to, l, *((1000, 660) if k == 'd' else (760, 1100)), n)
