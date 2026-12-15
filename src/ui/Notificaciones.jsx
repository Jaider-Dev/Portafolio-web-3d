import { useEffect } from 'react'
import { TEXTOS } from '../data/textos'
import { useExperiencia } from '../store/useExperiencia'

const SEGUNDOS_VISIBLE = 4

const tactil = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

const textoDe = (notificacion) => {
  if (notificacion.tipo === 'descubierto') return TEXTOS.notificacion.descubriste(notificacion.nombre, notificacion.seccion)
  if (notificacion.tipo === 'habilidades') return TEXTOS.notificacion.habilidades
  if (notificacion.tipo === 'mirarAtras') return TEXTOS.notificacion.mirarAtras
  if (notificacion.tipo === 'mirador') return TEXTOS.notificacion.mirador
  if (notificacion.tipo === 'cerezo') return notificacion.activo ? TEXTOS.notificacion.cerezo : TEXTOS.notificacion.cerezoFin
  if (notificacion.tipo === 'explorador') return tactil() ? TEXTOS.notificacion.exploradorTactil : TEXTOS.notificacion.explorador
  if (notificacion.tipo === 'calidad') return TEXTOS.notificacion.calidad(TEXTOS.ajustes.opciones[notificacion.nivel].titulo.toLowerCase())
  if (notificacion.tipo === 'recorrido') return TEXTOS.notificacion.recorrido
  if (notificacion.tipo === 'pista') return TEXTOS.notificacion.pista(notificacion.nombre, notificacion.seccion)
  if (notificacion.tipo === 'pistaPoza') return TEXTOS.notificacion.pistaPoza
  if (notificacion.tipo === 'hongo') return TEXTOS.notificacion.hongo
  if (notificacion.tipo === 'sobrio') return TEXTOS.notificacion.sobrio
  if (notificacion.tipo === 'caida') return TEXTOS.notificacion.caida
  return TEXTOS.notificacion.enlacePendiente(notificacion.destino)
}

export function Notificaciones() {
  const notificacion = useExperiencia((s) => s.notificacion)
  const notificar = useExperiencia((s) => s.notificar)
  // Con un panel abierto el aviso pasa a la izquierda: a la derecha tapaba la ficha (UX-01, H1)
  const conPanel = useExperiencia((s) => s.fase === 'panel')

  useEffect(() => {
    if (!notificacion) return undefined
    const temporizador = setTimeout(() => notificar(null), (notificacion.tipo === 'explorador' ? 8 : SEGUNDOS_VISIBLE) * 1000)
    return () => clearTimeout(temporizador)
  }, [notificacion, notificar])

  return (
    <div className={conPanel ? 'notificaciones notificaciones-izquierda' : 'notificaciones'} aria-live="polite">
      {notificacion && <p className="notificacion">{textoDe(notificacion)}</p>}
    </div>
  )
}
