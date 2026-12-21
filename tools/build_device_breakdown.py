"""
build_device_breakdown.py: membangun GLB modul tracker untuk tampilan terurai interaktif di web
(assets/device/tracker-module.glb), sama dengan adegan "Perangkat" di video produk
(Project Mersif/Naramotion/scripts/video/shot_perangkat.py).

Casing memakai STL asli tim dari ../3D-Naramotion (milimeter). Papan ESP, baterai, dan papan IMU tidak ada
di folder 3D, jadi dibuat sederhana dengan label umum. Mesh berat didesimasi supaya GLB ringan.
Setiap bagian menjadi satu node bernama (lid, diffuser, led, mcu, imu, battery, casing, clamp, screws,
wrist, cable); jarak urai diatur di js/device-breakdown.mjs.

Jalankan:
  "$HOME/Program Files/blender-5.2.2-linux-x64/blender" -b --python tools/build_device_breakdown.py -- \
     --desain "$HOME/project/Project Mersif/3D-Naramotion" --out assets/device/tracker-module.glb
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--desain", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--tris", type=int, default=3000, help="target segitiga per STL berat")
args = ap.parse_args(argv)
D = os.path.abspath(args.desain)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def mat(name, color, rough=0.45, metal=0.0, emit=None, emit_k=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_k
    return m


M_PLA = mat("pla_black", (0.018, 0.018, 0.02), rough=0.42)
M_ACRYLIC = mat("acrylic_led", (1.0, 0.75, 0.4), rough=0.1, emit=(1.0, 0.5, 0.12), emit_k=1.2, alpha=0.55)
M_LED = mat("led_gold", (1.0, 0.6, 0.2), emit=(1.0, 0.5, 0.12), emit_k=4)
M_PCB = mat("pcb", (0.02, 0.03, 0.05), rough=0.35)
M_PCB_IMU = mat("pcb_imu", (0.02, 0.08, 0.25), rough=0.35)
M_CHIP = mat("chip", (0.01, 0.01, 0.01), rough=0.3)
M_METAL = mat("metal", (0.8, 0.8, 0.82), rough=0.25, metal=1.0)
M_GOLD = mat("pin_gold", (1.0, 0.7, 0.3), rough=0.25, metal=1.0)
M_BATTERY = mat("battery", (0.55, 0.57, 0.6), rough=0.3, metal=0.7)
M_CABLE = mat("cable", (0.03, 0.03, 0.03), rough=0.5)


def decimate(o):
    n = len(o.data.polygons)
    if n > args.tris:
        mo = o.modifiers.new("dec", "DECIMATE")
        mo.ratio = args.tris / n
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="dec")
    print(f"NM_MESH {o.name}: {n} -> {len(o.data.polygons)}")


def stl(rel, material, name):
    bpy.ops.wm.stl_import(filepath=os.path.join(D, rel))
    o = bpy.context.selected_objects[0]
    o.name = name
    o.data.materials.clear()
    o.data.materials.append(material)
    decimate(o)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    return o


def box(name, size, loc, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mo = o.modifiers.new("bevel", "BEVEL")
        mo.width = bevel
        mo.segments = 2
        bpy.ops.object.modifier_apply(modifier="bevel")
    o.data.materials.append(material)
    return o


def join(name, objs):
    """Gabung beberapa objek jadi satu node; origin di tengah bounding box."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    return o


# ---------------------------------------------------------------- modul lengan (pusat klem di x -23,5, y -6)
CX, CY = -23.5, -6.0
TOP = 24.0
parts = {}
parts["casing"] = join("casing", [stl("Lengan/Casing_Lengan_tinggi_24.stl", M_PLA, "casing")])
parts["clamp"] = join("clamp", [stl("Lengan/Penjepit_Strap_Lengan.stl", M_PLA, "clamp")])
lid = stl("Lengan/Tutup_Casing_Lengan_datar.stl", M_PLA, "lid")
lid.location = (CX, CY, TOP + 2.0)
parts["lid"] = join("lid", [lid])
acr = [box("diffuser", (55, 36, 2), (CX, CY, TOP + 1.0), M_ACRYLIC, bevel=0.3)]
for hx in (-1, 1):
    for hy in (-1, 1):
        acr.append(box("hole", (2.4, 2.4, 2.1), (CX + hx * 24.3, CY + hy * 14.8, TOP + 1.0), M_CHIP, bevel=1.1))
parts["diffuser"] = join("diffuser", acr)

