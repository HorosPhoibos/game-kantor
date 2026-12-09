# Badan petarung dari MakeHuman (MPFB2, aset CC0): manusia + kemeja & jeans (male_casualsuit01),
# dipotong per tulang lalu ditaruh di kerangka game (dada, pinggul, lengan atas, paha, betis).
# Hasil: tools/manusia.json, dibaca tools/bentuk.py. Butuh add-on MPFB + paket makehuman_system_assets:
#   for b in sedang gemuk kurus; do BADAN=$b BLENDER_USER_RESOURCES=<folder berisi extensions/user_default/mpfb> Blender -b --factory-startup --python tools/manusia.py; done
import bpy, json, os, math
from mathutils import Vector, Matrix
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "manusia.json")
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
md = TargetService.get_default_macro_info_dict()
# varian badan: BADAN=sedang (default) | gemuk | kurus ; tiap varian ditulis ke kunci "<bagian>" atau "<bagian>_<varian>"
BADAN = os.environ.get("BADAN", "sedang")
md.update(gender=1.0, age=.42, proportions=.7, **{"sedang": dict(muscle=.8, weight=.55), "gemuk": dict(muscle=.45, weight=1.0), "kurus": dict(muscle=.55, weight=.12)}[BADAN])
md["race"] = {"asian": .7, "caucasian": .15, "african": .15}
body = HumanService.create_human(macro_detail_dict=md)
rig = HumanService.add_builtin_rig(body, "game_engine")
suit = HumanService.add_mhclo_asset(os.path.join(LocationService.get_user_data("clothes"), "male_casualsuit01", "male_casualsuit01.mhclo"), body, subdiv_levels=0)

# ukuran game (real3d.js R.DIM)
D = dict(hip=1.36, hx=.17, sx=.42, torso=1.04, ua=.52, th=.665, sn=.66, ankle=.09)
g = lambda p: Vector((p.x, p.z, -p.y))           # Blender (Z atas, -Y depan) -> game (Y atas, +Z depan)
B = {b.name: (g(rig.matrix_world @ b.head_local), g(rig.matrix_world @ b.tail_local)) for b in rig.data.bones}
SH = (B["upperarm_l"][0] + B["upperarm_r"][0]) / 2; HP = (B["thigh_l"][0] + B["thigh_r"][0]) / 2
ky = D["torso"] / (SH.y - HP.y)                   # tinggi badan
def torso_map(o, sxs, sxh, kz):
    def f(p):
        t = min(1, max(0, (p.y - HP.y) / (SH.y - HP.y)))
        sx = sxh + (sxs - sxh) * t
        return Vector(((p.x - o.x) * sx, (p.y - o.y) * ky, (p.z - o.z) * kz))
    return f
def limb_map(bn, L, cs, front=Vector((0, 0, 1))):
    h, t = B[bn]; Y = (t - h).normalized(); Z = (front - Y * front.dot(Y)).normalized(); X = Y.cross(Z); ks = L / (t - h).length
    return lambda p: Vector(((p - h).dot(X) * cs, (p - h).dot(Y) * ks, (p - h).dot(Z) * cs))
SXS = D["sx"] / B["upperarm_l"][0].x; SXH = D["hx"] / B["thigh_l"][0].x          # pinggul pas dengan jarak kaki game
PART = {
    "chest": (["spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01"], torso_map(SH, SXS, SXH, 2.05), .3),
    "pelvis": (["pelvis", "spine_01"], torso_map(HP, SXS, SXH, 2.05), .3),
    "uarm": (["upperarm_l"], limb_map("upperarm_l", D["ua"], 2.25), .5),
    "thigh": (["thigh_l"], limb_map("thigh_l", D["th"], 2.0), .5),
    "shin": (["calf_l"], limb_map("calf_l", D["sn"], 1.95), .5),
}

def mesh_data(ob, masks=True):
    # mesh dievaluasi (mask helper & badan yang tertutup baju dibuang), tanpa armature (pose diam)
    for m in ob.modifiers: m.show_viewport = (m.type == 'MASK') and masks
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); me = ev.to_mesh()
    names = {vg.index: vg.name for vg in ob.vertex_groups}
    W = [{names[e.group]: e.weight for e in v.groups if e.group in names} for v in me.vertices]
    P = [g(ob.matrix_world @ v.co) for v in me.vertices]
    uv = me.uv_layers.active.data if me.uv_layers.active else None
    F = []
    for poly in me.polygons:
        U = None
        if uv: U = sum((uv[li].uv for li in poly.loop_indices), Vector((0, 0))) / poly.loop_total
        F.append((list(poly.vertices), U))
    return P, W, F

