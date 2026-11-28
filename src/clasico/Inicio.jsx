import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ENLACES } from '../data/enlaces'
import { HABILIDADES } from '../data/habilidades'
import { PERFIL, VISION } from '../data/perfil'
import { PROYECTOS } from '../data/proyectos'
import { TEXTOS } from '../data/textos'
import { TRAYECTORIA } from '../data/trayectoria'
import { useIdioma } from '../store/idioma'
import { EnlaceClasico } from './EnlaceClasico'
import { Glifo, Inclinable, IslaDibujada, Relieve } from './adornos'
import { useRevelar } from './useRevelar'
import { RUTA_CLASICA, rutaIslaDe } from '../utils/rutas'
import { hayWebGL } from '../utils/webgl'

const T = TEXTOS.clasico

// La isla 3D en miniatura es un chunk aparte (con three): solo se pide si el navegador tiene WebGL.
// Sin WebGL, la versión clásica sigue sin descargar three (D11) y se ve la ilustración en SVG
const IslaMiniatura = lazy(() => import('./IslaMiniatura'))

function Seccion({ id, numero, children, className = '' }) {
  const { titulo, lugar } = T.secciones[id]
  return (
    <section id={id} className={`clasico-seccion ${className}`} aria-labelledby={`${id}-titulo`}>
      <header className="seccion-cabecera revelar">
        <span className="seccion-numero" aria-hidden="true">{String(numero).padStart(2, '0')}</span>
        <p className="seccion-lugar">{lugar}</p>
        <h2 id={`${id}-titulo`}>{titulo}</h2>
      </header>
      {children}
      {hayWebGL() && <p className="ver-en-isla"><Link to={rutaIslaDe(id)}>{T.verEnIsla} <span aria-hidden="true">→</span></Link></p>}
    </section>
  )
}

function Portada() {
  const [conWebGL] = useState(hayWebGL)
  return (
    <section className="clasico-portada" aria-labelledby="clasico-nombre">
      <div className="portada-cielo" aria-hidden="true" />
      <div className="portada-texto">
        <p className="portada-saludo">{T.saludo}</p>
        <h1 id="clasico-nombre">{PERFIL.nombre}</h1>
        <p className="portada-rol">{PERFIL.rol}</p>
        <p className="portada-resumen">{PERFIL.datos[0]} · {PERFIL.datos[1]}</p>
        <div className="acciones">
          <Link className="boton boton-principal" to={`${RUTA_CLASICA}#proyectos`}>{T.verProyectos}</Link>
          <Link className="boton boton-cristal" to={`${RUTA_CLASICA}#contacto`}>{T.contacto}</Link>
          {conWebGL && <Link className="boton boton-cristal" to="/">{T.recorrerIsla} <span aria-hidden="true">↗</span></Link>}
        </div>
      </div>
      <div className="portada-isla">
        {conWebGL
          ? <Suspense fallback={<IslaDibujada />}><IslaMiniatura /></Suspense>
          : <IslaDibujada />}
      </div>
      <a className="portada-bajar" href="#sobre-mi" aria-label={T.bajar}><span aria-hidden="true" /></a>
    </section>
  )
}

