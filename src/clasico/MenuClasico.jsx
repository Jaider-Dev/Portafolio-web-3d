import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PERFIL } from '../data/perfil'
import { TEXTOS } from '../data/textos'
import { RUTA_CLASICA } from '../utils/rutas'
import { hayWebGL } from '../utils/webgl'
import { BotonHora } from '../ui/BotonHora'
import { BotonIdioma } from '../ui/BotonIdioma'

const T = TEXTOS.clasico
const SECCIONES = Object.keys(T.secciones)

// Iniciales del nombre para la marca del menú ("Jaider Bermúdez" → "JB")
const iniciales = PERFIL.nombre.split(' ').map((p) => p[0]).slice(0, 2).join('')

export function MenuClasico() {
  const { pathname } = useLocation()
  const barra = useRef()
  const [activa, setActiva] = useState(null)

  // Barra de progreso de lectura: se actualiza una vez por fotograma como mucho
  const pendiente = useRef(false)
  useEffect(() => {
    const medir = () => {
      pendiente.current = false
      const total = document.documentElement.scrollHeight - window.innerHeight
      barra.current?.style.setProperty('--progreso', total > 0 ? String(window.scrollY / total) : '0')
    }
    const alDesplazar = () => {
      if (pendiente.current) return
      pendiente.current = true
      requestAnimationFrame(medir)
    }
    medir()
    window.addEventListener('scroll', alDesplazar, { passive: true })
    return () => window.removeEventListener('scroll', alDesplazar)
  }, [pathname])

  // Sección que se está leyendo: la que cruza la franja central de la pantalla
  useEffect(() => {
    const secciones = SECCIONES.map((id) => document.getElementById(id)).filter(Boolean)
    if (!secciones.length || !('IntersectionObserver' in window)) return undefined
    // La portada también se observa: mientras se ve, ninguna sección queda marcada
    const portada = document.querySelector('.clasico-portada')
    if (portada) secciones.push(portada)
    const observador = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) if (entrada.isIntersecting) setActiva(entrada.target.id || null)
    }, { rootMargin: '-45% 0px -50% 0px' })
    secciones.forEach((s) => observador.observe(s))
    return () => observador.disconnect()
  }, [pathname])

  return (
    <header className="clasico-menu">
      <Link to={RUTA_CLASICA} className="marca" aria-label={`${iniciales} · ${PERFIL.nombre}`}>
        <span className="marca-iniciales" aria-hidden="true">{iniciales}</span>
        <span className="marca-nombre">{PERFIL.nombre}</span>
      </Link>
      <nav aria-label={T.navegacion}>
        <ul>
          {SECCIONES.map((id) => (
            <li key={id}>
              <Link to={`${RUTA_CLASICA}#${id}`} className={activa === id ? 'activa' : undefined} aria-current={activa === id ? 'location' : undefined}>
                {T.secciones[id].titulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="clasico-herramientas">
        <BotonIdioma />
        <BotonHora />
        {hayWebGL() ? (
          <div className="selector" role="group" aria-label={T.selector}>
            <span aria-current="page" aria-label={T.version2d}>2D</span>
            <Link to="/" aria-label={T.version3d}>3D</Link>
          </div>
        ) : <p className="selector-aviso">{T.sinWebgl}</p>}
      </div>
      <span ref={barra} className="progreso-lectura" aria-hidden="true" />
    </header>
  )
}