def suit_mat(U, img):
    # dari letak UV di tekstur: kemeja (kiri & kanan), jeans (tengah), sepatu (pojok atas), ikat pinggang (gelap di atas jeans)
    u, v = U.x, 1 - U.y
    if v < .3 and u < .33 or (u > .7 and v < .2): return None            # sepatu: pakai sepatu game
    if .35 < u < .72:
        w, h = img.size; px = img.pixels
        i = ((h - 1 - int(v * (h - 1))) * w + int(u * (w - 1))) * 4
        lum = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2]
        return "belt" if lum < .1 else "jeans"
    return "shirt"

img = None
for m in suit.data.materials:
    for n in (m.node_tree.nodes if m and m.node_tree else []):
        if n.type == 'TEX_IMAGE' and n.image and "diffuse" in n.image.filepath: img = n.image
px_cache = list(img.pixels[:]);
class _I: pass
IM = _I(); IM.size = img.size; IM.pixels = px_cache

out = {k: {"v": [], "f": [], "m": []} for k in PART}
ARM = ("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")
LEG = ("thigh", "calf", "foot", "ball")
MATS = ["shirt", "jeans", "belt", "skin"]
def along(bn, c):
    h, t = B[bn]; d = t - h; return (c - h).dot(d) / d.length_squared
def plane(bn, t):                        # bidang tegak lurus tulang di titik t (0 pangkal, 1 ujung)
    h, e = B[bn]; return h + (e - h) * t, (e - h).normalized()
raw = {k: [] for k in PART}              # part -> [(titik-titik, bahan, arm?)]
def put(ob, kind):
    P, W, F = mesh_data(ob)
    for vs, U in F:
        c = sum((P[i] for i in vs), Vector()) / len(vs)
        w = {}
        for i in vs:
            for k, x in W[i].items(): w[k] = w.get(k, 0) + x / len(vs)
        arm = sum(x for k, x in w.items() if k.startswith(ARM)); leg = sum(x for k, x in w.items() if k.startswith(LEG))
        reg = "arm" if arm > .5 else "leg" if leg > .5 else "torso"
        if kind == "suit":
            mt = suit_mat(U, IM)
            if mt is None: continue
        else:
            if reg != "torso" or w.get("head", 0) > .2 or c.y < SH.y - .06: continue   # kulit: cuma leher
            mt = "skin"
        L = c.x > 0; ua = "upperarm_l" if L else "upperarm_r"; tu = along(ua, c); tt = along("thigh_l" if L else "thigh_r", c); tc = along("calf_l" if L else "calf_r", c)
        hy = (c.y - HP.y) / (SH.y - HP.y)
        h, e = B[ua]; isarm = tu > -.3 and (c - (h + (e - h) * min(max(tu, 0), 1))).length < .11 and c.y > HP.y + .1
        pts = [P[i] for i in vs]
        if (not isarm and reg != "arm") or tu < .35:
            if hy > (-.05 if mt in ("shirt", "skin") else .15) and reg != "leg": raw["chest"].append((pts, mt, isarm or reg == "arm", L))
        if hy < .45 and tt < .35 and not isarm and reg != "arm": raw["pelvis"].append((pts, mt, False, L))
        if isarm and L and tu < 1 and (c - (h + (e - h) * min(max(tu, 0), 1))).length < .08: raw["uarm"].append((pts, mt, True, L))
        if L and not isarm and reg != "arm" and tt > -.25 and tc < .25 and hy < .2: raw["thigh"].append((pts, mt, False, L))
        if L and not isarm and reg != "arm" and tc > -.25 and hy < 0: raw["shin"].append((pts, mt, False, L))
put(body, "skin"); put(suit, "suit")

import bmesh
def cut(bm, co, no, only=None):
    # buang sisi (p-co)·no < 0, potongan rata; 'only' membatasi ke sebagian muka
    fs = [f for f in bm.faces if only is None or only(f)]
    if not fs: return
    gm = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    r = bmesh.ops.bisect_plane(bm, geom=gm, plane_co=co, plane_no=no, clear_inner=True, dist=1e-5)
