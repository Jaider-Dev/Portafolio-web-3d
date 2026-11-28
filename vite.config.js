import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Solo en desarrollo: guarda en docs/capturas lo que envía la página (capturas del blockout de HT-05)
const guardarCapturas = () => ({
  name: 'guardar-capturas',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__captura', (req, res) => {
      const nombre = new URL(req.url, 'http://local').searchParams.get('nombre')
      if (req.method !== 'POST' || !/^[\w-]+$/.test(nombre ?? '')) {
        res.statusCode = 400
        res.end()
        return
      }
      const partes = []
      req.on('data', (parte) => partes.push(parte))
      req.on('end', () => {
        const carpeta = resolve(import.meta.dirname, 'docs/capturas')
        mkdirSync(carpeta, { recursive: true })
        writeFileSync(resolve(carpeta, `${nombre}.png`), Buffer.concat(partes))
        res.end('ok')
      })
    })
  },
})

// Solo en desarrollo: guarda en blender/horneado lo que exporta la página para Blender: la escena estática
// para hornear la luz (HT-13) y la masa rocosa de la isla para modelarla (HU-10). Ver scene/dev/Monitor.jsx
const guardarEscenaParaHornear = () => ({
  name: 'guardar-escena-para-hornear',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__horneado', (req, res) => {
      const nombre = new URL(req.url, 'http://local').searchParams.get('nombre') ?? 'escena'
      if (req.method !== 'POST' || !['escena', 'masa'].includes(nombre)) {
        res.statusCode = 400
        res.end()
        return
      }
      const partes = []
      req.on('data', (parte) => partes.push(parte))
      req.on('end', () => {
        const carpeta = resolve(import.meta.dirname, 'blender/horneado')
        mkdirSync(carpeta, { recursive: true })
        writeFileSync(resolve(carpeta, `${nombre}.glb`), Buffer.concat(partes))
        res.end('ok')
      })
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), guardarCapturas(), guardarEscenaParaHornear()],
  server: { port: 5173 },
})