src = stl("Lengan/Baut_M2x10_lengan_cetak_x5.stl", M_METAL, "screws")
bpy.ops.object.select_all(action="DESELECT")
src.select_set(True)
bpy.context.view_layer.objects.active = src
bpy.ops.mesh.separate(type="LOOSE")
bolts = sorted(bpy.context.selected_objects, key=lambda o: sum((o.matrix_world @ Vector(c)).x for c in o.bound_box))
for o in bolts[4:]:
    bpy.data.objects.remove(o)
bolts = bolts[:4]
for o, (sx, sy) in zip(bolts, [(-1, -1), (1, -1), (-1, 1), (1, 1)]):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    o.location = (CX + sx * 22, CY + sy * 12.6, -5.8 + 3.4)
parts["screws"] = join("screws", bolts)

parts["battery"] = join("battery", [box("battery", (40, 28, 7), (CX - 2, CY, 1.8 + 3.5), M_BATTERY, bevel=1.2)])
parts["imu"] = join("imu", [box("imu", (21, 16, 1.6), (CX - 12, CY + 6, 10.0), M_PCB_IMU, bevel=0.2),
                            box("imu_chip", (4, 4, 1), (CX - 12, CY + 6, 11.2), M_CHIP)])
parts["led"] = join("led", [box("led", (48, 10, 1.2), (CX, CY - 10, 21.5), M_LED)])
mcu = [box("mcu", (22.5, 18, 1.6), (CX + 8, CY, 14.5), M_PCB, bevel=0.2),
       box("mcu_chip", (11, 10, 2.2), (CX + 6, CY, 16.4), M_METAL, bevel=0.4),
       box("mcu_usb", (7.5, 9, 3.2), (CX + 17.5, CY, 16.9), M_METAL, bevel=0.6)]
for i in range(8):
    for s in (-1, 1):
        mcu.append(box("pin", (1.2, 1.2, 0.3), (CX - 1 + i * 2.54, CY + s * 7.8, 15.45), M_GOLD))
parts["mcu"] = join("mcu", mcu)

# ---------------------------------------------------------------- modul pergelangan (IMU + LED), di samping
PX = 52.0
wadah = stl("Lengan/Pergelangan_Tangan/Wadah_MPU_v8_klem.stl", M_PLA, "wrist")
wadah.location = (PX, CY, 0)
tutup = stl("Lengan/Pergelangan_Tangan/Tutup_MPU_v8_datar.stl", M_PLA, "wrist_lid")
tutup.location = (PX, CY, 16.8)
parts["wrist"] = join("wrist", [wadah, tutup,
                                box("w_imu", (21, 16, 1.6), (PX - 14, CY + 4, 9), M_PCB_IMU, bevel=0.2),
                                box("w_chip", (4, 4, 1), (PX - 14, CY + 4, 10.2), M_CHIP),
                                box("w_led", (48, 10, 1.2), (PX, CY - 9, 12.4), M_LED),
                                box("w_acr", (59.6, 33.6, 2), (PX, CY, 15.8), M_ACRYLIC, bevel=0.3)])

cd = bpy.data.curves.new("cable", "CURVE")
cd.dimensions = "3D"
sp = cd.splines.new("BEZIER")
sp.bezier_points.add(1)
for bp_, co, hl, hr in zip(sp.bezier_points, [(PX - 30, CY + 6, 6), (CX + 27.5, CY + 6, 8)],
                           [(PX - 20, CY + 30, 0), (CX + 40, CY + 30, 8)], [(PX - 40, CY + 30, 0), (CX + 15, CY + 30, 8)]):
    bp_.co, bp_.handle_left, bp_.handle_right = co, hl, hr
cd.bevel_depth = 1.1
cd.bevel_resolution = 2
cd.resolution_u = 16
cable = bpy.data.objects.new("cable", cd)
sc.collection.objects.link(cable)
cable.data.materials.append(M_CABLE)
bpy.ops.object.select_all(action="DESELECT")
cable.select_set(True)
bpy.context.view_layer.objects.active = cable
bpy.ops.object.convert(target="MESH")
parts["cable"] = join("cable", [bpy.context.active_object])

# ---------------------------------------------------------------- skala mm -> m, lalu ekspor
for o in parts.values():
    o.location = o.location * 0.001
    o.scale = (0.001,) * 3
bpy.ops.object.select_all(action="DESELECT")
for o in parts.values():
    o.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.out), export_format="GLB", use_selection=True,
                          export_apply=True, export_yup=True, export_materials="EXPORT")
print("NM_GLB", args.out, os.path.getsize(args.out))
