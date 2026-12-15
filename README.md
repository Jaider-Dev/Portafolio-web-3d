# Bitácora · Portafolio 3D

Portafolio profesional con forma de isla flotante que se recorre. Proyecto del curso 750047C *Diseño de Experiencias Web 3D* (Universidad del Valle, 2026-II). "Bitácora" es un nombre provisional.

- **Demo:** <https://portafolio-web-3d.vercel.app> (versión clásica en [/clasico](https://portafolio-web-3d.vercel.app/clasico)). Cada *push* a `main` se despliega en Vercel.
- **Repositorio:** <https://github.com/Jaider-Dev/Portafolio-web-3d>
- **Estado:** *sprints* 3 y 4 entregados el 15-dic-2026. Sprints 1 y 2 cerrados: isla navegable en modo panorámico, modelos de Blender, mañana y noche, sonido, idiomas, interacción unificada, runas, cueva con murales, mojones, cima y enlaces directos. El 27-nov: luz horneada en Blender (HT-13), masa rocosa modelada en Blender (HU-10), prototipo A/B de sombreado (HT-09) y correcciones de la inspección heurística (UX-01). El 15-dic: modo explorador completo (Rapier, colisiones, agua, caída secreta), animaciones del personaje, panel Mi bitácora y pistas del diario (detalle en `Documentos/Proyecto final/12` del curso).

## Modo explorador y física (sprint 4)

- **Rapier 2.2** (`src/scene/personaje/Fisica.jsx`) se monta **solo en modo explorador** y se descarga aparte (chunk `Fisica` de 2,26 MB): el modo panorámico no lo paga. Pone colliders de obstáculos (esferas desde `colisiones.js`, la misma lista que usa el cálculo propio), la cápsula del personaje con su controlador y sensores del cauce y del vacío. El suelo caminable sigue siendo analítico (`alturaDelTerreno`): la cueva está bajo la cima y un solo *trimesh* no puede tener dos capas.
- **Movimientos:** WASD/flechas con la cámara, Shift corre, Espacio salta; el río se vadea al **60 %** salpicando; el puente se cruza **por el tablero** (barandas incluidas); por el **labio de la cascada baja** se cae al vacío y se reaparece en el campamento (secreto HU-30). Chocan tienda, árboles, menhires, mojones, poste/letrero y la fogata.
- **Animación (HU-31):** el candidato 3 usa clips de **Mixamo retargetizados** a su rig (`blender/retarget_mixamo.py`; vistas en `docs/capturas/mixamo-*.png`): camina con el *Walking* en sitio (sin arranque), corre, salta, se sienta junto al fuego (la cámara se aleja sola si sigues quieto), levanta el farol al entrar en la cueva (única luz suya, solo allí) y mira el horizonte en la cima. La reproducción de caminar/correr va escalada para casar la zancada con la velocidad (sin patinaje).
- **El hongo del claro (extra lúdico):** junto al campamento hay un hongo comestible (`lugares/Hongo.jsx`). Al activarlo, el explorador se agacha a recogerlo (gesto *Lifting* de Mixamo) y al terminar empieza el efecto: **30 segundos** de caminata de borracho (clip *Drunk Walking* + balanceo, velocidad ×0,55 y **sin poder correr**); al vencer el temporizador se camina y corre normal y el hongo rebrota.
- **Bitácora y pistas (HU-33/HU-34):** el HUD tiene botón «Bitácora» con el progreso (lugares, runas, objetos) y, tras 20 s sin actividad, el diario sugiere el siguiente lugar por descubrir.

## Instalación y ejecución

Requiere Node.js LTS.

