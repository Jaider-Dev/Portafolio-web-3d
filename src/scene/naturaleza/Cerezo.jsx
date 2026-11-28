import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useExperiencia } from '../../store/useExperiencia'
import { cuantos } from '../../utils/calidad.js'
import { alturaDelTerreno } from '../isla/terreno.js'
import { PALETA } from '../paleta'
import { useCalidad } from '../useCalidad'
import { cerezoEnFlor } from './floracion.js'
import { generador } from './kit.js'

// Modo cerezo (27-nov-2026, pedido del autor): un secreto del panel de Ajustes (la flor de la esquina).
// Las copas de los árboles se tiñen de rosa, como los cerezos japoneses en primavera (sakura), y caen
// pétalos. Los troncos, el pasto y las raíces no cambian.
//
// Cómo se tiñen solo las hojas: el color de cada árbol viene en sus vértices (kit de Blender, ya con la
// paleta). En el shader se mira ese color: si el verde manda sobre el rojo y el azul, es hoja; la madera
// (roja y parda) queda igual. La hoja oscura pasa al rosa de sombra y la clara al rosa claro, así la
// copa conserva su volumen. Un solo uniforme (0 = verde, 1 = en flor) hace la transición, sin cambiar de
// material ni recompilar el shader.

// Pétalos que caen (06 §19.1: la cantidad sigue al perfil de calidad, como las demás partículas).
// Cada pétalo es un rombo plano que cae despacio desde una copa, se mece y gira, y vuelve a empezar
const PETALOS = 240
const CAIDA = { velocidad: 0.55, alto: 7.5 } // m/s y altura sobre el suelo desde la que empiezan
const VIENTO = new THREE.Vector2(0.8, 0.35) // deriva suave mientras caen

function crearPetalo() {
  const forma = new THREE.Shape()
  forma.moveTo(0, -0.07)
  forma.quadraticCurveTo(0.06, 0, 0, 0.07)
  forma.quadraticCurveTo(-0.06, 0, 0, -0.07)
  return new THREE.ShapeGeometry(forma, 3)
}

function Petalos({ arboles }) {
  const malla = useRef()
  const { perfil } = useCalidad()
  const cantidad = cuantos(PETALOS, perfil.particulas)
  const geometria = useMemo(() => crearPetalo(), [])
  // Cada pétalo nace bajo una copa (los árboles del bosque) con su fase, su vaivén y su giro
  const datos = useMemo(() => {
    const azar = generador(7)
    return Array.from({ length: PETALOS }, () => {
      const [x, z] = arboles[Math.floor(azar() * arboles.length)]
      const ox = x + (azar() - 0.5) * 6
      const oz = z + (azar() - 0.5) * 6
      return { x: ox, z: oz, suelo: alturaDelTerreno(ox, oz), fase: azar(), vaiven: 0.4 + azar() * 0.5, giro: azar() * 6.28, rapidez: 0.7 + azar() * 0.6 }
    })
  }, [arboles])
  const objeto = useMemo(() => new THREE.Object3D(), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const visible = cerezoEnFlor.value
    for (let i = 0; i < cantidad; i++) {
      const p = datos[i]
      const recorrido = (p.fase + (t * CAIDA.velocidad * p.rapidez) / CAIDA.alto) % 1 // 0 arriba, 1 en el suelo
      objeto.position.set(
        p.x + VIENTO.x * recorrido * 3 + Math.sin(t * p.vaiven * 2 + p.giro) * 0.5,
        p.suelo + CAIDA.alto * (1 - recorrido) + 0.05,
        p.z + VIENTO.y * recorrido * 3 + Math.cos(t * p.vaiven * 1.6 + p.giro) * 0.35,
      )
      objeto.rotation.set(t * p.vaiven * 2 + p.giro, t * p.vaiven + p.giro, Math.sin(t + p.giro))
      // Aparecen y se van con el modo: crecen desde 0 en la transición
      objeto.scale.setScalar(visible * (recorrido > 0.97 ? (1 - recorrido) / 0.03 : 1))
      objeto.updateMatrix()
      malla.current.setMatrixAt(i, objeto.matrix)
    }
    malla.current.count = cantidad
    malla.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={malla} args={[geometria, undefined, PETALOS]} name="petalos" frustumCulled={false}>
      <meshStandardMaterial color={PALETA.cerezo} emissive={PALETA.cerezoSombra} emissiveIntensity={0.25} roughness={0.9} side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

// Lleva el uniforme hacia el estado elegido en ~1,5 s (al instante con "reducir movimiento") y monta los
// pétalos solo mientras el modo está activo: apagado no cuesta nada
export function Cerezo({ arboles }) {
  const activo = useExperiencia((s) => s.ajustes.cerezo)
  const reducir = useExperiencia((s) => s.ajustes.reducirMovimiento)

  useFrame((_, delta) => {
    const meta = activo ? 1 : 0
    const actual = cerezoEnFlor.value
    if (actual === meta) return
    const paso = reducir ? 1 : Math.min(delta, 0.1) / 1.5
    cerezoEnFlor.value = actual < meta ? Math.min(meta, actual + paso) : Math.max(meta, actual - paso)
  })

  // Con "reducir movimiento" no caen pétalos (06 §15): las copas sí cambian de color
  return activo && !reducir ? <Petalos arboles={arboles} /> : null
}
