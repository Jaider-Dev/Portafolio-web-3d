import { createContext } from 'react'

// Puente entre el mundo de Rapier (Fisica.jsx, cargado solo en modo explorador) y el Caminante,
// sin que este importe la librería: el contexto lleva el mundo, el cuerpo cinemático y su cápsula
export const FisicaContexto = createContext(null)

// Lo que reportan los sensores de Rapier: el cauce del río (HU-29) y el vacío bajo la isla (HU-30).
// Objeto mutable compartido, como EXPLORADOR: se lee en cada fotograma sin pasar por React
export const SENSORES_RAPIER = { enAgua: false, caida: false }
