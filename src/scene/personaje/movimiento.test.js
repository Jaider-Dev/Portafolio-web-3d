import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SENDERO_DENSO, alturaDelTerreno } from '../isla/terreno.js'
import { GALERIA } from '../lugares/galeria.js'
import { SALTO, SUELO_VACIO, enElAgua, enLaCueva, factorVelocidad, llegadaDe, lugarCercano, pasoVertical, siguientePaso, sueloEn } from './movimiento.js'

// Camina hacia un punto a pasos de 10 cm, como lo haría el explorador fotograma a fotograma
const caminarHacia = (desde, hacia, pasos = 4000) => {
  let [x, z] = desde
  for (let i = 0; i < pasos; i++) {
    const dx = hacia[0] - x
    const dz = hacia[1] - z
    const largo = Math.hypot(dx, dz)
    if (largo < 0.15) break
    ;[x, z] = siguientePaso(x, z, (dx / largo) * 0.1, (dz / largo) * 0.1)
  }
  return [x, z]
}

test('movimiento: por el sendero se sube del pie de la colina a la cima (modo explorador)', () => {
  let posicion = SENDERO_DENSO[0]
  for (const punto of SENDERO_DENSO.filter((_, i) => i % 8 === 0).concat([SENDERO_DENSO.at(-1)])) {
    posicion = caminarHacia(posicion, punto)
  }
  const final = SENDERO_DENSO.at(-1)
  // El menhir de la cima está al final del sendero: el explorador se detiene a su lado, no encima
  assert.ok(Math.hypot(posicion[0] - final[0], posicion[1] - final[1]) < 1.2, `se quedó en ${posicion}`)
  assert.ok(alturaDelTerreno(...posicion) > 10, 'llegó arriba')
})

test('movimiento: no sale de la isla ni trepa la pared de roca junto a la cueva', () => {
  const [x] = caminarHacia([-11, 4], [-60, 4])
  assert.ok(x > -28, `se acercó demasiado al borde: x = ${x}`)
  const [, zPared] = caminarHacia([8, -15], [8, -25])
  assert.ok(zPared > -18.5, `trepó la pared: z = ${zPared}`)
})

test('movimiento: se entra caminando a la cueva por su boca y se llega al fondo de la galería', () => {
  const fondo = [GALERIA.centro[0], GALERIA.centro[2] - 3.5]
  const [x, z] = caminarHacia(caminarHacia([4, -12], [4, -20]), fondo)
  assert.ok(Math.hypot(x - fondo[0], z - fondo[1]) < 0.2, `se quedó en ${x}, ${z}`)
  assert.ok(enLaCueva(x, z) && sueloEn(x, z) === 0)
  // Y no atraviesa la pared de la galería
  const [xPared] = caminarHacia([4, -24.3], [14, -24.3])
  assert.ok(xPared < 4 + GALERIA.radios[0], `atravesó la pared: x = ${xPared}`)
})

test('movimiento: quien camina por la cima no cae dentro de la cueva', () => {
  assert.ok(!enLaCueva(4, -24, 16))
  assert.ok(sueloEn(4, -24, 16) > 10)
})

test('movimiento: el salto sube ~0,87 m, cae con gravedad y aterriza; ante un desnivel cae', () => {
  const e = { y: 0, vy: 0, enSuelo: true }
  let maximo = 0
  pasoVertical(e, 0, 1 / 60, true)
  for (let i = 0; i < 120 && !e.enSuelo; i++) {
    pasoVertical(e, 0, 1 / 60, false)
    maximo = Math.max(maximo, e.y)
  }
  assert.ok(e.enSuelo && e.y === 0)
  assert.ok(Math.abs(maximo - SALTO.velocidad ** 2 / (2 * SALTO.gravedad)) < 0.1, `subió ${maximo}`)
  // En una cuesta suave sigue pegado al suelo; ante un desnivel de 2 m cae (no baja de golpe)
  pasoVertical(e, -0.1, 1 / 60, false)
  assert.equal(e.y, -0.1)
  pasoVertical(e, -2.1, 1 / 60, false)
  assert.ok(!e.enSuelo && e.y > -2.1)
})

test('movimiento: saltando se sube a una roca que caminando no se puede', () => {
  // La pared junto a la boca de la cueva: con los pies en el suelo no se pasa; con los pies más
  // altos que la roca, sí
  const [x, z] = caminarHacia([6.5, -15], [6.5, -25])
  assert.deepEqual(siguientePaso(x, z, 0, -0.1), [x, z], 'caminando se queda al pie de la pared')
  assert.deepEqual(siguientePaso(x, z, 0, -0.1, 30), [x, z - 0.1], 'con los pies a 30 m pasa por encima')
})

