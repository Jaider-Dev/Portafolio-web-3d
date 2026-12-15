import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

// Almacenamiento simulado antes de cargar el store, que lee lo guardado al importarse
const memoria = new Map([['isla', JSON.stringify({ descubiertos: ['rio'], ajustes: { sonido: true } })]])
globalThis.localStorage = {
  getItem: (clave) => memoria.get(clave) ?? null,
  setItem: (clave, valor) => memoria.set(clave, valor),
}

const { useExperiencia, TRANSICIONES } = await import('./useExperiencia.js')
const inicial = useExperiencia.getState()
const estado = () => useExperiencia.getState()
const en = (fase, extra = {}) => useExperiencia.setState({ fase, destino: null, panel: null, menuViaje: false, ...extra })

beforeEach(() => useExperiencia.setState(inicial, true))

test('recupera ajustes y lugares descubiertos de lo guardado', () => {
  assert.deepEqual(inicial.descubiertos, ['rio'])
  assert.equal(inicial.ajustes.sonido, true)
})

test('carga esencial completa: cargando → intro', () => {
  estado().setFase('intro')
  assert.equal(estado().fase, 'intro')
})

test('error de carga: cargando → fallback, y de ahí no se sale', () => {
  estado().setFase('fallback')
  assert.equal(estado().fase, 'fallback')
  estado().setFase('intro')
  assert.equal(estado().fase, 'fallback')
})

test('rechaza una transición que no está en la tabla', () => {
  estado().setFase('explorando')
  assert.equal(estado().fase, 'cargando')
  assert.ok(!TRANSICIONES.cargando.includes('explorando'))
})

test('"Comenzar": intro → vuelo → explorando en el campamento', () => {
  en('intro')
  estado().comenzar()
  assert.equal(estado().fase, 'vuelo')
  assert.equal(estado().destino, 'campamento')
  estado().llegar()
  assert.equal(estado().fase, 'explorando')
  assert.equal(estado().zona, 'campamento')
  assert.equal(estado().destino, null)
})

test('"Contacto" en la intro abre el panel sin vuelo y al cerrar vuelve a la intro', () => {
  en('intro')
  estado().abrirPanel({ tipo: 'contacto' })
  assert.equal(estado().fase, 'panel')
  assert.equal(estado().destino, null)
  estado().cerrarPanel()
  assert.equal(estado().fase, 'intro')
  assert.equal(estado().panel, null)
})

test('panel durante la exploración: al cerrar vuelve a explorando', () => {
  en('explorando')
  estado().abrirPanel({ tipo: 'sobre-mi' })
  assert.equal(estado().fase, 'panel')
  estado().cerrarPanel()
  assert.equal(estado().fase, 'explorando')
})

test('viajar: explorando → viajando → explorando, marca descubierto y notifica', () => {
  en('explorando', { descubiertos: [] })
  estado().viajar('campamento')
  assert.equal(estado().fase, 'viajando')
  estado().llegar()
  assert.equal(estado().fase, 'explorando')
  assert.equal(estado().zona, 'campamento')
  assert.deepEqual(estado().descubiertos, ['campamento'])
  assert.equal(estado().notificacion.nombre, 'Campamento base')
})

test('viajar al vado, al sendero o a la cima abre su sección al llegar', () => {
  for (const [id, tipo] of [['rio', 'habilidades'], ['sendero', 'trayectoria'], ['cima', 'vision']]) {
    en('explorando')
    estado().viajar(id)
    assert.deepEqual(estado().panel, { tipo })
    estado().llegar()
    assert.equal(estado().fase, 'panel')
    estado().cerrarPanel()
    assert.equal(estado().fase, 'explorando')
  }
})

test('los 5 destinos están disponibles desde el principio', () => {
  for (const id of ['campamento', 'rio', 'cueva', 'sendero', 'cima']) {
    en('explorando')
    estado().viajar(id)
    assert.equal(estado().destino, id)
  }
})

test('viajar con un panel y el menú abiertos los cierra antes de empezar', () => {
  en('panel', { panel: { tipo: 'sobre-mi' }, menuViaje: true })
  estado().viajar('cueva')
  assert.equal(estado().fase, 'viajando')
  assert.equal(estado().panel, null)
  assert.equal(estado().menuViaje, false)
})