```bash
npm install
npm run dev
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en <http://localhost:5173> |
| `npm run build` | Compila para producción en `dist/` (en Windows con memoria justa: `$env:RAYON_NUM_THREADS='2'` antes) |
| `npm run preview` | Sirve `dist/` para probarlo en local |
| `npm run lint` | Oxlint |
| `npm test` | Máquina de estados y coordenadas contra `02 · Mapa` §5 |
| `npm run modelos:revisar` | Revisa triángulos y peso de cada GLB frente a su presupuesto |
| `npm run fuente:generar` | Convierte Inter Bold a la fuente del texto 3D (`public/fonts/inter-700.typeface.json`), con tildes y eñe |

**Solo en desarrollo:** `?depurar` muestra ejes y rejilla, `?sinwebgl` simula un navegador sin WebGL y `?fallarcarga` simula un error de carga. El panel de rendimiento aparece siempre en desarrollo y nunca en producción.

**También en producción:** `?sombreado=toon` muestra la isla con la variante B del prototipo de sombreado (HT-09).

**Versión clásica** (`/clasico`, rediseñada el 27-nov): portada con el cielo de la hora y una isla 3D en miniatura (`src/clasico/IslaMiniatura.jsx`, *chunk* aparte que solo se pide con WebGL; sin él, un SVG), runas, murales que se inclinan en 3D, sendero de mojones y apariciones al hacer scroll. Inter local con `@fontsource`.

**Secreto:** en Ajustes, la flor tenue de la esquina activa el **modo cerezo**: copas rosas, pétalos que caen y polen rosado (`src/scene/naturaleza/Cerezo.jsx`, 05 · Estilo §18).

## Estructura

```
src/
├── main.jsx          rutas: la isla y la versión clásica, cada una en su propio chunk
├── Experiencia.jsx   une URL, store, interfaz y Canvas
├── data/             todo el contenido y los textos (también los lee la versión clásica)
├── store/            estado global y máquina de estados (Zustand)
├── scene/            mundo 3D: isla, agua, lugares, cámara
├── ui/               interfaz HTML: carga, intro, HUD, paneles, menú de viaje
├── clasico/          versión clásica en 2D, sin three
└── utils/            rutas, WebGL, marcadores
```

**Para cambiar el contenido** basta con editar `src/data`: `perfil.js`, `enlaces.js`, `proyectos.js`, `habilidades.js` y `trayectoria.js`. Mientras un enlace sea un marcador, la interfaz lo muestra como "pendiente" y no lleva a ningún sitio.

## Flujo de *assets* 3D

Ningún modelo entra al proyecto sin pasar por estos pasos:

0. **Modelar en Blender** con un script reproducible en `blender/` (por ejemplo `blender/tienda.py`), que guarda el `.blend` y exporta el GLB:

   ```bash
   "/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --factory-startup --python blender/tienda.py
   ```

   Vista previa sin abrir la app: `blender --background --factory-startup --python blender/vista_previa.py -- public/models/tienda.glb vista.png`.


1. **Revisar** triángulos, texturas y licencia: `npm run modelos:revisar`.
2. **Normalizar:** 1 unidad = 1 m, +Y arriba, origen en la base de la pieza.
3. **Exportar** a GLB en `public/models/`, con el nombre en minúsculas.
4. **Comprimir** si hace falta: `npx gltfjsx modelo.glb --transform` o `gltf-transform`.
5. **Unificar materiales** con los compartidos del proyecto.
6. **Registrar** origen y licencia en [`CREDITS.md`](CREDITS.md).

| Pieza | Presupuesto |
|---|---|
| Isla | ≤ 60 mil triángulos |
| Isla de colisión | ≤ 5 mil |
| Cueva | ≤ 40 mil |
| Personaje | ≤ 15 mil, 1 textura de 1K |
| Objetos | ≤ 5 mil |
| Árbol / roca o arbusto | ≤ 1.500 / ≤ 500 |
| Total de modelos | ≤ 15 MB |

## Rendimiento

Presupuesto de calidad alta: ≤ 400 mil triángulos y ≤ 150 *draw calls*.

| *Sprint* | Lugar | Triángulos | *Draw calls* | Texturas | Equipo |
|---|---|---|---|---|---|
| 1 | Vista aérea | 27.974 | 58 | 1 | Vista de pruebas de 1280×720, DPR 2 |
| 1 | Campamento | 27.880 | 54 | 1 | Igual |
| 1 | Vado | 27.694 | 48 | 1 | Igual |
| 1 | Sendero | 20.998 | 20 | 1 | Igual |
| 1 | Cima | 20.260 | 12 | 1 | Igual |
| 1 | Cueva | 19.766 | 5 | 1 | Igual |

Peso que descarga la isla: **455 KB con gzip** (0,19 s a 20 Mbps, sin contar el tiempo de ejecución).

27-nov (*sprint* 3, versión de producción): la carga inicial pesa **2,3 MB** (0,95 s a 20 Mbps): 427 KB de JS con gzip, 1,1 MB de modelos y 0,8 MB de texturas (PBR de 1K y luz horneada). La cueva y el video no están en ella (HT-12). La intro aparece a los 4,3 s en el navegador integrado sin limitar la red.

**Falta medir** los FPS en el portátil de referencia y en un móvil real. El panel de rendimiento marcó hasta 60 FPS en la vista de pruebas, pero esa vista no es un equipo de referencia.

Nota de *build* local (15-dic): con Rapier en el grafo, el `vite build` de Windows puede quedarse sin memoria en esta máquina; limitar los hilos de Rolldown lo resolvió (`$env:RAYON_NUM_THREADS='2'`). En Vercel (Linux) el *build* no lo necesita.

## Luz horneada (HT-13)

Las sombras y la oclusión de todo lo que no se mueve se calculan una vez en Blender y viajan en una textura: `public/textures/isla-horneado.webp` (2048 px, 190 KB). Cada canal guarda un dato:

| Canal | Dato | Uso en la isla (`src/scene/isla/Isla.jsx`) |
|---|---|---|
| R | Oclusión ambiental (rincones, pies de árboles, bajo la tienda y el puente) | `aoMap` en todas las calidades: oscurece la luz del cielo |
| G | Sombra del sol de la mañana | Solo en calidad baja (sin sombra dinámica): multiplica la luz directa |
| B | Sombra de la luna | Igual, de noche; se mezcla con G durante el cambio de hora |

Las UV de horneado son la proyección en planta de la isla (`uvDeHorneado` en `terreno.js`, atributo `uv1`): un solo trozo, sin costuras. Para repetirlo:

1. En desarrollo y en **calidad baja** (así solo se hornean los árboles que están en todas las calidades), en la consola: `await window.__exportarHorneado()`. Guarda la isla y todo lo que proyecta sombra en `blender/horneado/escena.glb`.
2. `blender -b -P blender/hornear_isla.py -- 2048 32` (resolución y muestras; unos 5 min en CPU). Deja también cada canal en gris en `blender/horneado/{ao,sol,luna}.png`.

| Calidad baja, campamento de mañana | *Draw calls* | Triángulos | Sombras |
|---|---|---|---|
| Antes (`docs/capturas/ht13-baja-sin-horneado.png`) | 64 | 84.939 | Ninguna: los objetos flotan sobre la hierba |
| Después (`docs/capturas/ht13-baja-con-horneado.png`) | 64 | 84.939 | Sombras del sol y oclusión horneadas |

El horneado no añade *draw calls* ni triángulos: es una textura más (190 KB) y una multiplicación en el *shader* del terreno. En calidad alta y media la sombra dinámica sigue al mando (el personaje y los objetos que se mueven la necesitan) y la oclusión horneada se suma a ella. La vegetación instanciada no lleva horneado propio: sus copias comparten geometría, así que no pueden tener cada una su textura. Sí proyecta su sombra horneada sobre el terreno.

## Masa rocosa de la isla (HU-10)

`blender/isla_masa.py` → `public/models/isla-masa.glb` (15.169 triángulos, 244 KB) y `blender/isla.blend` (en *quads*). Parte del cono que generaba el código (`blender/horneado/masa.glb`), con el borde superior fijo para que encaje con el terreno. Lo subdivide, lo desplaza con ruido de Voronoi y estratos, lo reduce con Decimate a caras grandes e irregulares y le añade puntas colgantes, raíces y musgo pintados por vértice con la paleta. La superficie por la que se camina sigue saliendo de `terreno.js`: de ella dependen la altura del explorador, el río y las coordenadas de 02 · Mapa.

## Advertencias conocidas

- `THREE.Clock: This module has been deprecated`: la genera R3F 9.7 y es inofensiva.

## Decisiones del *sprint* 1

- **Versiones fijadas** a las del curso (`~`), porque las particularidades del stack se comprobaron con ellas.
- **Vuelos de cámara propios** en `DirectorDeCamara`: la curva y la duración son exactas (3,5 s y 1,5 s). `setLookAt(…, true)` no permite fijar ninguna de las dos.
- **Terreno calculado por función** (`scene/isla/terreno.js`) en lugar de un cilindro y cajas: permite tallar el río y la poza a su altura, y probar las alturas con `npm test`.
- **Modelos:** todos salen de Blender (`blender/*.py`: el script es la receta y el `.blend` queda para seguir a mano). La tienda y el puente son propios; árboles, pasto, hongos, rocas y la fogata vienen de paquetes CC-BY de Sketchfab (CREDITS.md), separados en tres kits con `blender/kit_naturaleza.py -- arboles|detalles|rocas|fogata` (un `.blend` por kit en `blender/naturaleza/`).
- **Naturaleza** (`src/scene/naturaleza/`): `Bosque` reparte los árboles por zonas (coníferas en la colina, copas anchas solo donde hay espacio) y `Detalles` siembra pasto, hongos y pedregales con semilla fija (sin pedregales entre el campamento y el puente). `ubicacion.js` decide dónde se puede sembrar (fuera del sendero, del agua, de los lugares y de las pendientes; probado en `ubicacion.test.js`). Cada pieza distinta es una sola `InstancedMesh`; la densidad baja con la calidad.
- **Fogata según la hora:** de día está apagada (sin llamas, brasas, humo, luz ni sonido) y se enciende al caer la noche, con la misma transición que el resto del ambiente (`transicionHora`).
- **Personaje** (`src/scene/personaje/Explorador.jsx`): GLB con esqueleto y clips (`reposo`, `caminar`, `correr`) que se reproducen con `useAnimations`; `SkeletonUtils.clone` para poder clonarlo. Se prepara con `blender/preparar_personaje.py` (unos 2,5 min): retopología a quads con QuadriFlow (a escala ×100, porque rechaza aristas muy cortas), color por zonas y horneado, pesos por distancia a los huesos (los de calor de Blender fallan con este modelo). En el modo panorámico espera junto a la fogata. El candidato 3 en uso lleva los clips de Mixamo retargetizados a su rig (`blender/retarget_mixamo.py`, 15-dic): copiar acciones entre rigs no sirve (otra orientación de huesos), así que se hornean copiando la rotación mundial hueso a hueso. Antes hubo una versión sintetizada (`blender/animaciones_candidato3.py`), sustituida el mismo día.
- **Sonido sintetizado** (`src/scene/sonido/`): ruido filtrado y chasquidos generados con Web Audio, posicionales con `THREE.PositionalAudio`; silencio hasta pulsar el botón del HUD (HU-18).
- **Idiomas** (español e inglés, D16): `src/i18n/en.js` traduce textos y datos; `i18n/aplicar.js` los reescribe en su sitio (las referencias guardadas siguen valiendo) y `store/idioma.js` guarda la elección o toma la del navegador. El cambio está en la intro, en Ajustes y en la cabecera clásica; al cambiar se vuelve a montar la interfaz HTML, no el canvas.
- **Música de fondo** (17-nov): `public/audio/musica.mp3` en bucle, igual de día y de noche, por debajo del ambiente. Entra al mismo grafo de Web Audio (`THREE.Audio` con un `<audio>` en *streaming*), así que el botón de sonido la silencia junto con todo lo demás.
- **En móvil vertical** la distancia máxima de cámara supera los 60 m, porque con ese límite la isla no cabe a lo ancho.

Diseño completo y trazabilidad en los documentos del curso (`Documentos/Proyecto final/`).
