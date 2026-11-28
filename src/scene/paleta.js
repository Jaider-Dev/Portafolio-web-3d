// Paleta elegida por el autor el 10-nov-2026 (P-1, PL-05): "fiel a la referencia", con colores
// medidos en Documentos/Proyecto final/referencia-concepto.webp (mediana de zonas de 15×15 px).
// Los materiales tienen una sola paleta; lo que cambia entre la mañana y la noche es la luz (D12, HU-37).
export const PALETA = {
  meseta: '#839d30', // hierba de la meseta
  vegetacion: '#3f5c2e', // pinos
  roca: '#847e6c', // acantilados y masa de la isla
  piedra: '#a89f81', // piedras sueltas, vado, mirador
  sendero: '#e3ba75', // tierra del camino
  madera: '#926440', // puente, troncos, letrero, poste
  agua: '#6eb7ca', // río y cascadas
  espuma: '#afd7de', // vetas de la corriente, orillas y bruma (el agua clara de la referencia)
  lona: '#e38531', // tienda
  fuego: '#f4af36', // brasas y luz de la fogata
  llama: '#e38531', // el núcleo de la llama: el naranja de la tienda
  nube: '#e5f4fa', // nubes de la referencia
  humo: '#cdc8bd', // gris cálido claro, entre la nube y la piedra
  cueva: '#3b382f', // roca en penumbra (la roca oscurecida)
  sombra: '#2a2620', // huecos (entrada de la tienda)
  letrero: '#3a2818', // texto de las flechas del poste
  realce: '#f4af36', // lo que se puede tocar: el ámbar del fuego
  // Modo cerezo (27-nov-2026, pedido del autor): las copas en flor, como en la primavera japonesa (sakura).
  // Tres rosas: la sombra de la copa, el pétalo y su borde iluminado. Solo se usan con el modo activo
  cerezoSombra: '#e0739f',
  cerezo: '#f79cc2',
  cerezoClaro: '#ffc4db',
  // El explorador (15-nov-2026, elegidos por el autor: piel trigueña clara, cabello negro y liso). Su ropa sale
  // de la paleta: túnica = agua (azul), cota de malla = roca, hombrera = piedra, cuero = madera y letrero,
  // pantalón = humo, hebillas y farol = fuego
  piel: '#d9a982',
  cabello: '#151315',
  labios: '#a3665a',
  iris: '#4a2e1c',
  esclerotica: '#efe8dc',
}

// Luz de cada hora del día. "Mañana dorada" y "noche azul violácea", elegidas por el autor.
// Los dos ambientes tienen exactamente las mismas luces: al cambiar solo se interpolan sus valores,
// así three.js no recompila shaders (cambiar el número de luces sí obliga a recompilarlos).
export const AMBIENTES = {
  manana: {
    cenit: '#90c3ec', // cielo alto de la referencia
    horizonte: '#f3e6c8',
    bajo: '#5788ae', // el "mar" de nubes bajo la isla, de la referencia
    astro: '#ffd9a0', // disco del sol
    luz: { color: '#ffd9a0', intensidad: 2.6, posicion: [-45, 30, 30] }, // sol bajo y lateral (05 §7)
    cielo: { color: '#bcd9f2', suelo: '#5d6b3a', intensidad: 1.15 }, // relleno: cielo arriba, rebote de la hierba abajo
    fogata: 0, // de día la fogata está apagada (17-nov): se enciende al caer la noche
    estrellas: 0,
  },
  noche: {
    cenit: '#191438',
    horizonte: '#2e2659',
    bajo: '#0d0b20',
    astro: '#e9e4ff', // disco de la luna
    luz: { color: '#b6a9e8', intensidad: 1.2, posicion: [35, 45, -25] }, // luna, desde el lado contrario
    cielo: { color: '#4a3f8a', suelo: '#16122b', intensidad: 1.0 }, // suficiente para leer la isla (pilar P1)
    fogata: 28,
    estrellas: 1,
  },
}

export const DURACION_CAMBIO = 1.5 // segundos; con "reducir movimiento" el cambio es inmediato
