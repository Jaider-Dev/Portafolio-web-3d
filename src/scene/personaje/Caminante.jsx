import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useExperiencia } from '../../store/useExperiencia'
import { activarInteractivo, masCercano } from '../interaccion/registro'
import { Explorador } from './Explorador'
import { CANDIDATO_ACTIVO, CANDIDATOS } from './candidatos'
import { ENTRADA, EXPLORADOR, VELOCIDAD, enLaCueva, llegadaDe, lugarCercano, pasoVertical, siguientePaso, sueloEn } from './movimiento'

// Modo explorador básico (19-nov, adelanto de HU-27 y HU-28): WASD o flechas para caminar en la
// dirección en la que mira la cámara, Shift para correr, Espacio para saltar y E para usar lo que está
// al alcance. En pantallas táctiles, el joystick y el botón de salto (ui/Joystick.jsx) escriben en
// ENTRADA. Sin motor de física (ver movimiento.js). Se entra a la cueva caminando por su boca
const TECLAS = {
  adelante: ['KeyW', 'ArrowUp'],
  atras: ['KeyS', 'ArrowDown'],
  izquierda: ['KeyA', 'ArrowLeft'],
  derecha: ['KeyD', 'ArrowRight'],
  correr: ['ShiftLeft', 'ShiftRight'],
}
const ALCANCE = 2.8 // metros hasta un interactivo para usarlo con E
const CADA = 0.2 // segundos entre búsquedas del interactivo cercano y del lugar en el que se está

const escribiendo = (e) => e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')

export function Caminante() {
  const modo = useExperiencia((s) => s.modo)
  return modo === 'explorador' ? <CaminanteActivo /> : null
}

