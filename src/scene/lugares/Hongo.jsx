import { TEXTOS } from '../../data/textos'
import { useExperiencia } from '../../store/useExperiencia'
import { alturaDelTerreno } from '../isla/terreno.js'
import { Interactivo } from '../interaccion/Interactivo'
import { DETALLES, MATERIAL_VEGETACION, useKit } from '../naturaleza/kit.js'
import { HONGO } from '../personaje/colisiones.js'

// El hongo comestible del claro (extra lúdico del 15-dic, junto al campamento): al activarlo, el
// explorador se agacha a recogerlo (gesto Lifting de Mixamo) y al terminar empiezan 30 s de
// caminata de borracho sin correr; al vencer el efecto, el hongo rebrota. Es un Interactivo más:
// clic, toque o tecla E por proximidad lo activan igual que el resto. Su visibilidad sigue al
// estado del store (desaparece al comérselo, reaparece al pasar el efecto)
export function Hongo() {
  const geometrias = useKit('detalles')
  const borracho = useExperiencia((s) => s.borracho)
  const recogerHongo = useExperiencia((s) => s.recogerHongo)

  return (
    <Interactivo
      id="hongo"
      etiqueta={TEXTOS.interaccion.hongo}
      pista={TEXTOS.interaccion.pistaHongo}
      position={[HONGO.x, alturaDelTerreno(HONGO.x, HONGO.z) - 0.04, HONGO.z]}
      altura={1}
      alActivar={recogerHongo}
    >
      <group scale={borracho ? 0.001 : 2.4}>
        <mesh geometry={geometrias[DETALLES.hongos[0]]} material={MATERIAL_VEGETACION} castShadow receiveShadow />
        <mesh geometry={geometrias[DETALLES.hongos[1]]} material={MATERIAL_VEGETACION} position={[0.45, 0, 0.3]} rotation-y={1.2} scale={0.7} />
      </group>
    </Interactivo>
  )
}
