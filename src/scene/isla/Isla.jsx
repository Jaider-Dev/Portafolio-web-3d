import { useMemo } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { transicionHora } from '../ambiente/transicion'
import { PALETA } from '../paleta'
import { useCalidad } from '../useCalidad'
import { alturaDelTerreno, CONTORNO, distanciaAlSendero, puntoDelContorno, SENDERO_DENSO, uvDeHorneado } from './terreno.js'
import { useMaterialPBR, uvPorCaja } from '../materiales'
import { MATERIAL_VEGETACION } from '../naturaleza/kit.js'

// Luz horneada en Blender (HT-13, blender/hornear_isla.py): R = oclusión ambiental, G = sombra del sol,
// B = sombra de la luna, sobre las UV de horneado (proyección en planta, canal uv1)
const HORNEADO = '/textures/isla-horneado.webp'

const SECTORES = 200
const ANILLOS = 48

const unirCaras = (posiciones, indices) => {
  const indexada = new THREE.BufferGeometry()
  indexada.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3))
  indexada.setIndex(indices)
  const plana = indexada.toNonIndexed() // sin vértices compartidos: facetas de low poly
  plana.computeVertexNormals()
  return plana
}

function crearSuperficie() {
  const posiciones = [0, alturaDelTerreno(0, CONTORNO.centroZ), CONTORNO.centroZ]
  const indices = []
  for (let anillo = 1; anillo <= ANILLOS; anillo++) {
    for (let sector = 0; sector < SECTORES; sector++) {
      const [x, z] = puntoDelContorno((sector / SECTORES) * Math.PI * 2, anillo / ANILLOS)
      posiciones.push(x, alturaDelTerreno(x, z), z)
    }
  }
  const vertice = (anillo, sector) => 1 + (anillo - 1) * SECTORES + (sector % SECTORES)
  for (let sector = 0; sector < SECTORES; sector++) {
    indices.push(0, vertice(1, sector + 1), vertice(1, sector))
    for (let anillo = 1; anillo < ANILLOS; anillo++) {
      const a = vertice(anillo, sector)
      const b = vertice(anillo, sector + 1)
      const c = vertice(anillo + 1, sector)
      const d = vertice(anillo + 1, sector + 1)
      indices.push(a, b, c, b, d, c)
    }
  }
  return pintarPorPendiente(abrirRanuraDeLaCueva(unirCaras(posiciones, indices)))
}

// La entrada de la cueva (02 Z5): el terreno es un mapa de alturas y no admite túneles, y su pared
// detrás de la cascada está hecha de triángulos de hasta 16 m. Se quitan solo las caras de pared
// (casi verticales) en ese tramo; la fachada de roca con la puerta (lugares/Cueva.jsx) tapa la ranura
const RANURA_CUEVA = { x: [1.6, 6.4], z: [-18.7, -17.3] }
function abrirRanuraDeLaCueva(geometria) {
  const pos = geometria.attributes.position
  const nor = geometria.attributes.normal
  const quedan = []
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    const vertical = Math.abs(nor.getY(i)) < 0.75
    const enRanura = x > RANURA_CUEVA.x[0] && x < RANURA_CUEVA.x[1] && z > RANURA_CUEVA.z[0] && z < RANURA_CUEVA.z[1]
    if (!(vertical && enRanura)) for (let v = 0; v < 3; v++) quedan.push(pos.getX(i + v), pos.getY(i + v), pos.getZ(i + v))
  }
  const abierta = new THREE.BufferGeometry()
  abierta.setAttribute('position', new THREE.Float32BufferAttribute(quedan, 3))
  abierta.computeVertexNormals()
  return abierta
}

// Color por cara según su pendiente: las caras empinadas (paredes de la colina, la pared de la cascada)
// son roca y las tendidas, hierba, como en la referencia. Con flatShading cada cara tiene su normal
// y sus tres vértices propios, así que el color también queda facetado
const HIERBA = new THREE.Color(PALETA.meseta)
const ROCA = new THREE.Color(PALETA.roca)
const TIERRA = new THREE.Color(PALETA.sendero)
// Caja del sendero (con margen): fuera de ella no hace falta medir la distancia al camino
const CAJA_SENDERO = SENDERO_DENSO.reduce(([x0, z0, x1, z1], [x, z]) => [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)], [Infinity, Infinity, -Infinity, -Infinity])
function pintarPorPendiente(geometria) {
  const normales = geometria.attributes.normal
  const pos = geometria.attributes.position
  const colores = new Float32Array(normales.count * 3)
  const color = new THREE.Color()
  for (let i = 0; i < normales.count; i += 3) {
    // normal.y = coseno de la inclinación: 1 en llano, 0 en vertical. Roca por debajo de ~57°
    const y = (normales.getY(i) + normales.getY(i + 1) + normales.getY(i + 2)) / 3
    color.lerpColors(ROCA, HIERBA, THREE.MathUtils.smoothstep(y, 0.5, 0.62))
    // Camino de tierra del sendero, pintado en el propio terreno: sigue la ladera sin tablas flotando
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    if (x > CAJA_SENDERO[0] - 2 && x < CAJA_SENDERO[2] + 2 && z > CAJA_SENDERO[1] - 2 && z < CAJA_SENDERO[3] + 2) {
      const camino = THREE.MathUtils.smoothstep(1.2 - distanciaAlSendero(x, z), 0, 0.45)
      color.lerp(TIERRA, camino * 0.9)
    }
    for (let v = 0; v < 3; v++) color.toArray(colores, (i + v) * 3)
  }
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3))
  return geometria
}

