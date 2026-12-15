import { useEffect, useRef } from 'react'
import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LUGARES_POR_ID } from '../../data/lugares.js'
import { PROYECTOS } from '../../data/proyectos'
import { useExperiencia } from '../../store/useExperiencia'
import { centroDelMural, puntoEnLaPared } from '../lugares/galeria'
import { ALTURA_DE_LOS_OJOS, CAMARA_EXPLORADOR, EXPLORADOR, llegadaDe } from '../personaje/movimiento'

// Límites del modo panorámico (06 §12)
const MIN_DISTANCIA = 3
const MAX_DISTANCIA = 60
const MAX_POLAR = Math.PI * 0.48
const LIMITES = new THREE.Box3(new THREE.Vector3(-30, 0, -33), new THREE.Vector3(30, 18, 26))
// Galería de la cueva (lugares/galeria.js, elipse de 7 × 5,6 m y 4,6 m de alto): el objetivo queda cerca
// del centro y la cámara a ≤ 3 m de él, así nunca sale de la cúpula (con 4 m llegaba a atravesar el fondo)
const LIMITES_CUEVA = new THREE.Box3(new THREE.Vector3(2.5, 1.2, -25.5), new THREE.Vector3(5.5, 2.2, -23))
const DISTANCIA_CUEVA = 3
const MIN_POLAR_CUEVA = 1.1 // la cámara no sube más de ~1,4 m sobre el objetivo: no atraviesa el techo

const DURACION = { vuelo: 3.5, viajando: 1.5 } // segundos (HU-03 y HU-08)
const FOV_INTRO = 38
const FOV_NORMAL = 50

const CENTRO_ISLA = new THREE.Vector3(0, 2, -5.5)
// Vista del mirador (HU-25): toda la isla desde lo alto, dentro de los límites del modo panorámico
const VISTA_MIRADOR = [CENTRO_ISLA.x + 26, CENTRO_ISLA.y + 32, CENTRO_ISLA.z + 34]
const ORBITA = { radio: 118, altura: 52, velocidad: 0.07, mirandoA: [0, -16, -5.5] } // la isla queda sobre la tarjeta de título
const MEDIO_ANCHO_ISLA = 32
// Modo explorador: cámara en tercera persona que sigue al personaje (se puede girar y acercar)
const SEGUIR = { minDistancia: 2.5, maxDistancia: 16, distancia: 7.5, altura: 3.2 }
// Dentro de la cueva, más cerca y más baja: la galería mide 4,6 m de alto y la antesala 3 m. Las paredes
// frenan la cámara (colliderMeshes de CameraControls): al acercarse a ellas, se acerca al personaje
const SEGUIR_CUEVA = { minDistancia: 1, maxDistancia: 3.2, distancia: 2.6, altura: 0.9 }
const PAREDES_CUEVA = ['cueva-galeria', 'cueva-antesala', 'cueva-fachada']

const suave = (t) => t * t * (3 - 2 * t)

// En pantallas verticales cabe menos a lo ancho: la cámara retrocede en la misma línea de visión
const retrocesoVertical = (aspecto, referencia) => Math.max(1, referencia / aspecto)

const dentroDeOrbita = (angulo, aspecto) => {
  const k = retrocesoVertical(aspecto, 0.74)
  return [
    CENTRO_ISLA.x + Math.sin(angulo) * ORBITA.radio * k,
    ORBITA.altura * k,
    CENTRO_ISLA.z + Math.cos(angulo) * ORBITA.radio * k,
  ]
}

const encuadreDe = (lugar, aspecto) => {
  const { posicion, objetivo } = lugar.camara
  // La cueva es una sala cerrada: retroceder dejaría la cámara fuera de ella
  const k = lugar.id === 'cueva' ? 1 : retrocesoVertical(aspecto, 1.15)
  return {
    objetivo,
    posicion: posicion.map((valor, eje) => objetivo[eje] + (valor - objetivo[eje]) * k),
  }
}

// Detrás del explorador, en la dirección desde la que mira la cámara del lugar (o la actual)
const detrasDelExplorador = (desdeX, desdeZ, pies = EXPLORADOR, medidas = SEGUIR) => {
  const largo = Math.hypot(desdeX, desdeZ) || 1
  const objetivo = [pies.x, pies.y + ALTURA_DE_LOS_OJOS, pies.z]
  return {
    objetivo,
    posicion: [objetivo[0] + (desdeX / largo) * medidas.distancia, objetivo[1] + medidas.altura, objetivo[2] + (desdeZ / largo) * medidas.distancia],
  }
}

