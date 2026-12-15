import {
  CONTORNO, ESTANQUE, MARGEN_ORILLA, alturaDelTerreno, dentroDeLaIsla, distanciaAlCauce, medioAnchoDelRio,
} from '../isla/terreno.js'
import { ANTESALA, GALERIA, PUERTA } from '../lugares/galeria.js'
import { LUGARES } from '../../data/lugares.js'
import { MUNDO } from '../../data/mundo.js'
import { alturaPuente, resolverObstaculos } from './colisiones.js'

// Modo explorador (HT-14 + HU-27…HU-30, sprint 4): el explorador camina sobre la superficie
// analítica del terreno (alturaDelTerreno, o el suelo llano de la cueva, o el tablero del puente).
// Rapier (Fisica.jsx) aporta los colliders de los obstáculos y los sensores dentro de ese mismo
// mundo; esta función sigue siendo la que decide dónde se puede pisar, porque el terreno tiene
// dos capas (la cima sobre la galería) y un único trimesh no puede representarlas a la vez.
// Se comprueba que no salga de la isla —salvo el labio de la cascada baja, por donde se cae al
// vacío (HU-30)—, que no trepe pendientes muy fuertes, que no se hunda en el agua (vadea el río
// al 60 % de velocidad) y que no atraviese tienda, árboles, menhires ni barandas (colisiones.js).
// El salto es una caída con gravedad: en el aire puede subirse a un escalón más bajo que sus pies.

// Velocidades de referencia de HU-27 (2,5 y 5 m/s), ajustadas a los clips de Mixamo medidos
// (Walking: zancada ~1,18 m/s; Treadmill Running: ~2,5 m/s): Explorador.jsx escala cada clip
// para que la cadencia case con estos valores y los pies no patinen
export const VELOCIDAD = { caminar: 2.4, correr: 5.2 } // m/s
export const PENDIENTE_MAXIMA = 1.6 // metros de subida por metro de avance (~58°): el sendero llega a 1,36; las paredes de roca (más de 5) frenan
export const SALTO = { velocidad: 5.6, gravedad: 18 } // ~0,87 m de alto y ~0,6 s en el aire
const NIVEL_DEL_AGUA = -0.35 // el río está a -0,3 m: el explorador queda apenas hundido, vadeando
const MARGEN = 0.94 // fracción del contorno: no se acerca al borde del acantilado…
export const LABIO_CASCADA_BAJA = [MUNDO.cascadaBaja[0], MUNDO.cascadaBaja[2]] // …salvo aquí: el único hueco del borde (HU-30)
export const SUELO_VACIO = -30 // bajo el contorno no hay isla: el explorador cae (red de seguridad a -10 m)
export const UMBRAL_CAIDA = -10
const PEGADO = 0.3 // metros: más cerca del suelo que esto, al bajar, se pega a él (no "vuela" en las cuestas)
export const ALTURA_DE_LOS_OJOS = 1.1 // a qué altura sobre los pies mira la cámara

// Joystick y botón de salto táctiles (ui/Joystick.jsx): adelante y lado entre -1 y 1
export const ENTRADA = { adelante: 0, lado: 0, saltar: false }

// --- Cueva (lugares/galeria.js) -------------------------------------------------------------------
// Se camina por el pasillo de la antesala, desde la boca, y por la galería, hasta un poco antes de la
// pared (su roca tiene un relieve de ±7 %). El suelo está a 0 m. Encima está la montaña: quien camina
// por la cima (a 16 m) no "cae" dentro, por eso cuenta la altura de los pies
const PASILLO = { medioAncho: PUERTA.ancho / 2 - 0.35, desde: -17.05, hasta: ANTESALA.z[1] - 0.6 }
const BORDE_GALERIA = 0.86
const TECHO_BAJO = 4 // por encima de esto, los pies están sobre la montaña, no dentro de la cueva

export function enLaCueva(x, z, y = 0) {
  if (y > TECHO_BAJO) return false
  if (Math.abs(x - PUERTA.x) < PASILLO.medioAncho && z < PASILLO.desde && z > PASILLO.hasta) return true
  const [cx, , cz] = GALERIA.centro
  const [rx, , rz] = GALERIA.radios
  return Math.hypot((x - cx) / rx, (z - cz) / rz) < BORDE_GALERIA
}

export function sueloEn(x, z, y = 0) {
  if (enLaCueva(x, z, y)) return 0
  const puente = alturaPuente(x, z)
  if (puente !== null) return puente
  if (!dentroDeLaIsla(x, z)) return SUELO_VACIO
  return Math.max(alturaDelTerreno(x, z), NIVEL_DEL_AGUA)
}

// ¿Está pisando agua (río, poza o estanque de la cima)? El explorador camina por el lecho, 0,4 m
// bajo la superficie, y avanza más lento (HU-29: sensor del cauce × 0,6 en 06 §9.2)
export function enElAgua(x, z, y = sueloEn(x, z)) {
  const lecho = alturaDelTerreno(x, z)
  if (Math.abs(y - lecho) > 0.8) return false
  if (distanciaAlCauce(x, z) < medioAnchoDelRio(z) + MARGEN_ORILLA && lecho < -0.5) return true
  const [px, , pz] = MUNDO.poza.centro
  if (Math.hypot(x - px, z - pz) < MUNDO.poza.radio && lecho < -0.5) return true
  return Math.hypot(x - ESTANQUE.centro[0], z - ESTANQUE.centro[2]) < ESTANQUE.radio
}

