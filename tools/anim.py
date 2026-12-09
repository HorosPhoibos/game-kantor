# Ubah animasi Quaternius Universal Animation Library (CC0) jadi klip pose Ring Kantor (../anim.js)
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/anim.py -- <UAL1.glb> <UAL2.glb>
# Petarung Ring digerakkan lewat angka pose (posisi tangan & kaki, putaran pinggul/dada/kepala) — lihat POSE0 di real3d.js.
# Skrip ini memutar tiap animasi frame demi frame, lalu menghitung angka-angka itu memakai ukuran badan kita (DIM).
import bpy, sys, json, math, os
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "anim.js")
D = dict(hip=1.36, hx=0.17, sx=0.42, torso=1.04, neck=0.73, ua=0.52, fa=0.5, th=0.665, sn=0.66, ankle=0.09)
FPS = 30
WANT = ["Punch_Jab", "Punch_Cross", "Melee_Hook", "Hit_Chest", "Hit_Head", "Hit_Knockback", "Dance_Loop", "Idle_TalkingPhone_Loop",
        "Idle_Talking_Loop", "Idle_FoldArms_Loop", "Idle_No_Loop", "Yes", "LayToIdle", "Consume", "OverhandThrow", "PickUp_Table",
        "Fixing_Kneeling", "Interact", "Sitting_Idle_Loop", "Spell_Simple_Shoot", "Idle_Shield_Break", "Death01", "Push_Loop", "Roll"]
KEYS = ["px", "py", "pz", "pp", "pyw", "pr", "cp", "cy", "cr", "hp", "hy", "hr", "h0x", "h0y", "h0z", "h1x", "h1y", "h1z", "f0x", "f0y", "f0z", "f1x", "f1y", "f1z", "t0", "t1"]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FPS
for f in argv: bpy.ops.import_scene.gltf(filepath=f)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
acts = {a.name.split("|")[-1]: a for a in bpy.data.actions}
sc = bpy.context.scene; sc.render.fps = FPS
# Blender Z-atas → sumbu kita (Y-atas, depan +Z); arah hadap dicek dari pose diam
C = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))

def W(name, rest=False):
    pb = arm.pose.bones[name]
    m = arm.matrix_world @ (pb.bone.matrix_local if rest else pb.matrix)
    return m

def pos(m): return F @ (C @ m.translation)
def rot(m): return F @ C @ m.to_3x3().normalized() @ C.inverted() @ F.inverted()

F = Matrix.Identity(3)
# arah hadap saat diam: kaki → ujung jari kaki harus ke +Z
fwd = pos(W("ball_l", True)) - pos(W("foot_l", True))
if fwd.z < 0: F = Matrix.Rotation(math.pi, 3, "Y")
side0 = "l" if pos(W("hand_l", True)).x < 0 else "r"; side1 = "r" if side0 == "l" else "l"
# acuan putaran = frame pertama Idle_Loop (berdiri santai), supaya "lurus" di sana = 0 di pose kita
def setA(a):
    arm.animation_data_create(); arm.animation_data.action = a
    if hasattr(arm.animation_data, "action_slot") and a.slots: arm.animation_data.action_slot = a.slots[0]
setA(acts["Idle_Loop"]); sc.frame_set(int(acts["Idle_Loop"].frame_range[0])); bpy.context.view_layer.update()
R0 = {n: rot(W(n)) for n in ["pelvis", "spine_03", "Head"]}
leg = (pos(W("thigh_l", True)) - pos(W("foot_l", True))).length; armL = (pos(W("upperarm_l", True)) - pos(W("hand_l", True))).length
sL, sA = (D["th"] + D["sn"]) / leg, (D["ua"] + D["fa"]) / armL
hip0 = (pos(W("thigh_l", True)) + pos(W("thigh_r", True))) / 2
ank0 = {s: pos(W("foot_" + s, True)).y for s in "lr"}
toe0 = {s: (pos(W("ball_" + s, True)) - pos(W("foot_" + s, True))) for s in "lr"}
pitch = lambda v: math.atan2(-v.y, math.hypot(v.x, v.z))
def eul(R):  # three.js Euler "YXZ" = Blender "ZXY"
    e = R.to_euler("ZXY"); return e.x, e.y, e.z