out = {}
TH = (B["thigh_l"][1] - B["thigh_l"][0]).length
for part, F in raw.items():
    bm = bmesh.new(); vm = {}; arml = bm.faces.layers.int.new("arm"); side = bm.faces.layers.int.new("side")
    for pts, mt, isa, L in F:
        vv = []
        for p in pts:
            k = (round(p.x, 6), round(p.y, 6), round(p.z, 6))
            if k not in vm: vm[k] = bm.verts.new(p)
            vv.append(vm[k])
        try: f = bm.faces.new(vv)
        except ValueError: continue
        f.material_index = MATS.index(mt); f[arml] = 1 if isa else 0; f[side] = 1 if L else 0
    bm.verts.ensure_lookup_table()
    if part == "chest":
        cut(bm, Vector((0, HP.y + .02 * (SH.y - HP.y), 0)), Vector((0, 1, 0)))
        for s_, bn in ((1, "upperarm_l"), (0, "upperarm_r")):
            co, no = plane(bn, .06); cut(bm, co, -no, lambda f, s_=s_: f[arml] and f[side] == s_)
    elif part == "pelvis":
        cut(bm, Vector((0, HP.y - .15 * TH, 0)), Vector((0, 1, 0))); cut(bm, Vector((0, HP.y + .4 * (SH.y - HP.y), 0)), Vector((0, -1, 0)))
    elif part == "uarm":
        co, no = plane("upperarm_l", -.02); cut(bm, co, no); co, no = plane("upperarm_l", .88); cut(bm, co, -no)
    elif part == "thigh":
        co, no = plane("thigh_l", 0); cut(bm, co, no); co, no = plane("calf_l", .1); cut(bm, co, -no)
    elif part == "shin":
        co, no = plane("calf_l", -.08); cut(bm, co, no)
    fn = PART[part][1]; bm.verts.index_update()
    o = out[part] = {"v": [], "f": [], "m": []}
    for v in bm.verts:
        q = fn(v.co)
        if part == "uarm":                 # pinggir atas lengan masuk ke dalam bahu (tidak mencuat saat lengan diangkat)
            k = .72 + .28 * min(1, max(0, (q.y + .02) / .14)); q.x *= k; q.z *= k
        if part == "pelvis" and q.y < .02:  # ujung bawah pinggul masuk ke dalam paha (tidak melebar seperti rok)
            k = .8 + .2 * min(1, max(0, (q.y + .1) / .12)); cx = math.copysign(D["hx"], q.x); q.x = cx + (q.x - cx) * k; q.z *= k
        o["v"] += [round(x, 4) for x in q]
    for f in bm.faces:
        if f.calc_area() < 1e-10: continue
        mt = MATS[f.material_index]
        o["f"].append([v.index for v in f.verts]); o["m"].append("jeans" if mt == "belt" and part not in ("chest", "pelvis") else mt)
    bm.free()
# ===== badan utuh (skinned): satu kain, melentur di bahu, pinggang, lutut =====
# tulang game (urutan = indeks): pinggul, dada, lengan atas kanan/kiri, paha kanan/kiri, betis kanan/kiri (0 = sisi -x)
GB = ["pelvis", "chest", "ua0", "ua1", "th0", "th1", "sn0", "sn1"]
MAPB = {"pelvis": 0, "spine_01": 0, "spine_02": 1, "spine_03": 1, "neck_01": 1, "head": 1, "clavicle_l": 1, "clavicle_r": 1,
        "thigh_r": 4, "thigh_l": 5, "calf_r": 6, "foot_r": 6, "ball_r": 6, "calf_l": 7, "foot_l": 7, "ball_l": 7}
def gbone(name):
    if name in MAPB: return MAPB[name]
    if name.endswith("_l") and name.startswith(ARM): return 3
    if name.endswith("_r") and name.startswith(ARM): return 2
    return None
def frame(bn):                                    # sumbu tulang (sama seperti limb_map & bone()/fix() di real3d.js)
    h, t = B[bn]; Y = (t - h).normalized(); Z = (Vector((0, 0, 1)) - Y * Y.z).normalized(); return Y.cross(Z), Y, Z
