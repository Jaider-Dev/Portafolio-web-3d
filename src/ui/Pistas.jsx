import { useEffect } from 'react'
import { LUGARES } from '../data/lugares'
import { useExperiencia } from '../store/useExperiencia'

// Pistas del diario sin tutorial (HU-34): si el visitante lleva 20 s sin moverse ni interactuar,
// fuera de un panel y del menú de viaje, el diario sugiere el siguiente lugar por descubrir.
// Caminar, viajar o abrir paneles reinicia la cuenta (registrarActividad en el store y el Caminante)
const SEGUNDOS_SIN_ACTIVIDAD = 20

export function PistasDiario() {
  useEffect(() => {
    const id = setInterval(() => {
      const estado = useExperiencia.getState()
      if (estado.fase !== 'explorando' || estado.panel || estado.menuViaje) return
      if (Date.now() - estado.ultimaActividad < SEGUNDOS_SIN_ACTIVIDAD * 1000) return
      estado.registrarActividad() // la pista reinicia la cuenta: no se repite cada 5 s
      const siguiente = LUGARES.find((l) => !estado.descubiertos.includes(l.id))
      // Junto a la poza sin entrar a la cueva, la pista es la de la escena (HU-34, E8)
      if (siguiente?.id === 'cueva' && estado.zona === 'rio') estado.notificar({ tipo: 'pistaPoza' })
      else if (siguiente) estado.notificar({ tipo: 'pista', nombre: siguiente.nombre, seccion: siguiente.seccion })
    }, 5000)
    return () => clearInterval(id)
  }, [])
  return null
}