export function Inicio() {
  const { hash } = useLocation()
  const idioma = useIdioma((s) => s.idioma)
  useRevelar(idioma)

  // React Router no desplaza hasta el ancla por sí solo
  useEffect(() => {
    if (!hash) return
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector(hash)?.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth' })
  }, [hash])

  const [destacado, ...otros] = [...PROYECTOS].sort((a, b) => Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)))

  return (
    <>
      <Portada />

      <Seccion id="sobre-mi" numero={1}>
        <div className="sobre-mi revelar">
          <p className="sobre-mi-resumen">{PERFIL.resumen}</p>
          <ul className="datos">
            {PERFIL.datos.map((dato) => <li key={dato}>{dato}</li>)}
          </ul>
        </div>
      </Seccion>

      <Seccion id="habilidades" numero={2}>
        <div className="runas">
          {HABILIDADES.map((habilidad, i) => (
            <Inclinable as="article" key={habilidad.id} className="runa revelar" style={{ '--retraso': `${i * 70}ms` }}>
              <Glifo indice={i} />
              <h3>{habilidad.categoria}</h3>
              {Object.entries(T.niveles).map(([nivel, etiqueta]) => (
                habilidad[nivel].length > 0 && (
                  <div key={nivel} className="nivel">
                    <p className="nivel-nombre">{etiqueta}</p>
                    <ul className={`pastillas pastillas-${nivel}`}>
                      {habilidad[nivel].map((h) => <li key={h}>{h}</li>)}
                    </ul>
                  </div>
                )
              ))}
            </Inclinable>
          ))}
        </div>
      </Seccion>

      <Seccion id="proyectos" numero={3}>
        <ul className="murales">
          {[destacado, ...otros].map((proyecto, i) => (
            <Inclinable as="li" key={proyecto.id} className={`mural revelar ${proyecto.destacado ? 'mural-destacado' : ''}`}
              style={{ '--tono': i % 4, '--retraso': `${i * 80}ms` }}>
              <div className="mural-pintura" data-tono={i % 4} aria-hidden="true">
                <Relieve semilla={i + 1} />
                <Glifo indice={i + 2} className="mural-glifo" />
              </div>
              <div className="mural-texto">
                {proyecto.destacado && <p className="etiqueta-destacado">{T.destacado}</p>}
                <h3><Link to={`${RUTA_CLASICA}/proyecto/${proyecto.id}`} className="mural-enlace">{proyecto.titulo}</Link></h3>
                <p>{proyecto.resumen}</p>
                <ul className="pastillas pastillas-trabajado">
                  {proyecto.tecnologias.slice(0, proyecto.destacado ? 7 : 4).map((t) => <li key={t}>{t}</li>)}
                </ul>
                <p className="mural-ver" aria-hidden="true">{T.verCaso} →</p>
              </div>
            </Inclinable>
          ))}
        </ul>
        <p className="proxima revelar"><strong>{T.vision.proximo}:</strong> {VISION.proyectoActual}</p>
      </Seccion>

      <Seccion id="trayectoria" numero={4}>
        <ol className="sendero">
          {TRAYECTORIA.map((hito, i) => (
            <li key={hito.id} className="mojon revelar" style={{ '--retraso': `${i * 90}ms` }}>
              <span className="mojon-anio">{hito.anio}</span>
              <div className="mojon-texto">
                <h3>{hito.titulo}</h3>
                <p className="mojon-lugar">{hito.lugar}</p>
                <p>{hito.logro}</p>
              </div>
            </li>
          ))}
        </ol>
      </Seccion>

      <Seccion id="vision" numero={5}>
        <blockquote className="vision-cita revelar"><p>{VISION.busco}</p></blockquote>
        <dl className="vision-datos revelar">
          <div><dt>{T.vision.intereses}</dt><dd>{VISION.intereses}</dd></div>
          <div><dt>{T.vision.disponibilidad}</dt><dd>{VISION.disponibilidad}</dd></div>
        </dl>
      </Seccion>

      <Seccion id="contacto" numero={6} className="seccion-contacto">
        <div className="contacto-tarjeta revelar">
          <p className="contacto-titulo">{T.hablemos}</p>
          <p>{TEXTOS.contacto.invitacion}</p>
          <a className="contacto-correo" href={`mailto:${ENLACES.correo}`}>{ENLACES.correo}</a>
          <div className="acciones">
            <a className="boton boton-principal" href={`mailto:${ENLACES.correo}`}>{T.escribir}</a>
            <EnlaceClasico etiqueta={TEXTOS.contacto.cv} url={ENLACES.cv} />
            <EnlaceClasico etiqueta={TEXTOS.contacto.linkedin} url={ENLACES.linkedin} />
            <EnlaceClasico etiqueta={TEXTOS.contacto.github} url={ENLACES.github} />
          </div>
        </div>
      </Seccion>

      <footer className="clasico-pie">
        <p>{T.pie(PERFIL.nombre)}</p>
      </footer>
    </>
  )
}
