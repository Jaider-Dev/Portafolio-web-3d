# Acciones caminar, correr, saltar, sentarse, levantar_farol y mirar para el candidato 3 (15-dic-2026, HU-31).
# Uso: blender --background blender/personaje-3-rig.blend --python blender/animaciones_candidato3.py
# El candidato 3 solo traía "reposo": copiar las acciones del candidato 1 no sirve porque su
# esqueleto artesanal (riggear_candidato3.py) tiene otra orientación de huesos y la pose T.
# Aquí se sintetizan rotando en el espacio del esqueleto (eje X = avance, Y = lateral), con la
# misma conversión a ejes locales que usa riggear para bajar los brazos. Deja vistas en
# docs/personaje-anim/, guarda personaje-3-rig.blend y reexporta public/models/personaje-3.glb.
import math
import os

import bpy
from mathutils import Matrix, Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA_BLEND = os.path.join(RAIZ, 'blender', 'personaje-3-rig.blend')
SALIDA_GLB = os.path.join(RAIZ, 'public', 'models', 'personaje-3.glb')
VISTAS = os.path.join(RAIZ, 'docs', 'personaje-anim')
os.makedirs(VISTAS, exist_ok=True)

esqueleto = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
esqueleto.animation_data_create()
pb = esqueleto.pose.bones
bpy.context.scene.render.fps = 30

# Al reejecutar el script no se duplican las acciones sintetizadas (la de reposo se conserva)
for accion in list(bpy.data.actions):
    if accion.name.split('.')[0] in ('caminar', 'correr', 'saltar', 'sentarse', 'levantar_farol', 'mirar'):
        bpy.data.actions.remove(accion)


def eje_local(hueso, eje_mundo):
    return (hueso.bone.matrix_local.to_3x3().inverted() @ Vector(eje_mundo)).normalized()


def rotar(nombre, grados_x=0.0, grados_y=0.0):
    """Rotación del hueso descompuesta en el eje de avance (X) y el lateral (Y) del esqueleto"""
    hueso = pb[nombre]
    hueso.rotation_mode = 'QUATERNION'
    matriz = Matrix.Identity(3)
    if grados_y:
        matriz = Matrix.Rotation(math.radians(grados_y), 3, eje_local(hueso, (0, 1, 0))) @ matriz
    if grados_x:
        matriz = Matrix.Rotation(math.radians(grados_x), 3, eje_local(hueso, (1, 0, 0))) @ matriz
    hueso.rotation_quaternion = matriz.to_quaternion()


def clave(fotograma):
    for hueso in pb:
        if hueso.rotation_mode == 'QUATERNION':
            hueso.keyframe_insert('rotation_quaternion', frame=fotograma)
    pb['Hips'].keyframe_insert('location', frame=fotograma)


def accion_ciclo(nombre, fotogramas, amplitud_pierna, amplitud_rodilla, amplitud_brazo, inclinacion, bamboleo):
    """Un ciclo de marcha/carrera: piernas y brazos se cruzan, las rodillas se doblan al avanzar"""
    accion = bpy.data.actions.new(nombre)
    esqueleto.animation_data.action = accion
    for f in range(fotogramas + 1):
        fase = 2 * math.pi * f / fotogramas
        s = math.sin(fase)
        rotar('LeftUpLeg', grados_x=s * amplitud_pierna)
        rotar('RightUpLeg', grados_x=-s * amplitud_pierna)
        rotar('LeftLeg', grados_x=-max(0.0, math.sin(fase + 0.7)) * amplitud_rodilla)
        rotar('RightLeg', grados_x=-max(0.0, math.sin(fase + math.pi + 0.7)) * amplitud_rodilla)
        rotar('LeftFoot', grados_x=-s * amplitud_pierna * 0.4)
        rotar('RightFoot', grados_x=s * amplitud_pierna * 0.4)
        # Brazos: bajados desde la T (como en reposo) y balanceo contrario a la pierna del mismo lado
        rotar('LeftArm', grados_x=-s * amplitud_brazo, grados_y=68)
        rotar('RightArm', grados_x=s * amplitud_brazo, grados_y=-68)
        rotar('LeftForeArm', grados_x=-12 - abs(s) * 8)
        rotar('RightForeArm', grados_x=-12 - abs(s) * 8)
        rotar('Spine2', grados_x=inclinacion + math.sin(2 * fase) * 2)
        rotar('Head', grados_x=-inclinacion * 0.6)
        pb['Hips'].location = (0, 0, bamboleo * math.sin(2 * fase))
        clave(f)
    return accion


accion_ciclo('caminar', 32, 26, 32, 18, 2, 0.02)
accion_ciclo('correr', 20, 44, 55, 38, 9, 0.045)

# Salto: agacharse, despegue con una pierna adelantada y brazos abiertos, aterrizar agachado
accion = bpy.data.actions.new('saltar')
esqueleto.animation_data.action = accion


