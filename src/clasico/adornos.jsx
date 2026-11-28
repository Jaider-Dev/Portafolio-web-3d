import { useRef } from 'react'
import { GLIFOS } from '../data/glifos'

// Piezas visuales de la versión clásica (27-nov-2026): glifos de las runas en SVG, aparición al hacer
// scroll e inclinación 3D de las tarjetas. Todo respeta "reducir movimiento" y no usa three

// Glifo de una runa del vado (05 §12) dibujado con los mismos trazos que en la isla
export function Glifo({ indice, className = '' }) {
  const trazos = GLIFOS[indice % GLIFOS.length]
  return (
    <svg className={`glifo ${className}`} viewBox="0 0 1 1" aria-hidden="true">
      {trazos.map((trazo, i) => (
        <polyline key={i} points={trazo.map(([x, y]) => `${x},${y}`).join(' ')} />
      ))}
    </svg>
  )
}

const reduceMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

// Tarjeta que se inclina en 3D hacia el puntero (perspectiva de CSS) y lleva un brillo que lo sigue.
// Solo con ratón: en pantallas táctiles y con "reducir movimiento" se queda plana
export function Inclinable({ as: Etiqueta = 'div', className = '', children, ...props }) {
  const ref = useRef()
  const mover = (e) => {
    if (e.pointerType !== 'mouse' || reduceMovimiento()) return
    const caja = ref.current.getBoundingClientRect()
    const x = (e.clientX - caja.left) / caja.width
    const y = (e.clientY - caja.top) / caja.height
    ref.current.style.setProperty('--giro-x', `${(0.5 - y) * 9}deg`)
    ref.current.style.setProperty('--giro-y', `${(x - 0.5) * 11}deg`)
    ref.current.style.setProperty('--brillo-x', `${x * 100}%`)
    ref.current.style.setProperty('--brillo-y', `${y * 100}%`)
  }
  const soltar = () => {
    ref.current.style.setProperty('--giro-x', '0deg')
    ref.current.style.setProperty('--giro-y', '0deg')
  }
  return (
    <Etiqueta ref={ref} className={`inclinable ${className}`} onPointerMove={mover} onPointerLeave={soltar} {...props}>
      {children}
    </Etiqueta>
  )
}

// Ilustración de la isla en SVG: lo que ve quien no tiene WebGL (y mientras carga la isla 3D)
export function IslaDibujada() {
  return (
    <svg className="isla-dibujada" viewBox="0 0 400 300" aria-hidden="true">
      <polygon points="70,140 330,140 300,170 250,250 200,290 150,245 95,175" fill="#847e6c" />
      <polygon points="150,245 200,290 200,180 95,175" fill="#2a2620" opacity="0.18" />
      <polygon points="60,128 340,128 330,148 70,148" fill="#839d30" />
      <polygon points="200,128 255,70 300,128" fill="#839d30" />
      <polygon points="255,70 300,128 270,128" fill="#3f5c2e" opacity="0.35" />
      <polygon points="120,128 135,96 150,128" fill="#e38531" />
      {[[90, 128], [175, 128], [320, 128], [230, 98]].map(([x, y]) => (
        <polygon key={x} points={`${x - 12},${y} ${x},${y - 38} ${x + 12},${y}`} fill="#3f5c2e" />
      ))}
      <rect x="180" y="132" width="10" height="120" fill="#afd7de" opacity="0.85" />
      <ellipse cx="80" cy="235" rx="40" ry="14" fill="#e5f4fa" />
      <ellipse cx="320" cy="260" rx="52" ry="16" fill="#e5f4fa" />
    </svg>
  )
}

// Relieve de montañas facetadas para el pie de los murales: cambia con la semilla de cada proyecto
export function Relieve({ semilla = 1 }) {
  const picos = (desfase, alto) => {
    const puntos = [[0, 100]]
    for (let i = 0; i <= 8; i++) {
      const y = 100 - alto * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + semilla * 2.3 + desfase)))
      puntos.push([i * 12.5, y])
    }
    puntos.push([100, 100])
    return puntos.map(([x, y]) => `${x},${y.toFixed(1)}`).join(' ')
  }
  return (
    <svg className="relieve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={picos(0.6, 80)} />
      <polygon points={picos(2.1, 48)} />
    </svg>
  )
}
