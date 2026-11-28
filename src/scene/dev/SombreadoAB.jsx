import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

// Prototipo A/B del modelo de sombreado (HT-09, 05 §6). Con ?sombreado=toon en la URL, toda la isla pasa
// de la variante A (meshStandardMaterial facetado, rugosidad alta: la que usa el proyecto) a la B
// (meshToonMaterial con un gradientMap de tres escalones). Sirve en desarrollo y en Vercel, y no cuesta
// nada sin el parámetro: este archivo es un chunk aparte que solo se pide con él (Experiencia.jsx).
//
// Copia en el material toon lo que define el aspecto (color, textura de color, colores por vértice,
// emisión, transparencia, normal y oclusión) y descarta lo propio del PBR (rugosidad, metalicidad). Las
// piezas que llegan después (el interior de la cueva es un chunk diferido) se convierten al aparecer:
// la escena se recorre una vez por segundo.

// gradientMap: 3 escalones de luz (sombra, medio tono, luz). NearestFilter para que no se suavicen
function crearGradiente() {
  const textura = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat)
  textura.minFilter = THREE.NearestFilter
  textura.magFilter = THREE.NearestFilter
  textura.generateMipmaps = false
  textura.needsUpdate = true
  return textura
}

// flatShading también: los kits de Blender no traen normales y sin él se ven negros
const COPIAR = ['flatShading', 'color', 'map', 'vertexColors', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaMap', 'alphaTest',
  'side', 'normalMap', 'normalScale', 'aoMap', 'aoMapIntensity', 'lightMap', 'lightMapIntensity', 'depthWrite', 'fog', 'name']

function aToon(original, gradiente) {
  const toon = new THREE.MeshToonMaterial({ gradientMap: gradiente })
  for (const clave of COPIAR) {
    const valor = original[clave]
    if (valor === undefined) continue
    if (valor?.isColor || valor?.isVector2) toon[clave].copy(valor)
    else toon[clave] = valor
  }
  return toon
}

export default function SombreadoAB() {
  const escena = useThree((s) => s.scene)
  const gradiente = useMemo(() => crearGradiente(), [])
  const convertidos = useRef(new Map()) // material original → su versión toon (se comparten entre mallas)
  const espera = useRef(0)

  const convertir = () => {
    escena.traverse((objeto) => {
      // El texto de Drei (troika) deriva su material en un getter: reasignarlo lo rompe. Es texto plano,
      // sin sombreado que comparar
      if (!objeto.isMesh || objeto.isTroikaText) return
      const cambiar = (m) => {
        if (!m?.isMeshStandardMaterial) return m
        if (!convertidos.current.has(m)) convertidos.current.set(m, aToon(m, gradiente))
        return convertidos.current.get(m)
      }
      if (Array.isArray(objeto.material)) {
        if (objeto.material.some((m) => m?.isMeshStandardMaterial)) objeto.material = objeto.material.map(cambiar)
      } else if (objeto.material?.isMeshStandardMaterial) {
        objeto.material = cambiar(objeto.material)
      }
    })
  }

  useFrame((_, delta) => {
    espera.current -= delta
    if (espera.current > 0) return
    espera.current = 1
    convertir()
  })

  // Al desmontar se libera lo creado (los originales los siguen usando sus componentes al rehacerse)
  useEffect(() => {
    const creados = convertidos.current
    return () => {
      creados.forEach((toon) => toon.dispose())
      gradiente.dispose()
    }
  }, [gradiente])

  return null
}
