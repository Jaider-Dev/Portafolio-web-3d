import * as THREE from 'three'
import { PALETA } from '../paleta'
import { MATERIAL_VEGETACION } from './kit.js'

// Material de los árboles para el modo cerezo (27-nov-2026, ver Cerezo.jsx): el de la vegetación con una
// inyección en el shader que tiñe de rosa solo las hojas. Aparte de los componentes (Fast Refresh)

export const cerezoEnFlor = { value: 0 }
const ROSAS = {
  sombra: { value: new THREE.Color(PALETA.cerezoSombra) },
  medio: { value: new THREE.Color(PALETA.cerezo) },
  claro: { value: new THREE.Color(PALETA.cerezoClaro) },
}

// Material de los árboles: el de la vegetación más la inyección del cerezo
export const MATERIAL_ARBOLES = MATERIAL_VEGETACION.clone()
MATERIAL_ARBOLES.onBeforeCompile = (shader) => {
  shader.uniforms.cerezoEnFlor = cerezoEnFlor
  shader.uniforms.rosaSombra = ROSAS.sombra
  shader.uniforms.rosaMedio = ROSAS.medio
  shader.uniforms.rosaClaro = ROSAS.claro
  shader.fragmentShader = `uniform float cerezoEnFlor;
uniform vec3 rosaSombra;
uniform vec3 rosaMedio;
uniform vec3 rosaClaro;
${shader.fragmentShader}`.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    #ifdef USE_COLOR
    {
      // ¿Hoja? El verde supera al rojo y al azul (la madera es roja/parda)
      float hoja = smoothstep( 0.0, 0.025, vColor.g - max( vColor.r, vColor.b ) );
      // Luminancia del verde original (lineal): de la hoja en sombra a la iluminada
      float luz = smoothstep( 0.02, 0.16, dot( vColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) );
      vec3 rosa = luz < 0.5 ? mix( rosaSombra, rosaMedio, luz * 2.0 ) : mix( rosaMedio, rosaClaro, luz * 2.0 - 1.0 );
      diffuseColor.rgb = mix( diffuseColor.rgb, rosa, hoja * cerezoEnFlor );
    }
    #endif`,
  )
}
MATERIAL_ARBOLES.customProgramCacheKey = () => 'arboles-cerezo'