const distanciaMaxima = (aspecto) => {
  if (aspecto >= 1.1) return MAX_DISTANCIA
  // En vertical la isla es más ancha que la pantalla: se permite alejar lo justo para que quepa
  return Math.max(MAX_DISTANCIA, MEDIO_ANCHO_ISLA / (Math.tan(THREE.MathUtils.degToRad(FOV_NORMAL / 2)) * aspecto))
}

const hazFov = (camara, fov) => {
  if (camara.fov === fov) return
  camara.fov = fov
  camara.updateProjectionMatrix()
}

export function DirectorDeCamara() {
  const controles = useRef(null)
  const vuelo = useRef(null)
  const angulo = useRef(0.4)
  const camara = useThree((s) => s.camera)
  const aspecto = useThree((s) => s.viewport.aspect)
  const fase = useExperiencia((s) => s.fase)
  const destino = useExperiencia((s) => s.destino)
  const menuViaje = useExperiencia((s) => s.menuViaje)
  const zona = useExperiencia((s) => s.zona)
  const panel = useExperiencia((s) => s.panel)
  const vistaMirador = useExperiencia((s) => s.vistaMirador)
  const modo = useExperiencia((s) => s.modo)
  const escena = useThree((s) => s.scene)
  const seguia = useRef(null) // cómo seguía la cámara al explorador: null, 'fuera' o 'cueva' (para encuadrar al cambiar)
  const enMural = useRef(false) // la cámara se acercó a un mural: al cerrar la ficha vuelve al encuadre de la cueva

  // Límites y bloqueo según la fase: en cinemática no hay límites, explorando sí
  useEffect(() => {
    const c = controles.current
    if (!c) return
    const explorando = fase === 'explorando'
    // Dentro de la cueva se orbita alrededor del centro de la galería sin salir de ella: girando
    // se ven los murales del fondo y, hacia la entrada, la cascada cayendo tras la puerta
    const enCueva = explorando && zona === 'cueva'
    // Modo explorador: el objetivo es el personaje y lo mueve useFrame (sin límites de caja), dentro y
    // fuera de la cueva
    const seguir = explorando && modo === 'explorador' ? (enCueva ? 'cueva' : 'fuera') : null
    const suave = !useExperiencia.getState().ajustes.reducirMovimiento
    if (enCueva && enMural.current) {
      enMural.current = false
      c.setFocalOffset(0, 0, 0, suave)
      if (seguir) seguia.current = null // al cerrar la ficha, la cámara vuelve detrás del personaje
      else {
        // Antes de poner los límites de la galería: el objetivo vuelve a su centro y no se recorta de golpe
        const { posicion, objetivo } = LUGARES_POR_ID.cueva.camara
        c.setLookAt(...posicion, ...objetivo, suave)
      }
    }
    const medidas = seguir === 'cueva' ? SEGUIR_CUEVA : SEGUIR
    c.enabled = explorando && !menuViaje
    c.minDistance = seguir ? medidas.minDistancia : enCueva ? 1 : explorando ? MIN_DISTANCIA : 0
    c.maxDistance = seguir ? medidas.maxDistancia : enCueva ? DISTANCIA_CUEVA : explorando ? distanciaMaxima(aspecto) : Infinity
    c.maxPolarAngle = explorando ? MAX_POLAR : Math.PI
    c.minPolarAngle = enCueva ? MIN_POLAR_CUEVA : 0
    c.setBoundary(seguir ? null : enCueva ? LIMITES_CUEVA : explorando ? LIMITES : null)
    c.colliderMeshes = seguir === 'cueva' ? PAREDES_CUEVA.map((nombre) => escena.getObjectByName(nombre)).filter(Boolean) : []
    if (seguir && seguia.current && seguia.current !== seguir) {
      // Entra o sale de la cueva caminando: la cámara conserva su lado (si girara, "atrás" pasaría a
      // ser "adelante" y el personaje volvería a cruzar la boca) y solo ajusta la distancia
      c.dollyTo(medidas.distancia, suave)
    } else if (seguir && seguia.current !== seguir) {
      // Al empezar a caminar y al cerrar una ficha, la cámara se pone detrás del personaje. Si ya
      // estaba cerca y fuera, conserva el lado desde el que miraba
      const desde = c.getPosition(new THREE.Vector3())
      const lejos = desde.distanceTo(new THREE.Vector3(EXPLORADOR.x, EXPLORADOR.y, EXPLORADOR.z)) > SEGUIR.maxDistancia
      const detras = lejos || seguir === 'cueva'
      const atras = detras ? [-Math.sin(EXPLORADOR.giro), -Math.cos(EXPLORADOR.giro)] : [desde.x - EXPLORADOR.x, desde.z - EXPLORADOR.z]
      const { posicion, objetivo } = detrasDelExplorador(...atras, EXPLORADOR, medidas)
      c.setFocalOffset(0, 0, 0, false)
      c.setLookAt(...posicion, ...objetivo, suave)
    }
    // Mientras hay un panel abierto se sigue "siguiendo": al cerrarlo no se vuelve a encuadrar
    if (fase !== 'panel') seguia.current = seguir
  }, [fase, menuViaje, aspecto, zona, modo, escena])

  // Ficha de un proyecto abierta en la cueva (HU-22): la cámara se coloca de frente a su mural, desde
  // el centro de la galería. Con "Anterior" o "Siguiente" se desplaza al mural del otro proyecto
  useEffect(() => {
    const c = controles.current
    if (!c || fase !== 'panel' || zona !== 'cueva' || panel?.tipo !== 'proyecto' || vuelo.current) return
    const proyecto = PROYECTOS.find((p) => p.id === panel.id)
    if (!proyecto) return
    const { angulo } = proyecto.mural
    const suave = !useExperiencia.getState().ajustes.reducirMovimiento
    enMural.current = true
    // Desde cerca del centro de la galería: el mural destacado (2,8 m) cabe entero junto a la ficha
    const desde = puntoEnLaPared(angulo, 0.1, 1.8).posicion
    const mural = centroDelMural(angulo)
    c.setLookAt(...desde, ...mural, suave)
    // La ficha ocupa la derecha de la pantalla (440 px): la vista se corre para que el mural quede
    // centrado en la parte que sigue a la vista. En pantallas estrechas la ficha la cubre entera
    const ancho = window.innerWidth
    if (ancho > 640) {
      const distancia = Math.hypot(desde[0] - mural[0], desde[2] - mural[2])
      const medioAncho = distancia * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect
      c.setFocalOffset((Math.min(440, ancho) / ancho) * medioAncho, 0, 0, suave)
    }
  }, [fase, zona, panel, camara])

  // Mirador de la cima (HU-25): la cámara se abre a toda la isla. Al arrastrar se vuelve a explorar
  // y las etiquetas de los lugares desaparecen
  useEffect(() => {
    const c = controles.current
    if (!c || !vistaMirador) return undefined
    c.setLookAt(...VISTA_MIRADOR, CENTRO_ISLA.x, CENTRO_ISLA.y, CENTRO_ISLA.z, !useExperiencia.getState().ajustes.reducirMovimiento)
    const terminar = () => useExperiencia.getState().setVistaMirador(false)
    c.addEventListener('controlstart', terminar)
    return () => c.removeEventListener('controlstart', terminar)
  }, [vistaMirador])

  // Empieza un vuelo cuando el store pide ir a un destino
  useEffect(() => {
    const c = controles.current
    if (!c || !destino || (fase !== 'vuelo' && fase !== 'viajando')) return undefined

    const { llegar, ajustes, modo: modoActual } = useExperiencia.getState()
    const lugar = LUGARES_POR_ID[destino]
    // En el modo explorador el vuelo termina detrás del personaje, que aparece en la llegada del lugar
    // (en la cueva, dentro de la galería y con la cámara cerca)
    const seguir = modoActual === 'explorador' ? (destino === 'cueva' ? 'cueva' : 'fuera') : null
    const medidas = seguir === 'cueva' ? SEGUIR_CUEVA : SEGUIR
    const { posicion, objetivo } = seguir
      ? detrasDelExplorador(lugar.camara.posicion[0] - lugar.camara.objetivo[0], lugar.camara.posicion[2] - lugar.camara.objetivo[2], llegadaDe(destino), medidas)
      : encuadreDe(lugar, camara.aspect)
    seguia.current = seguir
    c.setFocalOffset(0, 0, 0, false) // por si venía de un mural
    enMural.current = false
    if (ajustes.reducirMovimiento) {
      c.setLookAt(...posicion, ...objetivo, false)
      hazFov(camara, FOV_NORMAL)
      llegar()
      return undefined
    }

    const desde = c.getPosition(new THREE.Vector3())
    const mirandoDesde = c.getTarget(new THREE.Vector3())
    const hasta = new THREE.Vector3(...posicion)
    // Punto de control elevado: la cámara sube y baja en arco (06 §12)
    const control = desde.clone().lerp(hasta, 0.5)
    control.y = Math.max(desde.y, hasta.y) + desde.distanceTo(hasta) * 0.25
    vuelo.current = {
      curva: new THREE.QuadraticBezierCurve3(desde, control, hasta),
      mirandoDesde,
      mirandoHasta: new THREE.Vector3(...objetivo),
      fovDesde: camara.fov,
      duracion: DURACION[fase],
      t: 0,
    }

    // Toda cinemática se puede saltar con Esc o con un clic (04 §6)
    const saltar = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (vuelo.current) vuelo.current.t = 1
    }
    window.addEventListener('keydown', saltar)
    window.addEventListener('pointerdown', saltar)
    return () => {
      window.removeEventListener('keydown', saltar)
      window.removeEventListener('pointerdown', saltar)
    }
  }, [destino, fase, camara])

  const punto = useRef(new THREE.Vector3())
  const mirada = useRef(new THREE.Vector3())
  const objetivoActual = useRef(new THREE.Vector3())

  useFrame((_, delta) => {
    const c = controles.current
    if (!c) return
    const { fase: faseActual, ajustes, panel, llegar } = useExperiencia.getState()
    const paso = Math.min(delta, 0.1)

    const conVistaAerea = faseActual === 'intro' || faseActual === 'cargando' || (faseActual === 'panel' && !vuelo.current && useExperiencia.getState().faseTrasPanel === 'intro')
    if (conVistaAerea) {
      if (!ajustes.reducirMovimiento && !panel) angulo.current += ORBITA.velocidad * paso
      hazFov(camara, FOV_INTRO)
      c.setLookAt(...dentroDeOrbita(angulo.current, camara.aspect), ...ORBITA.mirandoA, false)
      return
    }

    if (vuelo.current) {
      const v = vuelo.current
      v.t = Math.min(1, v.t + Math.min(delta, 0.25) / v.duracion) // tiempo real: un frame lento no alarga el vuelo
      const avance = suave(v.t)
      v.curva.getPoint(avance, punto.current)
      mirada.current.lerpVectors(v.mirandoDesde, v.mirandoHasta, avance)
      hazFov(camara, THREE.MathUtils.lerp(v.fovDesde, FOV_NORMAL, avance))
      c.setLookAt(punto.current.x, punto.current.y, punto.current.z, mirada.current.x, mirada.current.y, mirada.current.z, false)
      if (v.t === 1) {
        vuelo.current = null
        llegar()
      }
      return
    }

    // Modo explorador: el centro de giro va con el personaje (la cámara conserva su ángulo y distancia)
    const { modo: modoActual } = useExperiencia.getState()
    if (modoActual === 'explorador') {
      if (faseActual === 'explorando') {
        // Descanso junto al fuego (HU-31): sentado un rato, la cámara se aleja despacio hasta que se mueva
        if (CAMARA_EXPLORADOR.alejar && !ajustes.reducirMovimiento) {
          const distancia = c.getDistance?.() ?? 7.5
          if (distancia < c.maxDistance) c.dollyTo(Math.min(distancia + paso * 0.3, c.maxDistance), false)
        }
        c.moveTo(EXPLORADOR.x, EXPLORADOR.y + ALTURA_DE_LOS_OJOS, EXPLORADOR.z, !ajustes.reducirMovimiento)
      }
      return
    }

    // Al alejarse, el centro de giro se acerca al de la isla para que siga entera en el encuadre (HU-01)
    if (faseActual === 'explorando') {
      const lejos = THREE.MathUtils.smoothstep(c.distance, 28, MAX_DISTANCIA)
      if (lejos > 0) {
        c.getTarget(objetivoActual.current)
        objetivoActual.current.lerp(CENTRO_ISLA, lejos * Math.min(1, paso * 4))
        c.moveTo(objetivoActual.current.x, objetivoActual.current.y, objetivoActual.current.z, false)
      }
    }
  })

  return <CameraControls ref={controles} makeDefault smoothTime={0.15} />
}
