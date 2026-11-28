import { Link, useParams } from 'react-router-dom'
import { PROYECTOS } from '../data/proyectos'
import { TEXTOS } from '../data/textos'
import { useIdioma } from '../store/idioma'
import { RUTA_CLASICA } from '../utils/rutas'
import { hayWebGL } from '../utils/webgl'
import { Glifo } from './adornos'
import { useRevelar } from './useRevelar'
import { EnlaceClasico } from './EnlaceClasico'

const T = TEXTOS.clasico.caso
const VOLVER = `${RUTA_CLASICA}#proyectos`

// Ficha completa de un proyecto en la versión clásica (rediseñada el 27-nov): cabecera con su "mural",
// el caso en tarjetas y la navegación entre proyectos
export function CasoProyecto() {
  const { proyectoId } = useParams()
  const idioma = useIdioma((s) => s.idioma)
  useRevelar(`${idioma}-${proyectoId}`)
  const indice = PROYECTOS.findIndex((p) => p.id === proyectoId)
  const proyecto = PROYECTOS[indice]

  if (!proyecto) {
    return (
      <section className="clasico-seccion caso-vacio">
        <h1>{T.noEncontrado}</h1>
        <p><Link to={VOLVER}>{T.volver}</Link></p>
      </section>
    )
  }

  const anterior = PROYECTOS[indice - 1]
  const siguiente = PROYECTOS[indice + 1]
  const apartados = [[T.reto, proyecto.problema], [T.papel, proyecto.rol], [T.logro, proyecto.resultado]]

  return (
    <article className="caso" key={proyecto.id}>
      <header className="caso-cabecera" data-tono={indice % 4}>
        <Glifo indice={indice + 2} className="caso-glifo" />
        <p><Link to={VOLVER} className="caso-volver">← {T.volver}</Link></p>
        <h1>{proyecto.titulo}</h1>
        <p className="caso-resumen">{proyecto.resumen}</p>
        <ul className="pastillas pastillas-cristal" aria-label={T.tecnologias}>
          {proyecto.tecnologias.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </header>
      <div className="caso-apartados">
        {apartados.map(([titulo, texto], i) => (
          <section key={titulo} className="caso-apartado revelar" style={{ '--retraso': `${i * 80}ms` }}>
            <h2>{titulo}</h2>
            <p>{texto}</p>
          </section>
        ))}
      </div>
      <div className="acciones caso-enlaces">
        <EnlaceClasico etiqueta={T.codigo} url={proyecto.enlaces.codigo} />
        <EnlaceClasico etiqueta={T.demo} url={proyecto.enlaces.demo} />
        {hayWebGL() && <Link className="boton" to={`/proyecto/${proyecto.id}`}>{T.mural} <span aria-hidden="true">↗</span></Link>}
      </div>
      <nav className="clasico-paginacion" aria-label={TEXTOS.clasico.secciones.proyectos.titulo}>
        {anterior ? <Link to={`${RUTA_CLASICA}/proyecto/${anterior.id}`}>← {anterior.titulo}</Link> : <span />}
        {siguiente && <Link to={`${RUTA_CLASICA}/proyecto/${siguiente.id}`}>{siguiente.titulo} →</Link>}
      </nav>
    </article>
  )
}
