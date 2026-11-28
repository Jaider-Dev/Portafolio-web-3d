import { useEffect } from 'react'

// Aparición al hacer scroll en la versión clásica (27-nov-2026)
const reduceMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

// Los elementos con la clase "revelar" aparecen (suben y se aclaran) al entrar en pantalla. Sin
// IntersectionObserver o con "reducir movimiento" se muestran desde el principio
export function useRevelar(dependencia) {
  useEffect(() => {
    const elementos = [...document.querySelectorAll('.clasico .revelar:not(.visible)')]
    if (!('IntersectionObserver' in window) || reduceMovimiento()) {
      elementos.forEach((e) => e.classList.add('visible'))
      return undefined
    }
    const observador = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue
        entrada.target.classList.add('visible')
        observador.unobserve(entrada.target)
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
    elementos.forEach((e) => observador.observe(e))
    return () => observador.disconnect()
  }, [dependencia])
}