def pose_salto(fotograma, cadera_z, pierna_delante, rodilla, brazo_x, brazo_y):
    rotar('Hips', grados_x=6)
    pb['Hips'].location = (0, 0, cadera_z)
    rotar('LeftUpLeg', grados_x=pierna_delante)
    rotar('RightUpLeg', grados_x=-pierna_delante * 0.8)
    rotar('LeftLeg', grados_x=-rodilla)
    rotar('RightLeg', grados_x=-rodilla * 0.6)
    rotar('LeftFoot', grados_x=10)
    rotar('RightFoot', grados_x=16)
    rotar('LeftArm', grados_x=brazo_x, grados_y=brazo_y)
    rotar('RightArm', grados_x=brazo_x, grados_y=-brazo_y)
    rotar('LeftForeArm', grados_x=-18)
    rotar('RightForeArm', grados_x=-18)
    rotar('Spine2', grados_x=8)
    clave(fotograma)


pose_salto(1, -0.1, 12, 38, 18, 55)
pose_salto(7, 0.16, 34, 22, -38, 78)
pose_salto(13, 0.1, 26, 30, -20, 70)
pose_salto(19, -0.08, 14, 36, 14, 58)

# --- Gestos con significado (HU-31, 15-dic): sentarse junto al fuego, farol en la cueva, mirar el horizonte ---
def pose_base(rotaciones, cadera_z=0.0):
    for nombre, (gx, gy) in rotaciones.items():
        rotar(nombre, grados_x=gx, grados_y=gy)
    pb['Hips'].location = (0, 0, cadera_z)


# Sentarse (en bucle): muslos adelantados y rodillas dobladas, como en un tronco bajo; respiración suave
accion = bpy.data.actions.new('sentarse')
esqueleto.animation_data.action = accion
for f, respiro in ((0, 0), (15, 1), (30, 0)):
    pose_base({
        'LeftUpLeg': (78, 0), 'RightUpLeg': (78, 0),
        'LeftLeg': (-82, 0), 'RightLeg': (-82, 0),
        'LeftFoot': (-6, 0), 'RightFoot': (-6, 0),
        'LeftArm': (6, 68), 'RightArm': (6, -68),
        'LeftForeArm': (-14, 0), 'RightForeArm': (-14, 0),
        'Spine2': (5 + respiro * 1.5, 0), 'Head': (-3 - respiro, 0),
    }, cadera_z=-0.3)
    clave(f)

# Levantar el farol (una vez, al cruzar la cortina de agua): el brazo derecho sube con el farol
accion = bpy.data.actions.new('levantar_farol')
esqueleto.animation_data.action = accion
for f, (gx, gy, antebrazo) in ((1, (0, -68, -12)), (8, (32, 18, -38)), (20, (36, 24, -34))):
    pose_base({
        'LeftUpLeg': (0, 0), 'RightUpLeg': (0, 0), 'LeftLeg': (0, 0), 'RightLeg': (0, 0),
        'LeftArm': (0, 68), 'LeftForeArm': (-12, 0),
        'RightArm': (gx, gy), 'RightForeArm': (antebrazo, 0),
        'Spine2': (-3, 0), 'Head': (-8, 0),
    })
    clave(f)

# Mirar el horizonte en la cima (en bucle): mano en la frente y la mirada alta, con un leve barrido
accion = bpy.data.actions.new('mirar')
esqueleto.animation_data.action = accion
for f, barrido in ((0, 0), (20, 6), (40, 0)):
    pose_base({
        'LeftUpLeg': (0, 0), 'RightUpLeg': (0, 0), 'LeftLeg': (0, 0), 'RightLeg': (0, 0),
        'LeftArm': (0, 68), 'LeftForeArm': (-12, 0),
        'RightArm': (28, 52), 'RightForeArm': (-68, 0),
        'Spine2': (-4, 0), 'Head': (-12, barrido),
    })
    clave(f)

# Vistas de comprobación
esc = bpy.context.scene
esc.render.engine = 'BLENDER_WORKBENCH'
esc.display.shading.light = 'STUDIO'
esc.display.shading.color_type = 'TEXTURE'
esc.render.resolution_x, esc.render.resolution_y = 500, 600
esc.render.image_settings.file_format = 'PNG'
for nombre_accion, fotograma in (('caminar', 8), ('correr', 5), ('saltar', 7), ('sentarse', 8), ('levantar_farol', 12), ('mirar', 14)):
    esqueleto.animation_data.action = bpy.data.actions[nombre_accion]
    esc.frame_set(fotograma)
    for vista, direccion in (('frente', Vector((0, -1, 0))), ('perfil', Vector((1, 0, 0)))):
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        esc.collection.objects.link(cam)
        esc.camera = cam
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = 1.9
        centro = Vector((0, 0, 0.75))
        cam.location = centro + direccion.normalized() * 6
        cam.rotation_euler = (centro - cam.location).to_track_quat('-Z', 'Y').to_euler()
        esc.render.filepath = os.path.join(VISTAS, f'sint-{nombre_accion}-{vista}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)

esqueleto.animation_data.action = bpy.data.actions['reposo']
esc.frame_start, esc.frame_end = 0, 90
bpy.ops.wm.save_as_mainfile(filepath=SALIDA_BLEND)
for o in bpy.context.view_layer.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=SALIDA_GLB, export_format='GLB', export_yup=True, export_image_format='WEBP',
                          export_image_quality=85, export_animations=True, export_animation_mode='ACTIONS',
                          export_skins=True, export_morph=False, export_def_bones=True)
print('Exportado:', SALIDA_GLB, round(os.path.getsize(SALIDA_GLB) / 1024, 1), 'KB')
print('Acciones:', [(a.name, int(a.frame_range[0]), int(a.frame_range[1])) for a in bpy.data.actions])
