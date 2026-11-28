"""Horneado de la luz estática de la isla (HT-13, clase del 17-nov: UV, topología y baking).

Entrada: blender/horneado/escena.glb, exportada desde la isla en desarrollo con
`window.__exportarHorneado()` (src/scene/dev/exportarHorneado.js). Trae dos mallas:
  · receptor: la superficie de la isla, con UV de proyección en planta (un solo trozo, sin costuras)
  · oclusores: todo lo que proyecta sombra en la isla (árboles, tienda, puente, rocas…), ya colocado

Salida: public/textures/isla-horneado.webp, una sola textura con tres datos en sus canales:
  · R: oclusión ambiental (AO): rincones, pies de los árboles, bajo la tienda y el puente
  · G: sombra del sol de la mañana (1 = al sol, 0 = a la sombra)
  · B: sombra de la luna de la noche
La isla usa R como aoMap siempre, y G o B (según la hora) como sombra en calidad baja, donde no hay
sombra dinámica (src/scene/isla/Isla.jsx).

Uso (unos minutos en CPU):
  blender -b -P blender/hornear_isla.py -- [resolucion] [muestras]
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTRADA = os.path.join(RAIZ, "blender", "horneado", "escena.glb")
SALIDA = os.path.join(RAIZ, "public", "textures", "isla-horneado.webp")
DATOS = os.path.join(RAIZ, "blender", "horneado")

argumentos = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
RESOLUCION = int(argumentos[0]) if len(argumentos) > 0 else 2048
MUESTRAS = int(argumentos[1]) if len(argumentos) > 1 else 64

# Luces de src/scene/paleta.js (posición en three, apuntando al origen). Ángulo del disco: sombras
# algo blandas, como las del PCF de la escena
SOL = {"posicion": (-45, 30, 30), "angulo": 2.5}
LUNA = {"posicion": (35, 45, -25), "angulo": 4.0}
DISTANCIA_AO = 3.0  # metros: hasta dónde oscurece un objeto cercano


def tres_a_blender(x, y, z):
    """three (+Y arriba) → Blender (+Z arriba), igual que el importador de glTF."""
    return Vector((x, -z, y))


def preparar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ENTRADA)
    escena = bpy.context.scene
    escena.render.engine = "CYCLES"
    escena.cycles.device = "CPU"
    escena.cycles.samples = MUESTRAS
    escena.render.bake.margin = 16
    escena.render.bake.use_clear = True
    if escena.world is None:
        escena.world = bpy.data.worlds.new("mundo")
    escena.world.light_settings.distance = DISTANCIA_AO
    # Sin transformación de vista al guardar: los valores horneados se escriben tal cual (datos, no color)
    escena.view_settings.view_transform = "Raw"
    escena.view_settings.look = "None"
    return escena


def imagen(nombre):
    img = bpy.data.images.new(nombre, RESOLUCION, RESOLUCION, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    return img


def material_de_horneado(receptor, img):
    """El horneado escribe en el nodo de imagen activo del material del receptor."""
    material = bpy.data.materials.new("horneado")
    material.use_nodes = True
    nodo = material.node_tree.nodes.new("ShaderNodeTexImage")
    nodo.image = img
    material.node_tree.nodes.active = nodo
    receptor.data.materials.clear()
    receptor.data.materials.append(material)


def hornear(receptor, tipo, img):
    material_de_horneado(receptor, img)
    bpy.ops.object.select_all(action="DESELECT")
    receptor.select_set(True)
    bpy.context.view_layer.objects.active = receptor
    inicio = time.time()
    bpy.ops.object.bake(type=tipo)
    print(f"  {tipo}: {time.time() - inicio:.0f} s")
    return np.array(img.pixels[:], dtype=np.float32).reshape(RESOLUCION, RESOLUCION, 4)[:, :, 0]


def luz(datos):
    sol = bpy.data.lights.new("luz", "SUN")
    sol.angle = math.radians(datos["angulo"])
    sol.energy = 3
    objeto = bpy.data.objects.new("luz", sol)
    bpy.context.scene.collection.objects.link(objeto)
    direccion = -tres_a_blender(*datos["posicion"]).normalized()  # del sol hacia el origen
    objeto.rotation_euler = direccion.to_track_quat("-Z", "Y").to_euler()
    return objeto


def suavizar(canal):
    """Filtro de caja 3 × 3: quita el grano de las pocas muestras sin perder las formas de las sombras."""
    relleno = np.pad(canal, 1, mode="edge")
    return sum(relleno[1 + dy:1 + dy + canal.shape[0], 1 + dx:1 + dx + canal.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9


def main():
    escena = preparar_escena()
    receptor = bpy.data.objects["receptor"]
    print(f"Horneando {RESOLUCION} px con {MUESTRAS} muestras")

    ao = hornear(receptor, "AO", imagen("ao"))

    sol = luz(SOL)
    sombra_sol = hornear(receptor, "SHADOW", imagen("sol"))
    bpy.data.objects.remove(sol)

    luna = luz(LUNA)
    sombra_luna = hornear(receptor, "SHADOW", imagen("luna"))
    bpy.data.objects.remove(luna)

    canales = [suavizar(c) for c in (ao, sombra_sol, sombra_luna)]
    final = bpy.data.images.new("isla-horneado", RESOLUCION, RESOLUCION, alpha=False)
    final.colorspace_settings.name = "Non-Color"
    rgba = np.ones((RESOLUCION, RESOLUCION, 4), dtype=np.float32)
    for i, canal in enumerate(canales):
        rgba[:, :, i] = np.clip(canal, 0, 1)
    final.pixels[:] = rgba.ravel()

    escena.render.image_settings.file_format = "WEBP"
    escena.render.image_settings.quality = 88
    escena.render.image_settings.color_mode = "RGB"
    final.save_render(SALIDA, scene=escena)
    # Copias por canal para revisar el resultado y para la documentación
    for nombre, canal in zip(("ao", "sol", "luna"), canales):
        revision = bpy.data.images.new(f"revision-{nombre}", RESOLUCION, RESOLUCION, alpha=False)
        gris = np.ones((RESOLUCION, RESOLUCION, 4), dtype=np.float32)
        gris[:, :, 0] = gris[:, :, 1] = gris[:, :, 2] = np.clip(canal, 0, 1)
        revision.pixels[:] = gris.ravel()
        escena.render.image_settings.file_format = "PNG"
        escena.render.image_settings.color_mode = "BW"
        revision.save_render(os.path.join(DATOS, f"{nombre}.png"), scene=escena)
    print(f"Guardado {SALIDA} ({os.path.getsize(SALIDA) / 1024:.0f} KB)")


main()
