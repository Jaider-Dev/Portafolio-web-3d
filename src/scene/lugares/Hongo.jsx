import { useEffect, useState } from 'react'
import { TEXTOS } from '../../data/textos'
import { DURACION_HONGO_MS, useExperiencia } from '../../store/useExperiencia'
import { alturaDelTerreno } from '../isla/terreno.js'
import { Interactivo } from '../interaccion/Interactivo'
import { DETALLES, MATERIAL_VEGETACION, useKit } from '../naturaleza/kit.js'
import { HONGO } from '../personaje/colisiones.js'

// El hongo comestible del claro (extra lúdico del 15-dic, junto al campamento): al comerlo, 30 s
// de caminata de borracho sin poder correr (store: comerHongo/pasarEfectoHongo); luego rebrota.
// Es un Interactivo más: clic, toque o tecla E por proximidad lo activan igual que el resto
export function Hongo() {
  const geometrias = useKit('detalles')
  const [comido, setComido] = useState(false)
  const comer = useExperiencia((s) => s.comerHongo)

  useEffect(() => {
    if (!comido) return undefined
    const id = setTimeout(() => setComido(false), DURACION_HONGO_MS)
    return () => clearTimeout(id)
  }, [comido])

  return (
    <Interactivo
      id="hongo"
      etiqueta={TEXTOS.interaccion.hongo}
      pista={TEXTOS.interaccion.pistaHongo}
      position={[HONGO.x, alturaDelTerreno(HONGO.x, HONGO.z) - 0.04, HONGO.z]}
      altura={1}
      alActivar={() => { comer(); setComido(true) }}
    >
      <group scale={comido ? 0.001 : 2.4}>
        <mesh geometry={geometrias[DETALLES.hongos[0]]} material={MATERIAL_VEGETACION} castShadow receiveShadow />
        <mesh geometry={geometrias[DETALLES.hongos[1]]} material={MATERIAL_VEGETACION} position={[0.45, 0, 0.3]} rotation-y={1.2} scale={0.7} />
      </group>
    </Interactivo>
  )
}