// Masa rocosa bajo la isla (HU-10): modelada en Blender (blender/isla_masa.py) a partir del cono de
// 8 anillos que se generaba aquí hasta el 27-nov. Su borde superior coincide con el contorno del terreno.
// Lleva el color en cada vértice (roca y musgo de la paleta) y raíces que cuelgan del borde
const MASA = '/models/isla-masa.glb'

// Segundo juego de UV (uv1) para la textura horneada: la proyección en planta de cada vértice
function conUvDeHorneado(geometria) {
  const pos = geometria.attributes.position
  const uv1 = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) uv1.set(uvDeHorneado(pos.getX(i), pos.getZ(i)), i * 2)
  geometria.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2))
  return geometria
}

const prepararHorneado = (textura) => {
  textura.channel = 1 // lee uv1
  textura.flipY = false // Blender guarda la imagen con la V invertida respecto de three
  textura.colorSpace = THREE.NoColorSpace // son datos (sombra y oclusión), no color
  textura.anisotropy = 4
}

// Sombra horneada (HT-13). El aoMap (canal R) oscurece solo la luz indirecta: siempre está. En calidad baja
// no hay sombra dinámica (HU-17): ahí la sombra horneada del sol (G) o de la luna (B) multiplica la luz
// directa, según la hora. Se inyecta en el shader estándar justo después de calcular la oclusión
const uniformes = { sombraHorneada: { value: 0 }, nocheHorneada: { value: 0 } }
function inyectarSombra(shader) {
  shader.uniforms.sombraHorneada = uniformes.sombraHorneada
  shader.uniforms.nocheHorneada = uniformes.nocheHorneada
  shader.fragmentShader = `uniform float sombraHorneada;
uniform float nocheHorneada;
${shader.fragmentShader}`.replace(
    '#include <aomap_fragment>',
    `#include <aomap_fragment>
    #ifdef USE_AOMAP
    {
      vec3 horneado = texture2D( aoMap, vAoMapUv ).rgb;
      float sombra = mix( 1.0, mix( horneado.g, horneado.b, nocheHorneada ), sombraHorneada );
      reflectedLight.directDiffuse *= sombra;
      reflectedLight.directSpecular *= sombra;
    }
    #endif`,
  )
}
const claveDelPrograma = () => 'isla-horneada'

export function Isla() {
  const superficie = useMemo(() => conUvDeHorneado(uvPorCaja(crearSuperficie(), 4)), [])
  const { nodes } = useGLTF(MASA)
  const masa = useMemo(() => uvPorCaja(nodes.masa.geometry.clone(), 5), [nodes])
  const suelo = useMaterialPBR('suelo', 0.6)
  const roca = useMaterialPBR('roca')
  const horneado = useTexture(HORNEADO, prepararHorneado)
  const { perfil } = useCalidad()

  useFrame(() => {
    uniformes.sombraHorneada.value = perfil.sombras === 0 ? 1 : 0
    uniformes.nocheHorneada.value = transicionHora.t
  })

  return (
    <group name="isla">
      <mesh geometry={superficie} castShadow receiveShadow name="isla-superficie">
        {/* El color viene de cada cara (vertexColors): hierba en lo llano y roca en lo empinado */}
        <meshStandardMaterial {...suelo} vertexColors flatShading roughness={1} aoMap={horneado}
          onBeforeCompile={inyectarSombra} customProgramCacheKey={claveDelPrograma} />
      </mesh>
      <mesh geometry={masa} name="isla-masa">
        {/* El color viene del modelo (roca y musgo); la textura de roca le da el detalle */}
        <meshStandardMaterial {...roca} vertexColors flatShading roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={nodes.raices.geometry} material={MATERIAL_VEGETACION} name="isla-raices" />
    </group>
  )
}

useTexture.preload(HORNEADO)
useGLTF.preload(MASA)
