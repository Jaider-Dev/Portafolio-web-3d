import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useHora } from '../store/hora'
import { AMBIENTES, PALETA } from '../scene/paleta'

// Isla flotante en miniatura para la portada de la versión clásica (27-nov-2026). No es la isla que se
// recorre: es un adorno de unas 3.000 caras hecho con primitivas facetadas y los colores de la paleta,
// sin descargar modelos ni texturas. Gira despacio, flota y se inclina hacia el puntero.
// Este archivo es un chunk aparte que solo se pide si hay WebGL (Portada.jsx): sin WebGL se ve un SVG.

// Pseudoaleatorio con semilla: la isla sale igual en cada visita
function azarCon(semilla) {
  let s = semilla
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

// Desplaza cada vértice un poco (el mismo desplazamiento para los vértices que coinciden) y deja las
// caras planas: el aspecto facetado de la isla grande
function facetar(geometria, fuerza, semilla, fijarArriba = false) {
  const azar = azarCon(semilla)
  const pos = geometria.attributes.position
  const vistos = new Map()
  for (let i = 0; i < pos.count; i++) {
    const clave = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    if (!vistos.has(clave)) vistos.set(clave, [(azar() - 0.5) * fuerza, (azar() - 0.5) * fuerza, (azar() - 0.5) * fuerza])
    const [dx, dy, dz] = vistos.get(clave)
    const arriba = fijarArriba && pos.getY(i) > 0.01
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + (arriba ? 0 : dy), pos.getZ(i) + dz)
  }
  const plana = geometria.index ? geometria.toNonIndexed() : geometria
  plana.computeVertexNormals()
  return plana
}

const color = (c) => new THREE.Color(c)

function Arbol({ position, escala = 1 }) {
  return (
    <group position={position} scale={escala}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 0.5, 5]} />
        <meshStandardMaterial color={PALETA.madera} flatShading />
      </mesh>
      <mesh position={[0, 0.75, 0]} castShadow>
        <coneGeometry args={[0.38, 0.8, 6]} />
        <meshStandardMaterial color={PALETA.vegetacion} flatShading />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <coneGeometry args={[0.27, 0.6, 6]} />
        <meshStandardMaterial color={PALETA.vegetacion} flatShading />
      </mesh>
    </group>
  )
}

