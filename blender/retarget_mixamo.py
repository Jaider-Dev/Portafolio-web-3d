# Retarget de las animaciones de Mixamo al esqueleto del candidato 3 (15-dic-2026, HU-31).
# Uso: blender --background blender/personaje-3-rig.blend --python blender/retarget_mixamo.py
# Los FBX de Mixamo (descargados sin personaje) traen el esqueleto estándar "mixamorig:*" con
# otra escala y orientación de objeto, así que copiar las acciones tal cual no sirve (igual que
# pasar las del candidato 1). Aquí cada hueso del candidato 3 copia la ROTACIÓN MUNDIAL del hueso
# Mixamo homónimo (constraints Copy Rotation en espacio mundo) y el resultado se hornea a
# keyframes locales (sin quedarse la cadera: solo se conserva su altura, escalada; el avance lo
# pone el controlador del juego). Deja vistas en docs/personaje-anim/, guarda el .blend con las
# acciones nuevas y reexporta public/models/personaje-3.glb.
import math
import os

import bpy
from mathutils import Matrix, Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = os.path.join(RAIZ, 'blender', 'fuente')
SALIDA_BLEND = os.path.join(RAIZ, 'blender', 'personaje-3-rig.blend')
SALIDA_GLB = os.path.join(RAIZ, 'public', 'models', 'personaje-3.glb')
VISTAS = os.path.join(RAIZ, 'docs', 'personaje-anim')
os.makedirs(VISTAS, exist_ok=True)

# Los FBX viven en blender/fuente/ (gitignored, como el resto de originales descargados).
# FBX de Mixamo -> acción del juego (con rango opcional). "Walking Left Turn" no se usa: es un giro.
# caminar: Start Walking arranca desde quieto; se recorta un ciclo completo medido por la altura
# de los pies (picos del pie izquierdo en 45 y 86), para que el bucle del juego no salte
CLIPS = [
    ('Idle.fbx', 'reposo', None),
    ('Walking.fbx', 'caminar', None),
    ('Drunk Walking Turn.fbx', 'borracho', None),
    ('Treadmill Running.fbx', 'correr', None),
    ('Jumping.fbx', 'saltar', None),
    ('Sitting Idle.fbx', 'sentarse', None),
    ('Pointing.fbx', 'levantar_farol', None),
    ('Looking Around.fbx', 'mirar', None),
    # Lifting dura 7 s (recoge y mantiene la carga en alto): se queda el agacharse y agarrar (21-85)
    ('Lifting.fbx', 'agarrar', (21, 85)),
]

esqueleto = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
pb = esqueleto.pose.bones
esc = bpy.context.scene
esc.render.fps = 30
ALTURA_DESTINO = 1.5

for hueso in pb:
    hueso.rotation_mode = 'QUATERNION'

# Fuera las acciones anteriores de estos clips y las de Mixamo que quedaran huerfanas
for accion in list(bpy.data.actions):
    if accion.name.split('.')[0] in {destino for _, destino, _ in CLIPS} or accion.name.startswith('Armature|mixamo.com'):
        bpy.data.actions.remove(accion)


def altura_rest(objeto_armadura):
    # En los datos del armature de Mixamo la altura corre por el eje Y (FBX con Y arriba):
    # la cabeza llega a ~150 (centimetros) en Y, no en Z
    return max(bone.head_local.y for bone in objeto_armadura.data.bones) * abs(objeto_armadura.scale.y)


