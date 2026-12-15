import { lazy, Suspense } from 'react'
import { useIdioma } from '../store/idioma'
import { useExperiencia } from '../store/useExperiencia'
import { Ambiente } from './ambiente/Ambiente'
import { Nubes } from './ambiente/Nubes'
import { Particulas } from './ambiente/Particulas'
import { Agua } from './agua/Agua'
import { Isla } from './isla/Isla'
import { Cueva } from './lugares/Cueva'
import { Faroles } from './lugares/Faroles'
import { EtiquetasDeLugares } from './lugares/EtiquetasDeLugares'
import { Campamento, Cima, Menhires, Puente, Sendero } from './lugares/Lugares'
import { Mojones } from './lugares/Mojones'
import { Hongo } from './lugares/Hongo'
import { Runas } from './lugares/Runas'
import { Letrero, Poste } from './lugares/Senales'
import { Bosque } from './naturaleza/Bosque'
import { Caminante } from './personaje/Caminante'
import { Detalles } from './naturaleza/Detalles'
import { Sonido } from './sonido/Sonido'

// El mundo físico de Rapier (HT-14) se descarga solo al entrar en modo explorador: el panorámico
// no paga su WASM ni lo monta (06 §13: la física solo existe con el explorador activo)
const Fisica = lazy(() => import('./personaje/Fisica').then((m) => ({ default: m.Fisica })))

// Composición de la isla (06 §7). La luz depende de la hora del día: mañana o noche (D12, HU-37)
export function Mundo() {
  // Lo que muestra texto dentro de la escena (rótulos del poste) se vuelve a crear al cambiar de idioma
  const idioma = useIdioma((s) => s.idioma)
  const modo = useExperiencia((s) => s.modo)
  return (
    <>
      <Ambiente />
      <Nubes />
      <Isla />
      <Agua />
      <Bosque />
      <Detalles />
      <Campamento />
      <Hongo />
      {modo === 'explorador' && (
        <Suspense fallback={null}>
          <Fisica>
            <Caminante />
          </Fisica>
        </Suspense>
      )}
      <Puente />
      <Runas />
      <Cueva />
      <Sendero />
      <Mojones />
      <Cima />
      <Menhires />
      <EtiquetasDeLugares />
      <Faroles />
      <Letrero />
      <Poste key={idioma} />
      <Particulas />
      <Sonido />
    </>
  )
}