test('un destino inexistente no cambia nada', () => {
  en('explorando')
  estado().viajar('atlantida')
  assert.equal(estado().fase, 'explorando')
  assert.equal(estado().destino, null)
})

test('un panel abierto durante un viaje sigue abierto al llegar', () => {
  en('viajando', { destino: 'cima' })
  estado().abrirPanel({ tipo: 'contacto' })
  assert.equal(estado().fase, 'viajando')
  estado().llegar()
  assert.equal(estado().fase, 'panel')
  estado().cerrarPanel()
  assert.equal(estado().fase, 'explorando')
})

test('el menú no se abre en la intro ni durante la carga', () => {
  en('intro')
  estado().alternarMenu()
  assert.equal(estado().menuViaje, false)
  en('explorando')
  estado().alternarMenu()
  assert.equal(estado().menuViaje, true)
})

test('guarda ajustes y descubiertos en el almacenamiento', () => {
  en('explorando', { descubiertos: [] })
  estado().descubrir('cima')
  estado().cambiarAjuste('reducirMovimiento', true)
  const guardado = JSON.parse(memoria.get('isla'))
  assert.deepEqual(guardado.descubiertos, ['cima'])
  assert.equal(guardado.ajustes.reducirMovimiento, true)
})

test('sin almacenamiento la experiencia sigue funcionando', () => {
  const { setItem } = globalThis.localStorage
  globalThis.localStorage.setItem = () => { throw new Error('bloqueado') }
  en('explorando', { descubiertos: [] })
  assert.doesNotThrow(() => estado().descubrir('rio'))
  assert.deepEqual(estado().descubiertos, ['rio'])
  globalThis.localStorage.setItem = setItem
})

test('reiniciar vuelve a la carga y conserva lo descubierto', () => {
  en('explorando', { descubiertos: ['cima'], panel: { tipo: 'contacto' } })
  estado().reiniciar()
  assert.equal(estado().fase, 'cargando')
  assert.equal(estado().panel, null)
  assert.deepEqual(estado().descubiertos, ['cima'])
})

test('calidad automática: el monitor baja un escalón cada vez y avisa (HU-17)', () => {
  useExperiencia.setState({ calidadAuto: 'alta', ajustes: { ...inicial.ajustes, calidad: 'auto' } })
  estado().bajarCalidadAuto()
  assert.equal(estado().calidadAuto, 'media')
  assert.deepEqual(estado().notificacion, { tipo: 'calidad', nivel: 'media' })
  estado().bajarCalidadAuto()
  estado().bajarCalidadAuto()
  assert.equal(estado().calidadAuto, 'baja')
})

test('calidad elegida a mano: el monitor no la cambia y la elección se guarda', () => {
  estado().cambiarAjuste('calidad', 'media')
  useExperiencia.setState({ calidadAuto: 'alta' })
  estado().bajarCalidadAuto()
  assert.equal(estado().calidadAuto, 'alta')
  assert.equal(JSON.parse(memoria.get('isla')).ajustes.calidad, 'media')
})

test('viajar con un panel: "Ver proyectos" llega a la cueva con la ficha abierta (HU-22, HU-26)', () => {
  en('intro')
  estado().viajar('cueva', { tipo: 'proyecto', id: 'sescol' })
  assert.equal(estado().fase, 'viajando')
  estado().llegar()
  assert.equal(estado().fase, 'panel')
  assert.equal(estado().zona, 'cueva')
  assert.deepEqual(estado().panel, { tipo: 'proyecto', id: 'sescol' })
})

test('abrirEn: en el mismo lugar abre el panel; desde otro, viaja con él', () => {
  en('explorando', { zona: 'campamento' })
  estado().abrirEn('campamento', { tipo: 'contacto' })
  assert.equal(estado().fase, 'panel')
  en('explorando', { zona: 'rio' })
  estado().abrirEn('cima', { tipo: 'vision' })
  assert.equal(estado().fase, 'viajando')
  assert.equal(estado().destino, 'cima')
})

test('marca de visitado y "Habilidades completas" al activar las cinco runas (HT-11, HU-20)', () => {
  useExperiencia.setState({ visitados: [], notificacion: null })
  for (const id of ['frontend', '3d', 'lenguajes', 'herramientas']) estado().marcarVisitado(`runa-${id}`)
  assert.equal(estado().notificacion, null)
  estado().marcarVisitado('runa-backend')
  assert.deepEqual(estado().notificacion, { tipo: 'habilidades' })
  estado().marcarVisitado('runa-backend') // repetir no duplica
  assert.equal(estado().visitados.length, 5)
})