out = {}
for name in WANT:
    a = acts.get(name)
    if not a: print("tidak ada:", name); continue
    setA(a)
    f0, f1 = a.frame_range; n = int(round(f1 - f0)) + 1
    rows = []
    for i in range(n):
        sc.frame_set(int(f0) + i); bpy.context.view_layer.update()
        hip = (pos(W("thigh_l")) + pos(W("thigh_r"))) / 2
        px, py, pz = (hip.x - hip0.x) * sL, (hip.y - hip0.y) * sL, (hip.z - hip0.z) * sL
        Rp = rot(W("pelvis")) @ R0["pelvis"].inverted(); Rc = rot(W("spine_03")) @ R0["spine_03"].inverted(); Rh = rot(W("Head")) @ R0["Head"].inverted()
        pp, pyw, pr = eul(Rp); ex, ey, ez = eul(Rc); cp, cy, cr = ex - pp, ey - pyw, ez - pr; hx_, hy_, hz_ = eul(Rh)
        hp, hy, hr = hx_ - 0.55 * ex, hy_, hz_ - 0.5 * ez
        H = Vector((px, D["hip"] + py, pz)); waist = H + Rp @ Vector((0, 0.3, 0)); sho = waist + Rc @ Vector((0, D["torso"] - 0.3, 0))
        row = dict(px=px, py=py, pz=pz, pp=pp, pyw=pyw, pr=pr, cp=cp, cy=cy, cr=cr, hp=hp, hy=hy, hr=hr)
        for k, s in ((0, side0), (1, side1)):
            S = sho + Rc @ Vector(((-1 if k == 0 else 1) * D["sx"], 0, 0))
            A = S + (pos(W("hand_" + s)) - pos(W("upperarm_" + s))) * sA
            row["h%dx" % k], row["h%dy" % k], row["h%dz" % k] = A.x, A.y, A.z
            HL = H + Rp @ Vector(((-1 if k == 0 else 1) * D["hx"], 0, 0))
            Fp = HL + (pos(W("foot_" + s)) - pos(W("thigh_" + s))) * sL
            row["f%dx" % k], row["f%dz" % k] = Fp.x, Fp.z
            row["f%dy" % k] = max(0.0, (pos(W("foot_" + s)).y - ank0[s]) * sL)
            row["t%d" % k] = pitch(pos(W("ball_" + s)) - pos(W("foot_" + s))) - pitch(toe0[s])
        # cerminkan: kuda-kuda Quaternius kebalikan kita (jab kita pakai tangan 0 & kaki depan 0)
        m = {k: row[k] for k in KEYS}
        for a, b in (("h0", "h1"), ("f0", "f1"), ("t0", "t1")):
            for ax in (("x", "y", "z") if a[0] != "t" else ("",)):
                m[a + ax], m[b + ax] = row[b + ax], row[a + ax]
        for k in ("px", "h0x", "h1x", "f0x", "f1x", "pyw", "pr", "cy", "cr", "hy", "hr"): m[k] = -m[k]
        rows.append([round(m[k], 3) for k in KEYS])
    out[name] = {"n": n, "d": [v for r in rows for v in r]}
    print(name, n, "frame")

js = "/* Dibuat otomatis oleh tools/anim.py dari Quaternius Universal Animation Library 1 & 2 (CC0, quaternius.com). */\n"
js += "window.KA_ANIM=" + json.dumps({"fps": FPS, "keys": KEYS, "clips": out}, separators=(",", ":")) + ";\n"
open(OUT, "w").write(js)
print("tulis", OUT, len(js) // 1024, "KB")
