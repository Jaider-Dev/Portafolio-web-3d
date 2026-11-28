"""Masa rocosa de la isla flotante, modelada en Blender (HU-10; clases de Blender del 3, 10, 17 y 24-nov).

La superficie por la que se camina sigue saliendo del código (src/scene/isla/terreno.js): de ella salen la
altura del suelo del explorador, el cauce y el sendero, y los lugares quedan en las coordenadas de
02 · Mapa sin margen de error. Lo que se modela aquí es lo que da la silueta de la isla flotante (05 §3–5):
la masa de roca que se afina hacia abajo, con acantilados facetados, puntas colgantes, raíces y musgo.

Entrada: blender/horneado/masa.glb (en el repositorio), el cono de 8 anillos que generaba Isla.jsx
hasta el 27-nov (se exportó desde la escena con GLTFExporter).
Su borde superior coincide vértice a vértice con el contorno del terreno y no se mueve: la unión con la
superficie queda cerrada.

Pasos:
  1. Soldar vértices y subdividir (más resolución para el relieve).
  2. Desplazar con ruido 3D hacia fuera y hacia dentro según lo lejos que se esté del borde: estratos
     (escalones horizontales) y bloques facetados. El borde queda fijo.
  3. Reducir (Decimate) a ~14 mil triángulos: las caras grandes e irregulares dan el aspecto low poly.
  4. Puntas de roca colgando de la parte baja y raíces que cuelgan del borde.
  5. Color por vértice con la paleta: roca, musgo cerca del borde (mezcla de hierba y vegetación).
  6. Guardar blender/isla.blend (en quads, como pide el curso) y exportar public/models/isla-masa.glb
     (+Y arriba, 1 u = 1 m, origen en el del mundo, modificadores aplicados).

Uso:  blender -b -P blender/isla_masa.py
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Vector, kdtree, noise

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTRADA = os.path.join(RAIZ, "blender", "horneado", "masa.glb")
SALIDA_GLB = os.path.join(RAIZ, "public", "models", "isla-masa.glb")
SALIDA_BLEND = os.path.join(RAIZ, "blender", "isla.blend")

TRIANGULOS_MASA = 14000
SEMILLA = 7

# Paleta del proyecto (src/scene/paleta.js); los tonos intermedios son mezclas de dos de sus colores
PALETA = {"roca": "#847e6c", "sombra": "#2a2620", "piedra": "#a89f81", "meseta": "#839d30", "vegetacion": "#3f5c2e", "madera": "#926440"}


def lineal(hex_):
    def canal(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return Vector((canal(hex_[1:3]), canal(hex_[3:5]), canal(hex_[5:7])))


def mezcla(a, b, t):
    return lineal(PALETA[a]).lerp(lineal(PALETA[b]), t)


def suave(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def importar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ENTRADA)
    masa = bpy.data.objects["masa"]
    masa.data.materials.clear()
    return masa


def preparar_malla(masa):
    """Suelda los vértices (three exporta cada triángulo con los suyos) y subdivide."""
    bm = bmesh.new()
    bm.from_mesh(masa.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
    # El borde superior: los vértices que tocan el terreno, por encima del primer anillo (z = -6 ± 0,5)
    borde = [v for v in bm.verts if v.co.z > -5.2]
    arbol = kdtree.KDTree(len(borde))
    for i, v in enumerate(borde):
        arbol.insert(Vector((v.co.x, v.co.y, 0)), i)
    arbol.balance()
    alturas_borde = [v.co.z for v in borde]
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(masa.data)
    bm.free()
    return arbol, alturas_borde


def profundidad(co, arbol, alturas_borde):
    """Metros por debajo del borde de la isla en esa dirección (0 en el borde)."""
    _, indice, _ = arbol.find(Vector((co.x, co.y, 0)))
    return alturas_borde[indice] - co.z


def desplazar(masa, arbol, alturas_borde):
    """Relieve: bloques facetados (ruido de Voronoi) y estratos horizontales, más fuerte hacia abajo."""
    malla = masa.data
    centro = Vector((0, 5.5, 0))  # el centro de la isla en Blender (z de three = -5,5 → y = 5,5)
    for v in malla.vertices:
        d = profundidad(v.co, arbol, alturas_borde)
        if d < 0.05:
            continue  # el borde no se mueve: la unión con el terreno queda cerrada
        peso = suave(0.0, 4.0, d)
        p = v.co * 0.18
        bloques = noise.voronoi(p, distance_metric="DISTANCE", exponent=2.5)[0][0]  # distancia al punto más cercano
        rugoso = noise.noise(v.co * 0.6) * 0.35
        estrato = 0.25 * math.sin(v.co.z * 1.9 + noise.noise(v.co * 0.1) * 2)
        empuje = (1.6 - 2.4 * bloques + rugoso + estrato) * peso
        horizontal = Vector((v.co.x - centro.x, v.co.y - centro.y, 0))
        if horizontal.length > 0.01:
            v.co += horizontal.normalized() * empuje
        v.co.z += noise.noise(v.co * 0.25 + Vector((3, 1, 0))) * 0.8 * peso


def reducir(masa):
    bpy.context.view_layer.objects.active = masa
    masa.select_set(True)
    triangulos = sum(len(p.vertices) - 2 for p in masa.data.polygons)
    mod = masa.modifiers.new("reducir", "DECIMATE")
    mod.ratio = min(1.0, TRIANGULOS_MASA / triangulos)
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)


def punta(bm, base, largo, radio, lados, giro):
    """Cono de roca colgando: base en la masa, vértice hacia abajo."""
    anillo = []
    for k in range(lados):
        a = giro + 2 * math.pi * k / lados
        r = radio * (0.8 + 0.4 * ((k * 7919) % 5) / 5)
        anillo.append(bm.verts.new(base + Vector((math.cos(a) * r, math.sin(a) * r, 0.3))))
    medio = [bm.verts.new(base + Vector((math.cos(giro + 2 * math.pi * (k + 0.5) / lados) * radio * 0.5, math.sin(giro + 2 * math.pi * (k + 0.5) / lados) * radio * 0.5, -largo * 0.45))) for k in range(lados)]
    tope = bm.verts.new(base + Vector((radio * 0.2, -radio * 0.1, -largo)))
    for k in range(lados):
        a, b = anillo[k], anillo[(k + 1) % lados]
        m = medio[k]
        bm.faces.new((b, a, m))
        bm.faces.new((m, medio[(k + 1) % lados], b))
        bm.faces.new((m, tope, medio[(k + 1) % lados]))


def anadir_puntas(masa, azar):
    """Puntas colgantes en la parte baja de la masa, sobre su propia superficie."""
    bm = bmesh.new()
    bm.from_mesh(masa.data)
    bm.faces.ensure_lookup_table()
    candidatas = [f for f in bm.faces if f.calc_center_median().z < -10 and f.normal.z < -0.3]
    azar.shuffle(candidatas)
    for f in candidatas[:26]:
        c = f.calc_center_median()
        punta(bm, c, largo=azar.uniform(2.0, 5.5), radio=azar.uniform(0.7, 1.6), lados=5, giro=azar.uniform(0, math.pi))
    bm.to_mesh(masa.data)
    bm.free()


def raiz(bm, inicio, hacia_fuera, largo, azar):
    """Raíz que cuelga del borde: tubo de 5 lados que se afina y se curva hacia fuera y abajo."""
    segmentos = 6
    lados = 5
    anillos = []
    punto = inicio.copy()
    for s in range(segmentos + 1):
        t = s / segmentos
        radio = 0.13 * (1 - t) + 0.02
        anillos.append([bm.verts.new(punto + Vector((math.cos(2 * math.pi * k / lados) * radio, math.sin(2 * math.pi * k / lados) * radio, 0))) for k in range(lados)])
        paso = hacia_fuera * (0.25 * (1 - t)) + Vector((azar.uniform(-0.15, 0.15), azar.uniform(-0.15, 0.15), -1))
        punto = punto + paso.normalized() * (largo / segmentos)
    for a, b in zip(anillos, anillos[1:]):
        for k in range(lados):
            bm.faces.new((a[k], a[(k + 1) % lados], b[(k + 1) % lados], b[k]))


def anadir_raices(masa, arbol, alturas_borde, azar):
    """Raíces colgando del borde de la isla (05 §5): salen justo bajo el borde, por fuera de la roca."""
    malla = masa.data
    bm = bmesh.new()
    bajo_el_borde = [v.co.copy() for v in malla.vertices if 0.4 < profundidad(v.co, arbol, alturas_borde) < 1.6]
    azar.shuffle(bajo_el_borde)
    for co in bajo_el_borde[:36]:
        fuera = Vector((co.x, co.y - 5.5, 0)).normalized()
        raiz(bm, co + fuera * 0.15, fuera, azar.uniform(2.5, 6.5), azar)
    datos = bpy.data.meshes.new("raices")
    bm.to_mesh(datos)
    bm.free()
    objeto = bpy.data.objects.new("raices", datos)
    bpy.context.scene.collection.objects.link(objeto)
    return objeto


def pintar(objeto, color_de):
    """Color por vértice (atributo Color en los puntos). Por esquina cada cara tendría su color, pero el
    glTF tendría que repetir cada vértice en cada cara: pesaba 688 KB en vez de ~300. Las facetas las
    sigue marcando la luz (flatShading en la escena)."""
    malla = objeto.data
    atributo = malla.color_attributes.new("Color", "BYTE_COLOR", "POINT")
    for v in malla.vertices:
        c = color_de(v.co, v.normal)
        atributo.data[v.index].color = (c.x, c.y, c.z, 1)
    malla.color_attributes.active_color = atributo


def main():
    azar = random.Random(SEMILLA)
    masa = importar()
    arbol, alturas_borde = preparar_malla(masa)
    desplazar(masa, arbol, alturas_borde)
    reducir(masa)
    anadir_puntas(masa, azar)
    raices = anadir_raices(masa, arbol, alturas_borde, azar)

    def color_masa(centro, normal):
        d = profundidad(centro, arbol, alturas_borde)
        variacion = noise.noise(centro * 0.3) * 0.5 + 0.5
        # musgo: en la franja alta, más en las caras que miran arriba, a manchas
        musgo = suave(3.5, 0.8, d) * suave(0.35, 0.6, noise.noise(centro * 0.45) * 0.5 + 0.5 + normal.z * 0.3)
        roca = mezcla("roca", "sombra", 0.08 + 0.22 * variacion) if d > 12 else mezcla("roca", "piedra", 0.25 * variacion)
        return roca.lerp(mezcla("vegetacion", "meseta", 0.35 * variacion), musgo)

    pintar(masa, color_masa)
    pintar(raices, lambda centro, normal: mezcla("madera", "sombra", 0.35 + 0.2 * (noise.noise(centro) * 0.5 + 0.5)))

    triangulos = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (masa, raices)}
    print("Triángulos:", triangulos, "total", sum(triangulos.values()))

    bpy.ops.object.select_all(action="DESELECT")
    for o in (masa, raices):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=SALIDA_GLB, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
        export_normals=False, export_texcoords=False, export_materials="NONE", export_vertex_color="ACTIVE",
    )
    # El .blend se guarda en quads (como el resto de modelos del curso); el glTF ya salió en triángulos
    for o in (masa, raices):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=math.radians(30), angle_shape_threshold=math.radians(30))
        bm.to_mesh(o.data)
        bm.free()
    bpy.ops.wm.save_as_mainfile(filepath=SALIDA_BLEND)
    print(f"Guardado {SALIDA_GLB} ({os.path.getsize(SALIDA_GLB) / 1024:.0f} KB) y {SALIDA_BLEND}")


main()