export const FACTOR_EN_AGUA = 0.6
export const factorVelocidad = (x, z, y) => (enElAgua(x, z, y) ? FACTOR_EN_AGUA : 1)

// Estado compartido del explorador: lo mueve Caminante.jsx y lo lee la cámara (sin pasar por React)
export const EXPLORADOR = { x: MUNDO.explorador[0], z: MUNDO.explorador[1], y: 0, giro: 0, vy: 0, enSuelo: true }

// Descanso junto al fuego (HU-31): segundos que el explorador lleva sentado sin moverse; la
// cámara se aleja sola a partir de ahí (la lee DirectorDeCamara, sin pasar por React)
export const CAMARA_EXPLORADOR = { alejar: 0 }
EXPLORADOR.y = sueloEn(EXPLORADOR.x, EXPLORADOR.z)
EXPLORADOR.giro = Math.atan2(MUNDO.fogata[0] - EXPLORADOR.x, MUNDO.fogata[2] - EXPLORADOR.z)

const dentro = (x, z) => dentroDeLaIsla(x / MARGEN, CONTORNO.centroZ + (z - CONTORNO.centroZ) / MARGEN)

// El muro del borde está a MARGEN del contorno en todo el perímetro, salvo el labio de la cascada
// baja (HU-30): allí el hueco deja llegar al borde verdadero; un paso más y el suelo es el vacío
const enElLabio = (x, z) => Math.hypot(x - LABIO_CASCADA_BAJA[0], z - LABIO_CASCADA_BAJA[1]) < 3.6
const puedeEstar = (x, z) => dentro(x, z) || enElLabio(x, z)

// Se puede ir a (x1, z1) si está en la isla y su suelo no queda más alto que los pies más lo que se
// sube en ese tramo. Al caminar, los pies están en el suelo: es el límite de pendiente. En el aire, los
// pies están más altos: así un salto sube a una roca o a un escalón. Hacia el vacío no hay suelo
// que trepar: el paso se permite y la caída la resuelve pasoVertical (y detecta Caminante)
const sePuede = (x0, z0, y, x1, z1) => {
  if (!puedeEstar(x1, z1)) return false
  const suelo = sueloEn(x1, z1, y)
  if (suelo === SUELO_VACIO) return true
  return suelo - y <= PENDIENTE_MAXIMA * Math.hypot(x1 - x0, z1 - z0)
}

// Siguiente posición al intentar desplazarse (dx, dz) con los pies a la altura `y`. Si el paso completo
// no se puede, prueba cada eje por separado: así el explorador se desliza junto a una pared. El destino
// se empuja fuera de los obstáculos (colisiones.js) antes de aceptar el paso
export function siguientePaso(x, z, dx, dz, y = sueloEn(x, z)) {
  const intentar = (x1, z1) => {
    const [rx, rz] = resolverObstaculos(x1, z1, y)
    return sePuede(x, z, y, rx, rz) ? [rx, rz] : null
  }
  return intentar(x + dx, z + dz) ?? (dx ? intentar(x + dx, z) : null) ?? (dz ? intentar(x, z + dz) : null) ?? [x, z]
}

// Movimiento vertical de un fotograma: salto, gravedad y apoyo en el suelo. Modifica `e` (y, vy, enSuelo)
export function pasoVertical(e, suelo, dt, saltar) {
  if (saltar && e.enSuelo) {
    e.vy = SALTO.velocidad
    e.enSuelo = false
  }
  if (e.enSuelo) {
    // Apoyado: sigue el suelo, salvo que de pronto quede muy por debajo (un borde): entonces cae
    if (e.y - suelo > PEGADO) e.enSuelo = false
    else {
      e.y = suelo
      e.vy = 0
      return e
    }
  }
  e.vy -= SALTO.gravedad * dt
  e.y += e.vy * dt
  if (e.y <= suelo) {
    e.y = suelo
    e.vy = 0
    e.enSuelo = true
  }
  return e
}

// Dónde aparece el explorador al viajar a un lugar: su punto de llegada. En la cueva, dentro de la
// galería, recién pasada la antesala y mirando al fondo
export const LLEGADA_CUEVA = [PUERTA.x, -20.4]
export function llegadaDe(id) {
  const lugar = LUGARES.find((l) => l.id === id)
  if (!lugar) return null
  const [x, z] = id === 'cueva' ? LLEGADA_CUEVA : [lugar.llegada[0], lugar.llegada[2]]
  return { x, z, y: sueloEn(x, z), vy: 0, enSuelo: true }
}

// El lugar en el que está el explorador al caminar: el de llegada más cercano a menos de `radio` metros.
// La cueva no cuenta: se está en ella al pisar su suelo (enLaCueva)
export function lugarCercano(x, z, radio = 9, y = sueloEn(x, z)) {
  let mejor = null
  let mejorDistancia = radio
  for (const { id, llegada } of LUGARES) {
    if (id === 'cueva') continue
    // También cuenta la altura: al pie de la colina la cima queda cerca en planta, pero 16 m más arriba
    const distancia = Math.hypot(llegada[0] - x, sueloEn(llegada[0], llegada[2], llegada[1]) - y, llegada[2] - z)
    if (distancia < mejorDistancia) {
      mejorDistancia = distancia
      mejor = id
    }
  }
  return mejor
}