test('movimiento: los obstáculos frenan al explorador (tienda y troncos resuelven con Rapier, HT-14)', () => {
  // La tienda está en (-17, 1): caminando hacia ella desde el este se queda a su pared
  const [xTienda] = caminarHacia([-10, 1], [-17, 1])
  assert.ok(xTienda > -19.5 && xTienda < -13, `atravesó la tienda: x = ${xTienda}`)
  // El anillo de la fogata tiene radio 1,8 m: desde la llegada no se puede pisar el fuego
  const [xFuego, zFuego] = caminarHacia([-11, 4], [-13, 5])
  assert.ok(Math.hypot(xFuego + 13, zFuego - 5) > 1.9, `pisó la fogata en ${xFuego}, ${zFuego}`)
  // El hongo comestible del claro también frena (se rodea, no se atraviesa)
  const [xHongo] = caminarHacia([-5, 6.2], [-8.4, 6.2])
  assert.ok(xHongo > -9.4 && xHongo < -7.4, `atravesó el hongo: x = ${xHongo}`)
  // Dentro de la cueva no frenan los árboles de encima de la montaña (otra capa)
  const [xCueva] = caminarHacia([0, -24], [3, -27])
  assert.ok(Math.hypot(xCueva - 3) < 1.5 || xCueva > 0, `se quedó trabado en la galería: x = ${xCueva}`)
})

test('movimiento: el río vadea — en el agua la velocidad baja al 60 % (HU-29)', () => {
  assert.ok(enElAgua(-1.5, 8), 'el centro del vado es agua')
  assert.equal(factorVelocidad(-1.5, 8, sueloEn(-1.5, 8)), 0.6)
  assert.ok(!enElAgua(-11, 4, sueloEn(-11, 4)), 'el campamento no es agua')
  // Cruzar el río por el vado caminando sí se puede, de orilla a orilla
  const [, zCruce] = caminarHacia([-6, 8], [3.5, 8])
  assert.ok(zCruce > 6 && zCruce < 10, `no cruzó el vado: z = ${zCruce}`)
})

test('movimiento: el puente se camina por el tablero, de orilla a orilla', () => {
  const [xPuente, zPuente] = caminarHacia([-5.5, 2], [5.5, 2])
  assert.ok(xPuente > 4.5, `no cruzó el puente: x = ${xPuente}`)
  assert.ok(Math.abs(zPuente - 2) < 0.6, `se salió del tablero: z = ${zPuente}`)
  assert.ok(sueloEn(0, 2, 0) > 0.7, 'el centro del tablero está sobre el agua')
})

test('movimiento: por el labio de la cascada baja se llega al borde y fuera hay vacío (HU-30)', () => {
  // El borde verdadero en x=-4 está en z ≈ 23,3 (contorno): el labio deja acercarse hasta allí…
  const [, zLabio] = caminarHacia([-4, 18], [-4, 26])
  assert.ok(zLabio > 22, `el muro del labio frenó antes del borde: z = ${zLabio}`)
  assert.equal(sueloEn(-4, 27), SUELO_VACIO, 'fuera del contorno no hay suelo: se cae')
  // …pero el resto del perímetro sigue cerrado mucho antes del borde
  const [xOeste] = caminarHacia([-11, 4], [-60, 4])
  assert.ok(xOeste > -28, `se salió por el oeste: x = ${xOeste}`)
  // Cayendo: la gravedad lo lleva bajo el umbral de reaparición
  const e = { y: sueloEn(-4, 22.5), vy: 0, enSuelo: true }
  pasoVertical(e, SUELO_VACIO, 1 / 60, false)
  for (let i = 0; i < 600 && e.y > -10; i++) pasoVertical(e, SUELO_VACIO, 1 / 60, false)
  assert.ok(e.y < -10, 'no llegó a caer al vacío')
})

test('movimiento: llegadas y lugar cercano', () => {
  const cueva = llegadaDe('cueva')
  assert.ok(enLaCueva(cueva.x, cueva.z) && cueva.y === 0, 'la llegada a la cueva está dentro de la galería')
  assert.equal(llegadaDe('nada'), null)
  assert.equal(lugarCercano(-11, 4), 'campamento')
  assert.equal(lugarCercano(4, -16), null)
})
