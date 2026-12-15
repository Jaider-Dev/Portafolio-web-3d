import { useContext, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { DURACION_AGARRAR_S, useExperiencia } from '../../store/useExperiencia'
import { MUNDO } from '../../data/mundo'
import { PALETA } from '../paleta'
import { activarInteractivo, masCercano } from '../interaccion/registro'
import { Explorador } from './Explorador'
import { CANDIDATO_ACTIVO, CANDIDATOS } from './candidatos'
import { FisicaContexto, SENSORES_RAPIER } from './fisicaContexto'
import {
  CAMARA_EXPLORADOR, ENTRADA, EXPLORADOR, UMBRAL_CAIDA, VELOCIDAD, enElAgua, enLaCueva, factorVelocidad, llegadaDe,
  lugarCercano, pasoVertical, siguientePaso, sueloEn,
} from './movimiento'

// Modo explorador (HU-27…HU-31, sprint 4): WASD o flechas para caminar en la dirección en la que
// mira la cámara, Shift para correr, Espacio para saltar y E para usar lo que está al alcance.
// En pantallas táctiles, el joystick y el botón de salto (ui/Joystick.jsx) escriben en ENTRADA.
// El desplazamiento lo decide movimiento.js (terreno, agua, obstáculos, trampas) y el controlador
// de personaje de Rapier lo corrige contra los colliders (Fisica.jsx, HT-14); si Rapier falla,
// queda el cálculo propio. Se entra a la cueva caminando por su boca, se vadea el río al 60 %
// salpicando (HU-29) y por el labio de la cascada baja se cae al vacío y se reaparece (HU-30)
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
  const salpicadura = useRef()
  const pulsadas = useRef(new Set())
  const saltar = useRef(false) // salto pedido con Espacio, se atiende en el siguiente fotograma
  const espera = useRef(0)
  const corriendo = useRef(false)
  const cicloSalpicadura = useRef(0)
  const relevoActividad = useRef(0)
  const inactivoFogata = useRef(0) // segundos quieto junto al fuego: a los 5 se sienta (HU-31)
  const inactivoCima = useRef(0) // segundos quieto en la cima: a los 3 mira el horizonte (HU-31)
  const farolTimer = useRef(0) // segundos que dura el gesto de levantar el farol al entrar a la cueva
  const recogerTimer = useRef(0) // segundos agachándose a recoger el hongo (al terminar, empieza la borrachera)
  const zonaPrevia = useRef(null)
  const [paso, setPaso] = useState('reposo') // 'reposo' | 'caminar' | 'correr' | 'saltar' (HU-31)
  const zona = useExperiencia((s) => s.zona)
  const fisica = useContext(FisicaContexto) // mundo de Rapier (Fisica.jsx); null si no está montado
  const controladorRapier = useRef(null)
  const rapierFallido = useRef(false)
  const camara = useThree((s) => s.camera)
  const adelante = useRef(new THREE.Vector3())
  const { ruta, sinColor, nombre } = CANDIDATOS[CANDIDATO_ACTIVO]

  // Al cruzar a la cueva, el gesto de levantar el farol (HU-31); el farol mismo se enciende por zona
  useEffect(() => {
    if (zona === 'cueva' && zonaPrevia.current && zonaPrevia.current !== 'cueva') farolTimer.current = 1.4
    zonaPrevia.current = zona
  }, [zona])

  // Controlador de personaje de Rapier contra la cápsula del explorador (HT-14)
  useEffect(() => {
    if (!fisica?.world || controladorRapier.current) return undefined
    try {
      const controlador = fisica.world.createCharacterController(0.02)
      controlador.enableAutostep(0.5, 0.2, false)
      controlador.setMaxSlopeClimbAngle(1.05)
      controlador.setMinSlopeSlideAngle(1.25)
      controladorRapier.current = controlador
      return () => { try { controlador.free() } catch { /* el mundo ya se desmontó */ } }
    } catch {
      rapierFallido.current = true
      return undefined
    }
  }, [fisica])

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

  useFrame((state, delta) => {
    const g = grupo.current
    if (!g) return
    const estado = useExperiencia.getState()
    estado.pasarEfectoHongo() // a los 30 s se acaba la borrachera y vuelve caminar/correr normal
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
      // Con el joystick se corre al llevarlo hasta el borde; con el efecto del hongo no se puede correr
      const corre = (tiene('correr') || Math.hypot(ENTRADA.adelante, ENTRADA.lado) > 0.95) && !estado.borracho
      corriendo.current = corre
      // En el agua se avanza al 60 % (HU-29); borracho, al 55 % y tambaleándose
      const distancia = (corre ? VELOCIDAD.correr : VELOCIDAD.caminar) * dt
        * factorVelocidad(EXPLORADOR.x, EXPLORADOR.z, EXPLORADOR.y) * (estado.borracho ? 0.55 : 1)
      let pasoX = dx * distancia
      let pasoZ = dz * distancia
      // Rapier corrige el desplazamiento contra los colliders de los obstáculos (HT-14); si algo
      // falla, se sigue con el cálculo propio de movimiento.js, que ya resuelve los mismos círculos
      if (controladorRapier.current && !rapierFallido.current && fisica?.cuerpo.current) {
        try {
          fisica.cuerpo.current.setTranslation({ x: EXPLORADOR.x, y: EXPLORADOR.y + 0.95, z: EXPLORADOR.z }, true)
          const capsula = fisica.capsula.current?.current ?? fisica.capsula.current
          if (capsula) {
            controladorRapier.current.computeColliderMovement(capsula, { x: pasoX, y: 0, z: pasoZ })
            const corregido = controladorRapier.current.correctedMovement()
            pasoX = corregido.x
            pasoZ = corregido.z
          }
        } catch {
          rapierFallido.current = true
        }
      }
      const [x, z] = siguientePaso(EXPLORADOR.x, EXPLORADOR.z, pasoX, pasoZ, EXPLORADOR.y)
      EXPLORADOR.giro = Math.atan2(dx, dz)
      EXPLORADOR.x = x
      EXPLORADOR.z = z
      // La actividad alimenta las pistas por inactividad del diario (HU-34), sin saturar el store
      relevoActividad.current += dt
      if (relevoActividad.current > 1) {
        relevoActividad.current = 0
        estado.registrarActividad()
      }
    } else {
      corriendo.current = false
    }

    // Salto y gravedad (también parado): el suelo depende de la altura de los pies (cima sobre la cueva)
    const pideSalto = (saltar.current || ENTRADA.saltar) && estado.fase === 'explorando' && !estado.menuViaje
    saltar.current = false
    ENTRADA.saltar = false
    pasoVertical(EXPLORADOR, sueloEn(EXPLORADOR.x, EXPLORADOR.z, EXPLORADOR.y), dt, pideSalto)

    // Caída al vacío por el labio de la cascada baja (HU-30): fundido y reaparición junto a la
    // fogata, con el comentario del diario; el borde queda descubierto como lugar secreto
    if (EXPLORADOR.y < UMBRAL_CAIDA || SENSORES_RAPIER.caida) {
      SENSORES_RAPIER.caida = false
      const llegada = llegadaDe('campamento')
      if (llegada) {
        Object.assign(EXPLORADOR, llegada)
        EXPLORADOR.giro = Math.atan2(MUNDO.fogata[0] - llegada.x, MUNDO.fogata[2] - llegada.z)
        estado.entrarZona('campamento')
        estado.descubrir('borde')
        estado.notificar({ tipo: 'caida' })
        estado.registrarActividad()
      }
    }

    // Animaciones con significado (HU-31): farol al entrar a la cueva, salto en el aire, sentarse
    // junto al fuego a los 5 s quieto (y la cámara se aleja sola 20 s después), mirar el horizonte
    // en la cima a los 3 s, y caminar/correr/reposo según el movimiento
    const juntoFogata = Math.hypot(EXPLORADOR.x - MUNDO.fogata[0], EXPLORADOR.z - MUNDO.fogata[2]) < 3.2
    if (!moviendose && EXPLORADOR.enSuelo && estado.fase === 'explorando') {
      if (juntoFogata) inactivoFogata.current += dt
      if (estado.zona === 'cima') inactivoCima.current += dt
    } else {
      inactivoFogata.current = 0
      inactivoCima.current = 0
    }
    CAMARA_EXPLORADOR.alejar = inactivoFogata.current > 25 ? inactivoFogata.current - 25 : 0
    if (farolTimer.current > 0) farolTimer.current -= dt
    // Recoger el hongo: mientras dura el gesto no se camina; al terminarlo empieza el efecto (30 s).
    // Si el visitante se mueve en medio, la recogida se cancela y el hongo se queda
    if (estado.recogiendo) {
      if (moviendose || !EXPLORADOR.enSuelo) {
        estado.cancelarRecogida()
        recogerTimer.current = 0
      } else {
        recogerTimer.current += dt
        if (recogerTimer.current >= DURACION_AGARRAR_S) {
          recogerTimer.current = 0
          estado.terminarRecogida()
        }
      }
    } else {
      recogerTimer.current = 0
    }
    const animacion = farolTimer.current > 0 ? 'levantar_farol'
      : !EXPLORADOR.enSuelo && estado.fase === 'explorando' ? 'saltar'
      : estado.recogiendo ? 'agarrar'
      : estado.borracho && moviendose ? 'borracho'
      : inactivoFogata.current > 5 ? 'sentarse'
      : estado.zona === 'cima' && inactivoCima.current > 3 ? 'mirar'
      : moviendose ? (corriendo.current ? 'correr' : 'caminar') : 'reposo'
    if (paso !== animacion) setPaso(animacion)

    // Salpicadura al vadear (HU-29): un anillo que crece y se disipa a cada paso, sobre la superficie
    if (salpicadura.current) {
      const anillo = salpicadura.current
      if (enElAgua(EXPLORADOR.x, EXPLORADOR.z, EXPLORADOR.y) && moviendose) {
        anillo.visible = true
        cicloSalpicadura.current = (cicloSalpicadura.current + dt / 0.45) % 1
        const t = cicloSalpicadura.current
        anillo.scale.setScalar(0.6 + t * 1.6)
        anillo.position.set(EXPLORADOR.x, EXPLORADOR.y + 0.4, EXPLORADOR.z)
        anillo.material.opacity = 0.75 * (1 - t)
      } else {
        anillo.visible = false
      }
    }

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

    // Balanceo de borracho (efecto del hongo, 30 s): cabeceo lateral irregular y deriva de lado
    // sobre el clip de Mixamo "Drunk Walking"; al pasar el efecto se aplana solo. Con reducir
    // movimiento no se balancea (el ajuste manda sobre el efecto)
    if (estado.borracho && !estado.ajustes.reducirMovimiento) {
      const t = state.clock.elapsedTime
      g.rotation.z = Math.sin(t * 1.9) * 0.08 + Math.sin(t * 2.7) * 0.03
      g.rotation.x = Math.sin(t * 1.3 + 1) * 0.05
      const lado = Math.sin(t * 0.8) * 0.18
      g.position.x += Math.cos(EXPLORADOR.giro) * lado
      g.position.z -= Math.sin(EXPLORADOR.giro) * lado
    } else {
      g.rotation.x *= 0.8
      g.rotation.z *= 0.8
    }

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

  // Clips del candidato 3 desde el 15-dic (HU-31): Mixamo retargetizado a su rig
  // (blender/retarget_mixamo.py). El farol se enciende solo dentro de la cueva (una luz más
  // del límite de la galería) y la salpicadura marca cada paso en el agua (HU-29)
  return (
    <>
      <group ref={grupo} name="explorador-caminante">
        <Explorador ruta={ruta} sinColor={sinColor} name={nombre} animacion={paso} />
        <pointLight position={[0.35, 1.35, 0.3]} intensity={zona === 'cueva' ? 7 : 0} distance={9} decay={2} color={PALETA.fuego} />
      </group>
      <mesh ref={salpicadura} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.3, 0.42, 24]} />
        <meshBasicMaterial color={PALETA.espuma} transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  )
}