function Nube({ position, escala }) {
  return (
    <group position={position} scale={escala}>
      {[[0, 0, 0, 0.6], [0.55, -0.05, 0.1, 0.45], [-0.5, -0.08, -0.05, 0.42]].map(([x, y, z, r]) => (
        <mesh key={x} position={[x, y, z]}>
          <icosahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color={PALETA.nube} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Isla({ reducir }) {
  const grupo = useRef()
  const fuego = useRef()
  const geometrias = useMemo(() => ({
    meseta: facetar(new THREE.CylinderGeometry(3, 2.85, 0.55, 11, 2), 0.18, 3, true),
    masa: facetar(new THREE.ConeGeometry(2.85, 3.6, 11, 4), 0.35, 5),
    colina: facetar(new THREE.ConeGeometry(1.5, 1.7, 7, 2), 0.2, 9),
    punta: facetar(new THREE.ConeGeometry(0.6, 1.6, 6, 1), 0.12, 11),
  }), [])

  useFrame(({ clock, pointer }, delta) => {
    const t = clock.elapsedTime
    const g = grupo.current
    if (!reducir) {
      g.rotation.y += delta * 0.12
      g.position.y = Math.sin(t * 0.8) * 0.12
    }
    // Se inclina un poco hacia el puntero (amortiguado)
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, 0.12 - pointer.y * 0.12, 3, delta)
    g.rotation.z = THREE.MathUtils.damp(g.rotation.z, pointer.x * 0.1, 3, delta)
    fuego.current.intensity = 1.5 + (reducir ? 0 : Math.sin(t * 7) * 0.3 + Math.sin(t * 13) * 0.15)
  })

  return (
    <group ref={grupo}>
      <mesh geometry={geometrias.meseta} position={[0, 0, 0]} receiveShadow castShadow>
        <meshStandardMaterial color={PALETA.meseta} flatShading />
      </mesh>
      <mesh geometry={geometrias.masa} position={[0, -2.05, 0]} rotation-x={Math.PI}>
        <meshStandardMaterial color={PALETA.roca} flatShading />
      </mesh>
      {[[1.1, -2.7, 0.6], [-0.9, -2.5, -0.9], [0.2, -2.9, -1.2]].map((p, i) => (
        <mesh key={i} geometry={geometrias.punta} position={p} rotation-x={Math.PI} scale={0.7 + i * 0.15}>
          <meshStandardMaterial color={PALETA.roca} flatShading />
        </mesh>
      ))}
      {/* Colina con su roca y el arroyo que cae por el borde */}
      <mesh geometry={geometrias.colina} position={[0.9, 1.1, -1.1]} castShadow receiveShadow>
        <meshStandardMaterial color={PALETA.meseta} flatShading />
      </mesh>
      <mesh position={[-0.35, 0.285, 0.5]} rotation={[-Math.PI / 2, 0, 0.5]} receiveShadow>
        <planeGeometry args={[0.45, 4.6]} />
        <meshStandardMaterial color={PALETA.agua} roughness={0.2} />
      </mesh>
      <mesh position={[-1.35, -0.9, 2.55]} rotation-y={0.5}>
        <planeGeometry args={[0.45, 2.4]} />
        <meshStandardMaterial color={PALETA.espuma} transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* Campamento: tienda y fogata */}
      <mesh position={[-1.4, 0.55, -0.4]} rotation-y={0.7} castShadow>
        <coneGeometry args={[0.38, 0.55, 4]} />
        <meshStandardMaterial color={PALETA.lona} flatShading />
      </mesh>
      <mesh position={[-0.85, 0.32, 0.2]}>
        <octahedronGeometry args={[0.09, 0]} />
        <meshStandardMaterial color={PALETA.fuego} emissive={PALETA.fuego} emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <pointLight ref={fuego} position={[-0.85, 0.55, 0.2]} color={PALETA.fuego} distance={2.5} decay={2} />
      {/* Bosque */}
      {[[1.9, 0.27, 1.1, 0.9], [2.2, 0.27, 0.2, 1.1], [-2.1, 0.27, 0.9, 0.8], [-1.9, 0.27, -1.4, 1], [0.1, 0.27, -2.2, 0.85], [1.6, 1.8, -1.3, 0.7], [-0.4, 0.27, 2.1, 0.75]].map(([x, y, z, e]) => (
        <Arbol key={`${x},${z}`} position={[x, y, z]} escala={e} />
      ))}
      {/* Menhir */}
      <mesh position={[0.6, 0.6, 1.3]} rotation-z={0.1} castShadow>
        <boxGeometry args={[0.18, 0.7, 0.14]} />
        <meshStandardMaterial color={PALETA.piedra} flatShading />
      </mesh>
    </group>
  )
}

function Luces() {
  const hora = useHora((s) => s.hora)
  const a = AMBIENTES[hora]
  // Es un adorno sobre el cielo de la portada: de noche necesita más luz que la isla grande para leerse
  const refuerzo = hora === 'noche' ? 3 : 1.1
  return (
    <>
      <hemisphereLight args={[color(a.cielo.color), color(a.cielo.suelo), a.cielo.intensidad * 1.2 * refuerzo]} />
      <directionalLight position={[-6, 8, 6]} color={a.luz.color} intensity={a.luz.intensidad * refuerzo} castShadow shadow-mapSize={[1024, 1024]} />
    </>
  )
}

export default function IslaMiniatura() {
  const contenedor = useRef()
  const [visible, setVisible] = useState(true)
  const reducir = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])

  // Fuera de pantalla no se dibuja: la portada deja de costar al bajar por la página
  useEffect(() => {
    const observador = new IntersectionObserver(([entrada]) => setVisible(entrada.isIntersecting))
    observador.observe(contenedor.current)
    return () => observador.disconnect()
  }, [])

  return (
    <div ref={contenedor} className="isla-miniatura" aria-hidden="true">
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 2]}
        shadows="percentage"
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [10, 5.2, 11.5], fov: 34 }}
        onCreated={({ camera }) => camera.lookAt(0, -0.9, 0)}
      >
        <Luces />
        <Isla reducir={reducir} />
        <Nube position={[-3.4, -2.6, 1.2]} escala={0.9} />
        <Nube position={[3.2, -3.4, -0.5]} escala={1.2} />
        <Nube position={[0.5, -4.1, 3]} escala={0.8} />
      </Canvas>
    </div>
  )
}