function CaminanteActivo() {
  const grupo = useRef()
  const pulsadas = useRef(new Set())
  const saltar = useRef(false) // salto pedido con Espacio, se atiende en el siguiente fotograma
  const espera = useRef(0)
  const [paso, setPaso] = useState('reposo') // 'reposo' | 'caminar' | 'correr'
  const camara = useThree((s) => s.camera)
  const adelante = useRef(new THREE.Vector3())
  const { ruta, sinColor, nombre } = CANDIDATOS[CANDIDATO_ACTIVO]

  useEffect(() => {
    const pulsa = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || escribiendo(e)) return
      pulsadas.current.add(e.code)
      const { fase, cercano } = useExperiencia.getState()
      if (fase !== 'explorando') return
      if (e.code === 'KeyE' && !e.repeat && cercano) activarInteractivo(cercano)
      if (e.code === 'Space') {
        e.preventDefault() // ni desplaza la página ni pulsa el botón que tenga el foco
        if (!e.repeat) saltar.current = true
      }
      // Las flechas no desplazan la página ni mueven el foco mientras se camina
      if (e.code.startsWith('Arrow') && e.target === document.body) e.preventDefault()
    }
    const suelta = (e) => pulsadas.current.delete(e.code)
    const olvida = () => pulsadas.current.clear() // al cambiar de pestaña no queda una tecla "pegada"
    window.addEventListener('keydown', pulsa)
    window.addEventListener('keyup', suelta)
    window.addEventListener('blur', olvida)
    return () => {
      window.removeEventListener('keydown', pulsa)
      window.removeEventListener('keyup', suelta)
      window.removeEventListener('blur', olvida)
      useExperiencia.getState().setCercano(null)
    }
  }, [])

  // Al viajar con el menú, un menhir o un enlace, el explorador aparece en el punto de llegada del destino
  useEffect(() => useExperiencia.subscribe((s, antes) => {
    if (!s.destino || s.destino === antes.destino) return
    const llegada = llegadaDe(s.destino)
    if (!llegada) return
    Object.assign(EXPLORADOR, llegada)
    // En la cueva, mirando al fondo de la galería (los murales)
    if (s.destino === 'cueva') EXPLORADOR.giro = Math.PI
  }), [])

  useFrame((_, delta) => {
    const g = grupo.current
    if (!g) return
    const estado = useExperiencia.getState()
    const dt = Math.min(delta, 0.1)
    const teclas = pulsadas.current
    const tiene = (accion) => TECLAS[accion].some((codigo) => teclas.has(codigo))

    let haciaAdelante = 0
    let haciaElLado = 0
    if (estado.fase === 'explorando' && !estado.menuViaje) {
      haciaAdelante = (tiene('adelante') ? 1 : 0) - (tiene('atras') ? 1 : 0) + ENTRADA.adelante
      haciaElLado = (tiene('derecha') ? 1 : 0) - (tiene('izquierda') ? 1 : 0) + ENTRADA.lado
    }
    const fuerza = Math.min(1, Math.hypot(haciaAdelante, haciaElLado))
    const moviendose = fuerza > 0.05

    if (moviendose) {
      // Dirección según la cámara, en el plano: "adelante" es hacia donde mira
      camara.getWorldDirection(adelante.current)
      const ax = adelante.current.x
      const az = adelante.current.z
      const largo = Math.hypot(ax, az) || 1
      const [fx, fz] = [ax / largo, az / largo]
      const escala = fuerza / Math.hypot(haciaAdelante, haciaElLado)
      const dx = (fx * haciaAdelante - fz * haciaElLado) * escala
      const dz = (fz * haciaAdelante + fx * haciaElLado) * escala
      // Con el joystick se corre al llevarlo hasta el borde
      const corre = tiene('correr') || Math.hypot(ENTRADA.adelante, ENTRADA.lado) > 0.95
      const distancia = (corre ? VELOCIDAD.correr : VELOCIDAD.caminar) * dt
      const [x, z] = siguientePaso(EXPLORADOR.x, EXPLORADOR.z, dx * distancia, dz * distancia, EXPLORADOR.y)
      EXPLORADOR.giro = Math.atan2(dx, dz)
      EXPLORADOR.x = x
      EXPLORADOR.z = z
      const siguiente = corre ? 'correr' : 'caminar'
      if (paso !== siguiente) setPaso(siguiente)
    } else if (paso !== 'reposo') {
      setPaso('reposo')
    }

    // Salto y gravedad (también parado): el suelo depende de la altura de los pies (cima sobre la cueva)
    const pideSalto = (saltar.current || ENTRADA.saltar) && estado.fase === 'explorando' && !estado.menuViaje
    saltar.current = false
    ENTRADA.saltar = false
    pasoVertical(EXPLORADOR, sueloEn(EXPLORADOR.x, EXPLORADOR.z, EXPLORADOR.y), dt, pideSalto)

    // Dentro o fuera de la cueva según el suelo que pisa: la cámara cambia a la de la galería
    if (estado.fase === 'explorando') {
      const dentro = enLaCueva(EXPLORADOR.x, EXPLORADOR.z, EXPLORADOR.y)
      if (dentro && estado.zona !== 'cueva') {
        estado.entrarZona('cueva')
        estado.descubrir('cueva')
      } else if (!dentro && estado.zona === 'cueva') {
        estado.entrarZona(lugarCercano(EXPLORADOR.x, EXPLORADOR.z, Infinity, EXPLORADOR.y))
      }
    }

    // El modelo mira hacia +Z: el giro es el ángulo de la dirección de avance
    g.position.set(EXPLORADOR.x, EXPLORADOR.y, EXPLORADOR.z)
    const diferencia = Math.atan2(Math.sin(EXPLORADOR.giro - g.rotation.y), Math.cos(EXPLORADOR.giro - g.rotation.y))
    g.rotation.y += estado.ajustes.reducirMovimiento ? diferencia : diferencia * Math.min(1, dt * 12)

    // Cada poco: qué interactivo está al alcance y en qué lugar se está (el que se descubre al llegar a pie)
    espera.current -= dt
    if (espera.current > 0) return
    espera.current = CADA
    estado.setCercano(estado.fase === 'explorando' ? masCercano(EXPLORADOR.x, EXPLORADOR.y + 0.5, EXPLORADOR.z, ALCANCE) : null)
    if (estado.zona === 'cueva') return
    const lugar = lugarCercano(EXPLORADOR.x, EXPLORADOR.z, 9, EXPLORADOR.y)
    if (lugar && estado.fase === 'explorando' && lugar !== estado.zona) {
      estado.entrarZona(lugar)
      estado.descubrir(lugar)
    }
  })

  // Sin animación de caminar todavía (el candidato 3 solo trae "reposo"): si el modelo la tiene, se usa
  return (
    <group ref={grupo} name="explorador-caminante">
      <Explorador ruta={ruta} sinColor={sinColor} name={nombre} animacion={paso} />
    </group>
  )
}
