import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import { TEXTOS } from '../data/textos'
import { useIdioma } from '../store/idioma'
import { CasoProyecto } from './CasoProyecto'
import { Inicio } from './Inicio'
import { MenuClasico } from './MenuClasico'
import './clasico.css'

// Versión clásica (decisión D11): lee los mismos src/data. Rediseñada el 27-nov con la estética de la isla;
// la única pieza 3D (la isla en miniatura de la portada) es un chunk aparte que solo se pide con WebGL
// Tipografía Inter local (@fontsource, solo latín), sin CDN
export default function Clasico() {
  // Al cambiar de idioma se vuelve a dibujar todo con los textos nuevos (i18n/aplicar.js)
  const idioma = useIdioma((s) => s.idioma)
  const { pathname, hash } = useLocation()
  // Al abrir la ficha de un proyecto (o volver al inicio sin ancla) se empieza desde arriba
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return (
    <div className="clasico" key={idioma}>
      <a className="saltar" href="#contenido">{TEXTOS.clasico.saltar}</a>
      <MenuClasico />
      <main id="contenido" tabIndex={-1}>
        <Routes>
          <Route index element={<Inicio />} />
          <Route path="proyecto/:proyectoId" element={<CasoProyecto />} />
        </Routes>
      </main>
    </div>
  )
}
