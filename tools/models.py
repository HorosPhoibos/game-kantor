# Pabrik model 3D Ring Kantor. Semua bentuk dibuat dari nol di sini, lalu diekspor ke ../models.js
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/models.py
# Koordinat: sumbu Y ke atas (sama seperti three.js).
import bpy, bmesh, math, base64, json, os, random
from array import array
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
import numpy as np
random.seed(7)
PI = math.pi; TAU = PI * 2
# tex: 0 polos, 1 kain, 2 kayu, 3 plastik bertekstur, 4 logam sikat, 5 kardus, 6 kulit/skin, 7 rambut, 8 bulu
def C(c, r=.55, m=0., e=0., t=3): return (c, r, m, e, t)

class Model:
    def __init__(s): s.parts = []; s.skin = {}   # parts: (verts, faces, mat, smoothAngle, glass); skin: no.part -> [(j4, w4)] per titik
    def add(s, bm, mat, T=None, ang=50, glass=False):
        bm.verts.ensure_lookup_table()
        T = T or Matrix()
        s.parts.append(([T @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat, ang, glass)); bm.free()
        if getattr(s, 'bi', None) is not None: s.skin[len(s.parts) - 1] = [((s.bi, 0, 0, 0), (1, 0, 0, 0))] * len(s.parts[-1][0])
    def raw(s, v, f, mat, ang=50, T=None, glass=False, skin=None):
        T = T or Matrix(); s.parts.append(([T @ Vector(p) for p in v], f, mat, ang, glass))
        if skin is None and getattr(s, 'bi', None) is not None: skin = [((s.bi, 0, 0, 0), (1, 0, 0, 0))] * len(v)   # benda tempelan ikut satu tulang
        if skin is not None: s.skin[len(s.parts) - 1] = skin
    def merge(s, o, T=None):
        T = T or Matrix()
        for v, f, m, a, g in o.parts: s.parts.append(([T @ p for p in v], f, m, a, g))
        return s

def TR(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    S = s if isinstance(s, tuple) else (s, s, s)
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Diagonal((*S, 1))

def box(M, w, h, d, mat, x=0, y=0, z=0, b=.03, seg=2, rx=0, ry=0, rz=0, glass=False, taper=1.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.y > 0 else 1
        v.co = Vector((v.co.x * w * k, v.co.y * h, v.co.z * d * k))
    b = min(b, min(w, h, d) * .48)
    if b > .0005: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    M.add(bm, mat, TR(x, y, z, rx, ry, rz), glass=glass)

def lathe(M, prof, mat, n=24, T=None, glass=False, ang=50, caps=True, ry=None):
    v = []; f = []
    for (r, y) in prof:
        for i in range(n):
            a = i / n * TAU; v.append((math.sin(a) * r, y, math.cos(a) * r * (ry or 1)))
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n; f.append([k*n+i, k*n+j, (k+1)*n+j, (k+1)*n+i])
    if caps:
        if prof[0][0] > 1e-4: f.append([i for i in range(n)][::-1])
        if prof[-1][0] > 1e-4: f.append([(len(prof)-1)*n+i for i in range(n)])
    M.raw(v, f, mat, ang, T, glass)

def cyl(M, r, h, mat, x=0, y=0, z=0, rx=0, ry=0, rz=0, b=.02, n=20, r2=None, glass=False):
    r2 = r if r2 is None else r2; b = min(b, r*.45, h*.45)
    p = [(r-b, -h/2), (r-b*.3, -h/2+b*.3), (r, -h/2+b), (r2, h/2-b), (r2-b*.3, h/2-b*.3), (r2-b, h/2)]
    lathe(M, p, mat, n, TR(x, y, z, rx, ry, rz), glass)

# lofting: cincin superelips sepanjang sumbu Y.  ring=(y, rx, rz, pow, dx, dz)
# sub: cincin tambahan (Catmull-Rom) di antara tiap pasang cincin -> lebih halus (HD)
# fn(a, y, s, c) -> pengali jari-jari per titik: otot, lipatan kain (a = sudut, s>0 kanan, c>0 depan)
def _crs(rings, sub):
    if sub <= 1: return [tuple(r) + (2,)*(3 - len(r)) if len(r) < 3 else r for r in rings]
    R = [[*r[:3], r[3] if len(r) > 3 else 2, r[4] if len(r) > 4 else 0, r[5] if len(r) > 5 else 0] for r in rings]; out = []
    for k in range(len(R) - 1):
        a, b, c, d = R[max(k-1, 0)], R[k], R[k+1], R[min(k+2, len(R)-1)]
        for j in range(sub):
            t = j / sub; t2 = t*t; t3 = t2*t
            out.append([.5*(2*b[i] + (-a[i]+c[i])*t + (2*a[i]-5*b[i]+4*c[i]-d[i])*t2 + (-a[i]+3*b[i]-3*c[i]+d[i])*t3) if i < 3 else b[i] + (c[i]-b[i])*t for i in range(6)])
    out.append(R[-1]); return out
def loft(M, rings, mat, n=20, T=None, ang=80, capped=True, sub=1, fn=None):
    v = []; f = []
    if sub > 1: rings = _crs(rings, sub)
    for r in rings:
        y, rx, rz = r[:3]; p = r[3] if len(r) > 3 else 2; dx = r[4] if len(r) > 4 else 0; dz = r[5] if len(r) > 5 else 0
        for i in range(n):
            a = i / n * TAU; s, c = math.sin(a), math.cos(a); k = fn(a, y, s, c) if fn else 1
            v.append((dx + math.copysign(abs(s) ** (2/p), s) * rx * k, y, dz + math.copysign(abs(c) ** (2/p), c) * rz * k))
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i+1) % n; f.append([k*n+i, k*n+j, (k+1)*n+j, (k+1)*n+i])
    if capped:
        f.append([i for i in range(n)][::-1]); f.append([(len(rings)-1)*n+i for i in range(n)])
    M.raw(v, f, mat, ang, T)

def tube(M, pts, r, mat, n=10, closed=False, rr=None):
    P = [Vector(p) for p in pts]; v = []; f = []; m = len(P); up = Vector((0, 1, 0))
    prev = None
    for i, p in enumerate(P):
        t = ((P[(i+1) % m] - P[i-1]) if closed else (P[min(i+1, m-1)] - P[max(i-1, 0)])).normalized()
        if prev is None:
            a = up if abs(t.dot(up)) < .9 else Vector((1, 0, 0)); u = t.cross(a).normalized()
        else: u = (prev - t * prev.dot(t)).normalized()
        prev = u; w = t.cross(u); R = rr[i] if rr else r
        for k in range(n):
            an = k / n * TAU; v.append(p + (u * math.cos(an) + w * math.sin(an)) * R)
    for i in range(m if closed else m - 1):
        for k in range(n):
            a = i*n+k; b = i*n+(k+1) % n; c = ((i+1) % m)*n+(k+1) % n; d = ((i+1) % m)*n+k; f.append([a, b, c, d])
    if not closed: f.append(list(range(n))[::-1]); f.append([(m-1)*n+k for k in range(n)])
    M.raw(v, f, mat, 80)

def ball(M, r, mat, x=0, y=0, z=0, s=(1, 1, 1), sub=3, fn=None, rx=0, ry=0, rz=0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if fn:
        for v in bm.verts: v.co = fn(v.co)
    M.add(bm, mat, TR(x, y, z, rx, ry, rz, s), 180)

# gabung beberapa bentuk jadi satu kulit halus (voxel remesh) — dipakai untuk kucing, kepalan, bebek
def blend(M, sub, mat, vox=.04, smooth=6, tris=1500, colorfn=None):
    me = bpy.data.meshes.new('t'); V = []; F = []
    for v, f, *_ in sub.parts:
        o = len(V); V += v; F += [[i+o for i in q] for q in f]
    me.from_pydata(V, [], F); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox
    if smooth: s = ob.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = .5
    d = ob.modifiers.new('d', 'DECIMATE')
    dg = bpy.context.evaluated_depsgraph_get(); n0 = len(ob.evaluated_get(dg).data.polygons) * 2
    d.ratio = 1.0
    ev = ob.evaluated_get(dg); cnt = sum(len(p.vertices) - 2 for p in ev.data.polygons); d.ratio = min(1, tris / max(1, cnt))
    dg.update(); ev = ob.evaluated_get(dg); e = ev.to_mesh()
    vs = [v.co.copy() for v in e.vertices]; fs = [list(p.vertices) for p in e.polygons]
    if colorfn:
        G = {}
        for f in fs:
            c = sum((vs[i] for i in f), Vector()) / len(f); G.setdefault(colorfn(c), []).append(f)
        # simpan sebagai satu mesh dengan warna per muka supaya normal tetap halus
        M.parts.append((vs, fs, [colorfn(sum((vs[i] for i in f), Vector()) / len(f)) for f in fs], 180, False))
    else: M.parts.append((vs, fs, mat, 180, False))
    ev.to_mesh_clear(); bpy.data.objects.remove(ob)

OUT = {}; STAT = []
def finish(name, M, ao=True, dist=.45, strength=.95, uv=None, rays=36, ground=False):
    # susun segitiga + normal berbobot luas + AO per titik
    tv = []; tf = []
    for v, f, mat, ang, glass in M.parts:
        if glass: continue
        o = len(tv); tv += v
        for q in f:
            for k in range(1, len(q)-1): tf.append((o+q[0], o+q[k], o+q[k+1]))
    if ground:
        o = len(tv); tv += [Vector((-99, -.002, -99)), Vector((99, -.002, -99)), Vector((99, -.002, 99)), Vector((-99, -.002, 99))]; tf += [(o, o+2, o+1), (o, o+3, o+2)]
    bvh = BVHTree.FromPolygons(tv, tf) if ao and tf else None
    dirs = []
    for i in range(rays):
        z = math.sqrt((i+.5)/rays); r = math.sqrt(1-z*z); a = i*2.39996; dirs.append((math.cos(a)*r, math.sin(a)*r, z))
    pal = []; pidx = {}
    groups = {0: ([], [], [], [], {}, []), 1: ([], [], [], [], {}, [])}   # pos,nor,pal,ao,map,idx
    SK = {0: [], 1: []}; skinned = bool(M.skin); BI = 0; BIND = getattr(M, 'bind', None)
    UV = {0: [], 1: []}; aoC = {}
    for pi_, (v, f, mat, ang, glass) in enumerate(M.parts):
        P, N, K, A, mp, I = groups[1 if glass else 0]; U = UV[1 if glass else 0]; sk = M.skin.get(pi_); SKg = SK[1 if glass else 0]
        fn = []; adj = {}
        for fi, q in enumerate(f):
            n = Vector((0, 0, 0)); 
            for k in range(1, len(q)-1): n += (v[q[k]]-v[q[0]]).cross(v[q[k+1]]-v[q[0]])
            ar = n.length; fn.append((n/ar if ar > 1e-12 else Vector((0, 1, 0)), ar))
            for i in q: adj.setdefault(i, []).append(fi)
        cs = math.cos(math.radians(ang)); mp = {}
        for fi, q in enumerate(f):
            n0, a0 = fn[fi]
            if a0 < 1e-12: continue
            mt = mat[fi] if isinstance(mat, list) else mat
            if mt not in pidx: pidx[mt] = len(pal); pal.append(mt)
            ids = []
            for i in q:
                n = Vector((0, 0, 0))
                for g in adj[i]:
                    if ang >= 180 or fn[g][0].dot(n0) > cs: n += fn[g][0] * fn[g][1]
                n = n.normalized() if n.length > 1e-12 else n0
                key = (i, pidx[mt], round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in mp:
                    mp[key] = len(P); p = v[i]; P.append(p); N.append(n); K.append(pidx[mt])
                    if skinned: SKg.append(sk[i] if sk else ((BI, 0, 0, 0), (1, 0, 0, 0)))
                    if uv: U.append(uv(p, i))
                    if bvh:
                        t = n.orthogonal().normalized(); b = n.cross(t); hit = 0; org = p + n*.004
                        for dx, dy, dz in dirs:
                            h = bvh.ray_cast(org, t*dx + b*dy + n*dz, dist)
                            if h[0] is not None: hit += 1 - .6*h[3]/dist
                        A.append(max(.12, 1 - strength*hit/rays))
                    else: A.append(1)
                ids.append(mp[key])
            for k in range(1, len(ids)-1): I += [ids[0], ids[k], ids[k+1]]
    o = {"pal": [list(p) for p in pal]}; tri = 0
    for g, nm in ((0, 's'), (1, 'g')):
        P, N, K, A, _, I = groups[g]
        if not P: continue
        p = np.array([[*q] for q in P]); lo = p.min(0); hi = p.max(0); sc = float(max(hi-lo)) / 65535 or 1e-6
        q = np.round((p - lo)/sc).astype('<u2')
        e = lambda a: base64.b64encode(a.tobytes()).decode()
        o[nm] = {"o": [round(float(x), 5) for x in lo], "k": sc, "p": e(q), "n": e(np.round(np.array([[*x] for x in N])*127).astype('i1')), "c": e(np.array(K, 'u1')), "a": e(np.round(np.array(A)*255).astype('u1')), "i": e(np.array(I, '<u2'))}
        if uv: o[nm]["u"] = e(np.round(np.clip(np.array(UV[g]), 0, 1)*65535).astype('<u2'))
        if skinned:
            o[nm]["j"] = e(np.array([j for j, _ in SK[g]], 'u1')); o[nm]["w"] = e(np.round(np.array([w for _, w in SK[g]])*255).astype('u1'))
        tri += len(I)//3; assert len(P) < 65536
    if BIND: o["R"] = BIND
    OUT[name] = o; STAT.append((name, tri))

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bentuk.py')).read())
js = "/* Dibuat otomatis oleh tools/models.py (Blender). Semua model asli buatan sendiri. */\nwindow.KA_MODELS=" + json.dumps(OUT, separators=(',', ':')) + ";\n"
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models.js'); open(dst, 'w').write(js)
for n, t in STAT: print('%-14s %d' % (n, t))
print('TOTAL tri', sum(t for _, t in STAT), 'bytes', len(js))
