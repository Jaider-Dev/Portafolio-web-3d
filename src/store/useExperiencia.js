import { create } from 'zustand'
import { HABILIDADES } from '../data/habilidades.js'
import { LUGARES_POR_ID } from '../data/lugares.js'
import { nivelInferior, nivelInicial } from '../utils/calidad.js'

const CLAVE = 'isla'

const leerGuardado = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}')
  } catch {
    return {}
  }
}

const prefiereReducirMovimiento = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

// Máquina de estados de 04 · Flujo §3
export const TRANSICIONES = {
  cargando: ['intro', 'fallback'],
  intro: ['vuelo', 'viajando', 'panel'],
  vuelo: ['explorando', 'viajando'],
  explorando: ['viajando', 'panel'],
  panel: ['explorando', 'intro', 'viajando'],
  viajando: ['explorando', 'panel', 'viajando'],
  fallback: [],
}

const puedePasar = (desde, hacia) => TRANSICIONES[desde]?.includes(hacia) ?? false
const enMovimiento = (fase) => fase === 'vuelo' || fase === 'viajando'

const guardado = leerGuardado()
const TOTAL_RUNAS = HABILIDADES.length

// Al viajar a estos lugares se abre su sección (17-nov): el vado muestra las habilidades, el sendero la
// trayectoria y la cima la visión. El campamento tiene "Sobre mí" en el HUD y la cueva, sus murales
export const PANEL_DE_LUGAR = { rio: 'habilidades', sendero: 'trayectoria', cima: 'vision' }

// Lugares que no son destino de viaje pero cuentan para el progreso (HU-33: los 6 con contenido).
// 'borde' es el labio de la cascada baja, secreto de HU-30: se descubre cayendo
export const LUGARES_ESPECIALES = { borde: { nombre: 'Borde de la cascada baja', seccion: 'Secreto' } }
export const TOTAL_LUGARES = Object.keys(LUGARES_POR_ID).length + Object.keys(LUGARES_ESPECIALES).length

// El hongo del claro (extra lúdico del 15-dic): primero se agacha a recogerlo (gesto Lifting,
// ~2,2 s) y al terminar arrancan 30 s de caminata de borracho (sin correr); al pasar el tiempo,
// se vuelve a caminar y correr normal y el hongo rebrota
export const DURACION_HONGO_MS = 30_000
export const DURACION_AGARRAR_S = 2.2