REST = {}; LOC = {}
REST["pelvis"] = (Vector((0, D["hip"], 0)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))); LOC["pelvis"] = PART["pelvis"][1]
REST["chest"] = (Vector((0, D["hip"] + D["torso"], 0)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))); LOC["chest"] = PART["chest"][1]
for i, sd in ((0, "r"), (1, "l")):
    sx = 1 if i else -1
    X, Y, Z = frame("upperarm_" + sd); REST["ua%d" % i] = (Vector((sx * D["sx"], D["hip"] + D["torso"], 0)), X, Y, Z); LOC["ua%d" % i] = limb_map("upperarm_" + sd, D["ua"], 2.25)
    X, Y, Z = frame("thigh_" + sd); o = Vector((sx * D["hx"], D["hip"], 0)); REST["th%d" % i] = (o, X, Y, Z); LOC["th%d" % i] = limb_map("thigh_" + sd, D["th"], 2.0)
    X2, Y2, Z2 = frame("calf_" + sd); REST["sn%d" % i] = (o + Y * D["th"], X2, Y2, Z2); LOC["sn%d" % i] = limb_map("calf_" + sd, D["sn"], 1.95)
def rest_pos(p, ws):
    q = Vector()
    for b, w in ws:
        O, X, Y, Z = REST[GB[b]]; l = LOC[GB[b]](p); q += (O + X * l.x + Y * l.y + Z * l.z) * w
    return q
kul = {"v": [], "f": [], "m": [], "j": [], "w": [], "R": {}}
for k in GB:
    O, X, Y, Z = REST[k]; kul["R"][k] = [round(x, 5) for x in (X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z, O.x, O.y, O.z)]
def skin_put(ob, kind):
    P, W, F = mesh_data(ob); idx = {}
    for vs, U in F:
        w = {}
        for i in vs:
            for k, x in W[i].items(): w[k] = w.get(k, 0) + x / len(vs)
        arm = sum(x for k, x in w.items() if k.startswith(ARM)); leg = sum(x for k, x in w.items() if k.startswith(LEG))
        reg = "arm" if arm > .5 else "leg" if leg > .5 else "torso"
        c = sum((P[i] for i in vs), Vector()) / len(vs)
        if kind == "suit":
            mt = suit_mat(U, IM)
            if mt is None: continue
            if sum(x for k, x in w.items() if k.startswith(("lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))) > .3: continue   # lengan digulung sampai siku
        else:
            if reg != "torso" or w.get("head", 0) > .2 or c.y < SH.y - .06: continue
            mt = "skin"
        q = []
        for i in vs:
            if (kind, i) not in idx:
                acc = {}
                for k, x in W[i].items():
                    b = gbone(k)
                    if b is not None and x > 0: acc[b] = acc.get(b, 0) + x
                if not acc: acc = {1: 1}
                top = sorted(acc.items(), key=lambda t: -t[1])[:4]; sm = sum(x for _, x in top); top = [(b, x / sm) for b, x in top]
                idx[(kind, i)] = len(kul["v"]) // 3; kul["v"] += [round(x, 4) for x in rest_pos(P[i], top)]
                top += [(0, 0)] * (4 - len(top)); kul["j"] += [b for b, _ in top]; kul["w"] += [round(x, 3) for _, x in top]
            q.append(idx[(kind, i)])
        kul["f"].append(q); kul["m"].append("jeans" if mt == "belt" and c.y < HP.y - .02 else mt)
skin_put(body, "skin"); skin_put(suit, "suit")
out["kulit"] = kul
print("KULIT", len(kul["v"]) // 3, "v", len(kul["f"]), "f")
old = json.load(open(OUT)) if os.path.exists(OUT) else {}
old = {k: o for k, o in old.items() if k.startswith("kulit")}   # hanya badan skinned yang dipakai game
old.update({(k if BADAN == "sedang" else k + "_" + BADAN): o for k, o in out.items() if k == "kulit"})
json.dump(old, open(OUT, "w"), separators=(",", ":"))
for k, o in out.items(): print("PART", k, len(o["v"]) // 3, "v", len(o["f"]), "f", {m: o["m"].count(m) for m in set(o["m"])})
print("SAVED", OUT, os.path.getsize(OUT))