def hornear(nombre_fbx, nombre_accion, rango=None):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(FUENTE, nombre_fbx))
    nuevos = [o for o in bpy.data.objects if o not in antes]
    fuente = next(o for o in nuevos if o.type == 'ARMATURE')
    accion_fuente = fuente.animation_data.action
    f0, f1 = rango if rango else (int(accion_fuente.frame_range[0]), int(accion_fuente.frame_range[1]))
    paso = 3 if f1 - f0 > 300 else 2 if f1 - f0 > 150 else 1
    # La altura de la cadera se toma de la FUENTE (en metros de mundo, con su escala 0.01):
    # las constraints solo copian rotaciones, asi que sin esto sentarse quedaba a altura de pie
    # (en el aire). Se reescala por la razon de estaturas fuente->destino
    escala_altura = ALTURA_DESTINO / max(altura_rest(fuente), 0.001)
    cadera_rest_z = (fuente.matrix_world @ fuente.data.bones['mixamorig:Hips'].matrix_local).translation.z

    # Constraints: cada hueso copia la rotación mundial de su homónimo de Mixamo
    con_restriccion = []
    for hueso in pb:
        homonimo = f'mixamorig:{hueso.name}'
        if homonimo not in fuente.data.bones:
            continue
        con = hueso.constraints.new(type='COPY_ROTATION')
        con.target = fuente
        con.subtarget = homonimo
        con.mix_mode = 'REPLACE'
        con.owner_space = 'WORLD'
        con.target_space = 'WORLD'
        con.use_x = con.use_y = con.use_z = True
        con.influence = 1.0
        con_restriccion.append(hueso.name)

    accion = bpy.data.actions.new(nombre_accion)
    accion.use_fake_user = True  # sin esto, las acciones no asignadas no se guardan en el .blend
    esqueleto.animation_data_create()
    esqueleto.animation_data.action = accion
    for f in range(f0, f1 + 1, paso):
        esc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        evaluado = esqueleto.evaluated_get(dg)
        evaluado_fuente = fuente.evaluated_get(dg)
        for nombre in con_restriccion:
            hueso_pose = pb[nombre]
            mundo = evaluado.pose.bones[nombre].matrix
            padre = hueso_pose.parent
            mundo_padre = evaluado.pose.bones[padre.name].matrix if padre else Matrix.Identity(4)
            # matrix_basis = rest_local^-1 · (pose_padre^-1 · pose), con rest_local = reposo en el padre
            # (verificado contra la pose evaluada: error 0 en todos los huesos)
            rest = hueso_pose.bone.matrix_local
            rest_local = (padre.bone.matrix_local.inverted() @ rest) if padre else rest
            base = rest_local.inverted() @ (mundo_padre.inverted() @ mundo)
            desplazamiento, giro, _ = base.decompose()
            hueso_pose.rotation_quaternion = giro
            hueso_pose.keyframe_insert('rotation_quaternion', frame=f)
            if padre is None:  # la raiz: su altura sobre el reposo segun la FUENTE (sentarse baja 0,65 m)
                z_fuente = (evaluado_fuente.matrix_world @ evaluado_fuente.pose.bones['mixamorig:Hips'].head).z
                vertical = Vector((0, 0, (z_fuente - cadera_rest_z) * escala_altura))
                hueso_pose.location = rest_local.to_3x3().inverted() @ vertical
                hueso_pose.keyframe_insert('location', frame=f)
    print(f'Horneado {nombre_accion} desde {nombre_fbx}: {f0}-{f1} paso {paso}')

    for nombre in con_restriccion:
        while pb[nombre].constraints:
            pb[nombre].constraints.remove(pb[nombre].constraints[0])
    accion_fuente.use_fake_user = False
    for o in nuevos:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.actions.remove(accion_fuente)  # la de Mixamo no debe quedar en el blend (exporta todo)
    return accion


for nombre_fbx, nombre_accion, rango in CLIPS:
    hornear(nombre_fbx, nombre_accion, rango)

# Vistas de comprobación (perfil y frente a mitad de cada clip)
esc.render.engine = 'BLENDER_WORKBENCH'
esc.display.shading.light = 'STUDIO'
esc.display.shading.color_type = 'TEXTURE'
esc.render.resolution_x, esc.render.resolution_y = 500, 600
esc.render.image_settings.file_format = 'PNG'
for _, nombre_accion, _ in CLIPS:
    accion = bpy.data.actions[nombre_accion]
    esqueleto.animation_data.action = accion
    esc.frame_set(int((accion.frame_range[0] + accion.frame_range[1]) / 2))
    for vista, direccion in (('perfil', Vector((1, 0, 0))), ('frente', Vector((0, -1, 0)))):
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        esc.collection.objects.link(cam)
        esc.camera = cam
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = 1.9
        centro = Vector((0, 0, 0.75))
        cam.location = centro + direccion.normalized() * 6
        cam.rotation_euler = (centro - cam.location).to_track_quat('-Z', 'Y').to_euler()
        esc.render.filepath = os.path.join(VISTAS, f'mix-{nombre_accion}-{vista}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)

esqueleto.animation_data.action = bpy.data.actions['reposo']
bpy.ops.wm.save_as_mainfile(filepath=SALIDA_BLEND)
for o in bpy.context.view_layer.objects:
    o.select_set(True)
kwargs = dict(filepath=SALIDA_GLB, export_format='GLB', export_yup=True, export_image_format='WEBP',
              export_image_quality=85, export_animations=True, export_animation_mode='ACTIONS',
              export_skins=True, export_morph=False, export_def_bones=True)
propiedades = bpy.ops.export_scene.gltf.get_rna_type().properties
for clave in ('export_frame_step', 'export_anim_step_rate', 'export_frame_rate'):
    if clave in propiedades:
        kwargs[clave] = 2 if clave != 'export_frame_rate' else 30
        print('Parámetro de paso usado:', clave)
bpy.ops.export_scene.gltf(**kwargs)
print('Exportado:', SALIDA_GLB, round(os.path.getsize(SALIDA_GLB) / 1024, 1), 'KB')
print('Acciones:', [(a.name, int(a.frame_range[0]), int(a.frame_range[1])) for a in bpy.data.actions])