test('modo explorador: se alterna explorando, se guarda y avisa de los controles', () => {
  estado().alternarModo()
  assert.equal(estado().modo, 'panoramico', 'en la carga no cambia')
  en('explorando')
  estado().alternarModo()
  assert.equal(estado().modo, 'explorador')
  assert.deepEqual(estado().notificacion, { tipo: 'explorador' })
  assert.equal(JSON.parse(memoria.get('isla')).modo, 'explorador')
  estado().alternarModo()
  assert.equal(estado().modo, 'panoramico')
})

test('"Salir de la cueva" viaja al sendero sin abrir su sección (UX-01, 3D-2)', () => {
  en('explorando', { zona: 'cueva' })
  estado().viajar('sendero', false)
  assert.equal(estado().panel, null)
  estado().llegar()
  assert.equal(estado().fase, 'explorando')
  assert.equal(estado().zona, 'sendero')
})

test('bitácora: el borde secreto cuenta como descubierto y completar los lugares avisa el cierre (HU-33)', () => {
  en('explorando', { descubiertos: ['campamento', 'rio', 'cueva', 'sendero'] })
  estado().descubrir('cima')
  assert.deepEqual(estado().notificacion, { tipo: 'recorrido' })
  estado().descubrir('borde')
  assert.ok(estado().descubiertos.includes('borde'))
  assert.equal(estado().notificacion.tipo, 'descubierto')
  assert.equal(estado().notificacion.seccion, 'Secreto')
  estado().descubrir('borde') // repetir no duplica ni reavisa
  assert.equal(estado().descubiertos.filter((d) => d === 'borde').length, 1)
})

test('pistas del diario: la actividad se registra al viajar, descubrir y caminar (HU-34)', () => {
  en('explorando', { ultimaActividad: 0 })
  estado().registrarActividad()
  assert.ok(estado().ultimaActividad >= 1_000_000_000_000, 'la actividad quedó registrada')
  useExperiencia.setState({ ultimaActividad: 0 })
  estado().descubrir('cueva')
  assert.ok(estado().ultimaActividad > 0, 'descubrir también cuenta como actividad')
  useExperiencia.setState({ ultimaActividad: 0 })
  estado().viajar('cueva')
  assert.ok(estado().ultimaActividad > 0, 'viajar también cuenta como actividad')
})

test('el hongo: recogerlo (agacharse) y al terminar arrancan 30 s de efecto; al vencer, normal', () => {
  en('explorando', { borracho: false, borrachoHasta: 0, recogiendo: false })
  estado().recogerHongo()
  assert.equal(estado().recogiendo, true)
  assert.equal(estado().borracho, false, 'el efecto aun no empieza: primero se agacha')
  estado().cancelarRecogida()
  assert.equal(estado().recogiendo, false)
  estado().recogerHongo()
  const antes = Date.now()
  estado().terminarRecogida()
  assert.equal(estado().recogiendo, false)
  assert.equal(estado().borracho, true)
  assert.ok(estado().borrachoHasta >= antes + 29_000 && estado().borrachoHasta <= Date.now() + 31_000, 'el temporizador es de 30 s')
  assert.deepEqual(estado().notificacion, { tipo: 'hongo' })
  assert.equal(estado().pasarEfectoHongo(), false, 'aun no vence: sigue borracho')
  useExperiencia.setState({ borrachoHasta: Date.now() - 1 })
  assert.equal(estado().pasarEfectoHongo(), true)
  assert.equal(estado().borracho, false, 'al vencer vuelve a caminar y correr normal')
  assert.deepEqual(estado().notificacion, { tipo: 'sobrio' })
  assert.equal(estado().pasarEfectoHongo(), false, 'el aviso de sobrio sale una sola vez')
})

test('la ficha abierta por enlace ofrece "Explorar la isla" hasta cerrarla (UX-01, H3)', () => {
  en('panel', { zona: 'cueva', panel: { tipo: 'proyecto', id: 'x' }, porEnlace: true, faseTrasPanel: 'explorando' })
  estado().cerrarPanel()
  assert.equal(estado().porEnlace, false)
  assert.equal(estado().fase, 'explorando')
})