export const useExperiencia = create((set, get) => ({
  fase: 'cargando', // 'cargando' | 'intro' | 'vuelo' | 'explorando' | 'panel' | 'viajando' | 'fallback'
  faseTrasPanel: 'explorando',
  // 'panoramico' (cámara libre) o 'explorador' (se camina con el personaje). El explorador básico se
  // adelantó el 19-nov: camina sin física; las colisiones y animaciones llegan en el sprint 4
  modo: guardado.modo === 'explorador' ? 'explorador' : 'panoramico',
  cercano: null, // modo explorador: id del interactivo al alcance de la tecla E
  zona: 'campamento',
  destino: null,
  panel: null, // { tipo: 'sobre-mi' | 'contacto' | 'ajustes' | 'proyecto' | 'habilidades' | 'trayectoria' | 'vision' }
  menuViaje: false,
  notificacion: null,
  descubiertos: guardado.descubiertos ?? [],
  // Objetos interactivos ya abiertos (HT-11): muestran una marca sutil de visitado. Las runas del vado
  // se guardan como 'runa-<id>' y al activar las cinco se avisa "Habilidades completas" (HU-20)
  visitados: guardado.visitados ?? [],
  ultimaActividad: Date.now(), // última acción del visitante: de aquí salen las pistas del diario (HU-34)
  borracho: false, // efecto del hongo comido: camina tambaleándose y no puede correr (30 s)
  borrachoHasta: 0,
  recogiendo: false, // gesto de agacharse a recoger el hongo, antes de que empiece el efecto
  porEnlace: false, // se llegó con /proyecto/<id>: la ficha ofrece "Explorar la isla" (HU-26)
  vistaMirador: false, // la cámara está en la vista panorámica del mirador de la cima (HU-25)
  // cerezo: modo secreto de Ajustes (27-nov, pedido del autor): las copas de los árboles en flor
  ajustes: { sonido: false, calidad: 'auto', reducirMovimiento: prefiereReducirMovimiento(), cerezo: false, ...guardado.ajustes },
  // Nivel que decide el monitor de rendimiento cuando la calidad es "auto" (HU-17). No se guarda:
  // cada visita vuelve a empezar según el dispositivo
  calidadAuto: nivelInicial(),

  setFase: (fase) => {
    if (puedePasar(get().fase, fase)) set({ fase })
  },
  // Al volver de la versión clásica la escena se monta de nuevo: se conserva solo lo guardado
  reiniciar: () => set({ fase: 'cargando', destino: null, panel: null, menuViaje: false, notificacion: null, vistaMirador: false }),
  comenzar: () => {
    if (get().fase === 'intro') set({ fase: 'vuelo', destino: 'campamento' })
  },
  registrarActividad: () => set({ ultimaActividad: Date.now() }),
  // Recoger el hongo: empieza el gesto de agacharse; el efecto arranca al terminarlo
  recogerHongo: () => {
    if (get().recogiendo || get().borracho) return
    set({ recogiendo: true })
    get().registrarActividad()
  },
  cancelarRecogida: () => {
    if (get().recogiendo) set({ recogiendo: false })
  },
  // Al terminar de recogerlo: se lo come y arrancan los 30 s de borrachera, con su aviso
  terminarRecogida: () => {
    if (!get().recogiendo) return
    set({ recogiendo: false, borracho: true, borrachoHasta: Date.now() + DURACION_HONGO_MS, notificacion: { tipo: 'hongo' } })
  },
  // Al vencer el temporizador (lo vigila el Caminante cada fotograma): se acabó el efecto.
  // Devuelve si había efecto para que el aviso de "sobrio" solo salga una vez
  pasarEfectoHongo: () => {
    if (!get().borracho || Date.now() < get().borrachoHasta) return false
    set({ borracho: false, borrachoHasta: 0, notificacion: { tipo: 'sobrio' } })
    return true
  },
  abrirPanel: (panel) => {
    get().registrarActividad()
    const { fase } = get()
    if (enMovimiento(fase)) return set({ panel, menuViaje: false }) // el viaje sigue y al llegar queda abierto
    if (fase === 'intro' || fase === 'explorando') return set({ panel, menuViaje: false, fase: 'panel', faseTrasPanel: fase })
    if (fase === 'panel') return set({ panel, menuViaje: false })
    return undefined
  },
  cerrarPanel: () => {
    const { fase, faseTrasPanel } = get()
    if (fase === 'panel') set({ panel: null, fase: faseTrasPanel, porEnlace: false })
    else set({ panel: null, porEnlace: false })
  },
  // `panel` permite llegar con otro panel abierto (o con `false`, sin ninguno: "Salir de la cueva"): "Ver proyectos" y /proyecto/<id> llegan a la cueva con
  // la ficha de un proyecto (HU-22, HU-26)
  viajar: (destino, panel) => {
    if (!LUGARES_POR_ID[destino]) return
    get().registrarActividad()
    if (!puedePasar(get().fase, 'viajando')) return
    const seccion = PANEL_DE_LUGAR[destino]
    // El panel de la sección viaja abierto: al llegar ya está a la vista (como uno abierto durante el viaje)
    const abierto = panel === false ? null : panel ?? (seccion ? { tipo: seccion } : null)
    set({ destino, panel: abierto, menuViaje: false, fase: 'viajando', vistaMirador: false })
  },
  // Abre un panel en su lugar: si la cámara ya está allí, solo lo abre; si no, viaja con él abierto
  // (la fogata, la mochila y los menhires encuadran su lugar antes de mostrar el contenido, HU-19)
  abrirEn: (lugar, panel) => {
    const { zona, fase } = get()
    if (zona === lugar && !enMovimiento(fase)) get().abrirPanel(panel)
    else get().viajar(lugar, panel)
  },
  llegar: () => {
    const { destino, panel, fase } = get()
    if (!destino || !enMovimiento(fase)) return
    set({ zona: destino, destino: null, fase: panel ? 'panel' : 'explorando', faseTrasPanel: 'explorando' })
    get().descubrir(destino)
  },
  descubrir: (id) => {
    const { descubiertos } = get()
    if (descubiertos.includes(id)) return
    const info = LUGARES_POR_ID[id] ?? LUGARES_ESPECIALES[id]
    if (!info) return
    const nuevos = [...descubiertos, id]
    const { nombre, seccion } = info
    // Al completar los cinco lugares de viaje, el aviso de cierre sustituye al de descubrimiento
    // (el borde es un secreto aparte: suma al progreso pero no cierra el recorrido)
    const completo = !Object.keys(LUGARES_POR_ID).every((lugar) => descubiertos.includes(lugar))
      && Object.keys(LUGARES_POR_ID).every((lugar) => nuevos.includes(lugar))
    set({
      descubiertos: nuevos,
      notificacion: completo ? { tipo: 'recorrido' } : { tipo: 'descubierto', nombre, seccion },
    })
    get().registrarActividad()
    get().guardar()
  },
  entrarZona: (zona) => set({ zona }),
  marcarVisitado: (id) => {
    get().registrarActividad()
    const { visitados } = get()
    if (visitados.includes(id)) return
    const nuevos = [...visitados, id]
    set({ visitados: nuevos })
    const esRuna = (v) => v.startsWith('runa-')
    if (esRuna(id) && nuevos.filter(esRuna).length === TOTAL_RUNAS) set({ notificacion: { tipo: 'habilidades' } })
    get().guardar()
  },
  setVistaMirador: (vistaMirador) => set({ vistaMirador }),
  alternarModo: () => {
    get().registrarActividad()
    const { fase, modo } = get()
    if (fase !== 'explorando' && fase !== 'panel') return
    const nuevo = modo === 'explorador' ? 'panoramico' : 'explorador'
    set({ modo: nuevo, cercano: null, vistaMirador: false, notificacion: nuevo === 'explorador' ? { tipo: 'explorador' } : null })
    get().guardar()
  },
  setCercano: (cercano) => {
    if (get().cercano !== cercano) set({ cercano })
  },
  alternarMenu: (abierto = !get().menuViaje) => {
    const { fase } = get()
    if (fase === 'explorando' || fase === 'panel' || fase === 'viajando') set({ menuViaje: abierto })
  },
  notificar: (notificacion) => set({ notificacion }),
  // El monitor detectó FPS bajos de forma sostenida: un escalón menos, solo en automática
  bajarCalidadAuto: () => {
    const { ajustes, calidadAuto } = get()
    const siguiente = nivelInferior(calidadAuto)
    if (ajustes.calidad !== 'auto' || siguiente === calidadAuto) return
    set({ calidadAuto: siguiente, notificacion: { tipo: 'calidad', nivel: siguiente } })
  },
  cambiarAjuste: (clave, valor) => {
    set((s) => ({ ajustes: { ...s.ajustes, [clave]: valor } }))
    get().guardar()
  },
  guardar: () => {
    const { modo, descubiertos, visitados, ajustes } = get()
    try {
      localStorage.setItem(CLAVE, JSON.stringify({ modo, descubiertos, visitados, ajustes }))
    } catch {
      // sin almacenamiento la experiencia funciona igual y empieza desde cero
    }
  },
}))
