import { useMemo, useRef } from 'react'
import { BallCollider, CapsuleCollider, CuboidCollider, Physics, RigidBody, useRapier } from '@react-three/rapier'
import { CAUCE } from '../../data/mundo'
import { OBSTACULOS, RADIO_PERSONAJE } from './colisiones'
import { EXPLORADOR } from './movimiento'
import { FisicaContexto, SENSORES_RAPIER } from './fisicaContexto'

// Mundo físico (HT-14, sprint 4): @react-three/rapier 2.2, montado solo cuando el modo explorador
// está activo — Mundo.jsx lo carga con lazy, así el modo panorámico no paga el WASM de Rapier.
// El terreno caminable no es un collider: la superficie sale de alturaDelTerreno (dos capas en la
// cueva, ver movimiento.js). Rapier pone los colliders de los obstáculos (los mismos círculos de
// colisiones.js, como esferas fijas) y los sensores del cauce y del vacío; el controlador de
// personaje de Rapier corrige el desplazamiento del Caminante contra esos obstáculos.
function Obstaculos() {
  return (
    <RigidBody type="fixed" colliders={false} friction={0}>
      {OBSTACULOS.map((o, i) => (
        <BallCollider key={i} args={[o.r]} position={[o.x, o.y + 1, o.z]} friction={0} />
      ))}
    </RigidBody>
  )
}

// Sensor del río: una caja por tramo del cauce (CAUCE). Al entrar, el Caminante ya frena al 60 %
// por cálculo (movimiento.js); el sensor es la señal física del mismo hecho (06 §9.2) y se deja
// registrada en SENSORES_RAPIER para quien la necesite fuera del fotograma
function SensorRio() {
  return CAUCE.slice(0, -1).map(([x0, , z0], i) => {
    const [x1, , z1] = CAUCE[i + 1]
    const largo = Math.hypot(x1 - x0, z1 - z0)
    const angulo = -Math.atan2(z1 - z0, x1 - x0)
    return (
      <RigidBody
        key={i}
        type="fixed"
        colliders={false}
        position={[(x0 + x1) / 2, -0.3, (z0 + z1) / 2]}
        rotation-y={angulo}
        onIntersectionEnter={() => { SENSORES_RAPIER.enAgua = true }}
        onIntersectionExit={() => { SENSORES_RAPIER.enAgua = false }}
      >
        <CuboidCollider args={[largo / 2, 1.2, 2.6]} sensor friction={0} />
      </RigidBody>
    )
  })
}

// Red de seguridad bajo la isla: si el explorador cae por el labio de la cascada baja (HU-30), el
// sensor avisa antes de que Caminante lo detecte por la altura (y < -10)
function SensorVacio() {
  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={[0, -14, -5]}
      onIntersectionEnter={() => { SENSORES_RAPIER.caida = true }}
    >
      <CuboidCollider args={[32, 1, 36]} sensor friction={0} />
    </RigidBody>
  )
}

// El cuerpo cinemático del explorador (cápsula de HU-27) y el controlador de personaje de Rapier,
// expuestos por contexto: Caminante corrige su desplazamiento con computeColliderMovement
function Interior({ children }) {
  const { world } = useRapier()
  const cuerpo = useRef(null)
  const capsula = useRef(null)
  const valor = useMemo(() => ({ world, cuerpo, capsula }), [world])
  return (
    <FisicaContexto.Provider value={valor}>
      <RigidBody
        ref={cuerpo}
        type="kinematicPosition"
        colliders={false}
        position={[EXPLORADOR.x, EXPLORADOR.y + 0.95, EXPLORADOR.z]}
        enabledRotations={[false, false, false]}
      >
        <CapsuleCollider ref={capsula} args={[0.55, RADIO_PERSONAJE]} friction={0} />
      </RigidBody>
      {children}
    </FisicaContexto.Provider>
  )
}

export function Fisica({ children }) {
  return (
    <Physics gravity={[0, -9.81, 0]}>
      <Obstaculos />
      <SensorRio />
      <SensorVacio />
      <Interior>{children}</Interior>
    </Physics>
  )
}
