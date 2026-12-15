import { alturaDelTerreno, SENDERO_DENSO } from '../isla/terreno.js'
import { LUGARES } from '../../data/lugares.js'
import { MUNDO } from '../../data/mundo.js'
import { TRAYECTORIA } from '../../data/trayectoria.js'

// Colisionadores del modo explorador (HT-14, sprint 4): círculos en planta con su altura base.
// Los usa el controlador del personaje (movimiento.js) y los mismos datos crean los colliders
// de Rapier en Fisica.jsx: una sola fuente para ambos mundos. Sin three, para poder probarlos.
//
// Un obstáculo solo frena si los pies están cerca de su base (2,2 m): dentro de la cueva el
// explorador no choca con los árboles que están sobre la montaña, ni al revés.

// Posiciones del bosque (Bosque.jsx las importa: los árboles visibles y los colliders coinciden)
export const POSICIONES_ARBOLES = [
  [-23, -6], [-21, -2], [-24, 2], [-22, 6], [-20, 12], [-24, 9], [-16, 15], [-13, 18], [-19, -8], [-25, -10],
  [-16, -12], [-11, -14], [-22, -14], [-14, -7], [-7, -8], [-6, -13],
  [12, 8], [16, 10], [20, 4], [22, -2], [18, 14], [10, 15], [14, 17], [24, 3],
  [-2, -26], [-8, -24], [3, -27], [15, -25], [20, -18], [22, -12],
]
// El árbol hito de la cima (02 · Mapa §7)
export const ARBOL_HITO = [14, -24]

// El puente (puente.glb: 7,14 m de largo en X, 1,6 m de ancho en Z, en MUNDO.puente): el tablero
// sube del nivel de las orillas al centro en parábola, y las barandas cierran los lados
export const PUENTE = { x: MUNDO.puente[0], z: MUNDO.puente[2], largo: 3.57, ancho: 0.8, alto: 0.85 }

export function alturaPuente(x, z) {
  const dx = Math.abs(x - PUENTE.x)
  const dz = Math.abs(z - PUENTE.z)
  if (dx > PUENTE.largo || dz > PUENTE.ancho) return null
  const t = dx / PUENTE.largo
  return 0.1 + (PUENTE.alto - 0.1) * (1 - t * t)
}

// Mojones del sendero (los mismos de lugares/Mojones.jsx: fracción del recorrido y lado)
const FRACCIONES_MOJONES = [0.12, 0.34, 0.56, 0.78, 0.92]
const APARTE_MOJON = 1.3
function posicionMojon(fraccion, lado) {
  const n = SENDERO_DENSO.length
  const i = Math.min(n - 2, Math.floor(fraccion * (n - 1)))
  const [x0, z0] = SENDERO_DENSO[i]
  const [x1, z1] = SENDERO_DENSO[i + 1]
  const largo = Math.hypot(x1 - x0, z1 - z0) || 1
  return [x0 - ((z1 - z0) / largo) * APARTE_MOJON * lado, z0 + ((x1 - x0) / largo) * APARTE_MOJON * lado]
}

// El hongo comestible del claro (lugares/Hongo.jsx): se puede rodear pero no atravesar
export const HONGO = { x: -8.4, z: 6.2 }

export const OBSTACULOS = [
  // Tienda (tienda.glb: 3,6 × 5,2 m en MUNDO.tienda) y piezas del campamento
  { x: -17, z: 0, r: 1.9 }, { x: -17, z: 2.2, r: 1.7 },
  { x: MUNDO.fogata[0], z: MUNDO.fogata[2], r: 1.95 }, // anillo de troncos (radio 1,8 m)
  { x: MUNDO.mochila[0], z: MUNDO.mochila[2], r: 0.45 },
  { x: MUNDO.poste[0], z: MUNDO.poste[2], r: 0.4 },
  { x: MUNDO.letrero[0], z: MUNDO.letrero[2], r: 0.5 },
  { x: HONGO.x, z: HONGO.z, r: 0.35 },
  // Menhires de cada lugar
  ...LUGARES.map((l) => ({ x: l.menhir[0], z: l.menhir[2], r: 0.65 })),
  // Mojones de la trayectoria
  ...TRAYECTORIA.map((_, i) => {
    const [x, z] = posicionMojon(FRACCIONES_MOJONES[i] ?? 0.95, i % 2 ? -1 : 1)
    return { x, z, r: 0.55 }
  }),
  // Troncos de los árboles del bosque y del hito de la cima
  ...POSICIONES_ARBOLES.map(([x, z]) => ({ x, z, r: 0.5 })),
  { x: ARBOL_HITO[0], z: ARBOL_HITO[1], r: 0.6 },
  // Barandas del puente: dos filas de postes a ambos lados del tablero
  ...[-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2].flatMap((dx) => [
    { x: PUENTE.x + dx, z: PUENTE.z - PUENTE.ancho, r: 0.3, y: alturaPuente(PUENTE.x + dx, PUENTE.z) },
    { x: PUENTE.x + dx, z: PUENTE.z + PUENTE.ancho, r: 0.3, y: alturaPuente(PUENTE.x + dx, PUENTE.z) },
  ]),
].map((o) => ({ ...o, y: o.y ?? alturaDelTerreno(o.x, o.z) }))

export const RADIO_PERSONAJE = 0.35 // cápsula de ≈0,3 m de radio (HU-27)
const ALCANCE_VERTICAL = 2.2 // metros sobre la base: fuera de ese rango el obstáculo no frena

// Empuja una posición fuera de todos los círculos que la invaden (deslizándose por el borde)
export function resolverObstaculos(x, z, y = 0) {
  let px = x
  let pz = z
  for (const o of OBSTACULOS) {
    if (Math.abs(y - o.y) > ALCANCE_VERTICAL) continue
    const dx = px - o.x
    const dz = pz - o.z
    const minimo = o.r + RADIO_PERSONAJE
    const distancia = Math.hypot(dx, dz)
    if (distancia >= minimo || distancia === 0) continue
    px = o.x + (dx / distancia) * minimo
    pz = o.z + (dz / distancia) * minimo
  }
  return [px, pz]
}
