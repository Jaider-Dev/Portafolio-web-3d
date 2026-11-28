import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { uvDeHorneado } from '../isla/terreno.js'

// Solo en desarrollo (HT-13): exporta lo necesario para hornear la luz de la isla en Blender
// (blender/hornear_isla.py) y lo guarda en blender/horneado/escena.glb.
//   · "receptor": la superficie de la isla, con las UV de horneado (proyección en planta, uvDeHorneado)
//   · "oclusores": todo lo que proyecta sombra (castShadow), ya en coordenadas del mundo y unido en una
//     sola malla: árboles (instancias), tienda, puente, rocas, menhires, mojones, la colina…
// Se toma de la escena que se está viendo: las posiciones son exactamente las de la isla, sin copiar la
// lógica de colocación a Python. Hay que ejecutarlo en calidad BAJA: así solo se hornean los árboles que
// están en todas las calidades (en baja se quita la mitad, y su sombra horneada quedaba en el suelo vacío).

const soloPosicion = (geometria, matriz) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', geometria.attributes.position.clone())
  if (geometria.index) g.setIndex(geometria.index.clone())
  g.applyMatrix4(matriz)
  return g.index ? g.toNonIndexed() : g
}

export async function exportarHorneado(escena) {
  escena.updateMatrixWorld(true)
  const receptor = escena.getObjectByName('isla-superficie')
  if (!receptor) throw new Error('No encuentro la superficie de la isla')

  const piezas = []
  const instancia = new THREE.Matrix4()
  const mundo = new THREE.Matrix4()
  escena.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || !o.visible || o === receptor) return
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, instancia)
        piezas.push(soloPosicion(o.geometry, mundo.multiplyMatrices(o.matrixWorld, instancia)))
      }
    } else {
      piezas.push(soloPosicion(o.geometry, o.matrixWorld))
    }
  })
  const oclusores = new THREE.Mesh(mergeGeometries(piezas), new THREE.MeshStandardMaterial())
  oclusores.name = 'oclusores'

  // Superficie: posición, normal y las UV de horneado en el primer canal (en three son uv1; aquí basta una)
  const superficie = soloPosicion(receptor.geometry, receptor.matrixWorld)
  const pos = superficie.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) uv.set(uvDeHorneado(pos.getX(i), pos.getZ(i)), i * 2)
  superficie.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  superficie.computeVertexNormals()
  const malla = new THREE.Mesh(superficie, new THREE.MeshStandardMaterial())
  malla.name = 'receptor'

  const salida = new THREE.Scene()
  salida.add(malla, oclusores)
  const glb = await new GLTFExporter().parseAsync(salida, { binary: true })
  const respuesta = await fetch('/__horneado', { method: 'POST', body: glb })
  return { guardado: await respuesta.text(), piezas: piezas.length, triangulosOclusores: oclusores.geometry.attributes.position.count / 3, triangulosReceptor: pos.count / 3 }
}

