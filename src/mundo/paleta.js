// Colores y carácter de cada comuna. Lo comparten el obrero y los materiales.

// 0 popular, 1 clase media, 2 acomodado, 3 centro histórico, 4 rural
export const NIVEL = {
  'Santiago': 3, 'Providencia': 2, 'Las Condes': 2, 'Vitacura': 2, 'Lo Barnechea': 2, 'La Reina': 2, 'Ñuñoa': 2,
  'Maipú': 1, 'La Florida': 1, 'Peñalolén': 1, 'Macul': 1, 'San Miguel': 1, 'Estación Central': 1, 'Quinta Normal': 1, 'Independencia': 1, 'Cerrillos': 1, 'Huechuraba': 1, 'La Cisterna': 1, 'Puente Alto': 1, 'Recoleta': 1, 'San Joaquín': 1,
  'Buin': 4, 'Calera de Tango': 4, 'Isla de Maipo': 4, 'Pirque': 4, 'Talagante': 4, 'Peñaflor': 4, 'San José de Maipo': 4, 'Lampa': 4, 'Colina': 4,
};
// Arbolado de las calles (fracción de lugares con árbol)
export const ARBOLES = {
  'Providencia': .78, 'Vitacura': .75, 'Las Condes': .7, 'Ñuñoa': .68, 'La Reina': .68, 'Santiago': .55, 'Lo Barnechea': .6, 'Macul': .45, 'San Miguel': .45, 'La Florida': .4, 'Maipú': .36, 'Peñalolén': .36, 'Independencia': .4, 'Quinta Normal': .4, 'Recoleta': .33,
  'Estación Central': .33, 'San Joaquín': .3, 'La Cisterna': .33, 'Puente Alto': .3, 'La Pintana': .22, 'El Bosque': .24, 'San Ramón': .24, 'La Granja': .24, 'Lo Espejo': .2, 'Cerro Navia': .2, 'Renca': .22,
};

const popular = ['#e6d6ae', '#cf8456', '#6fb0aa', '#deb046', '#c3cdd0', '#a9503b', '#8ba066', '#e2e4da', '#dd9c93', '#5f89b0', '#c0aa8f', '#968c80', '#e9c98d', '#7d6a9b', '#d9d2c4', '#4f8f86'];
const medio = ['#ece3cf', '#e4cfa6', '#d9b48a', '#f0ead9', '#c98f6b', '#cfd4cf', '#a8553f', '#e8d5c0', '#b9bfb4', '#ddc9a0'];
const rico = ['#f1eee6', '#e7e0d2', '#d8cfbf', '#a65c44', '#c9c5bb', '#efe6d2', '#8f4d3b', '#dcd8ce'];
const centro = ['#cbbfa6', '#b8ab95', '#d8cdb4', '#a39a8b', '#c9a97e', '#8f8a80', '#ddd3bf', '#b98f68', '#9c8a70', '#c4bcae'];
const torre = ['#e9e4d8', '#d8c7a8', '#cfcac0', '#b9755a', '#e3d5bd', '#c2b8a6', '#f0ede6', '#a9a59c'];
const vidrio = ['#5d7f92', '#486a7c', '#7391a0', '#3f5b6b', '#6f8f86', '#8a7f6d'];
const galpon = ['#c9ccca', '#aab4b8', '#7f97a6', '#d6d2c4', '#9fae9c', '#b7a78f'];
const techo = ['#9ea2a1', '#8a8c8a', '#a0674a', '#b08a72', '#8b4a36', '#a5563c', '#6e5148', '#5b5d5f', '#c4c3bd', '#a9a49a', '#7b8c7d', '#d5d2ca', '#84786c', '#bcbab2'];

// Colores propios de los hitos: ver HITO
const hito = ['#e6dfcd', '#cdbb98', '#dcae38', '#9b3d29', '#beb6a4', '#dccfb2', '#c9a684', '#6f97ab', '#54788c', '#8fb2bd', '#d9d6cd', '#57736b', '#4b4f52', '#a9b0b1', '#8a5140', '#f2efe6'];
export const HITO = Object.fromEntries(['moneda', 'piedra', 'amarillo', 'rojo', 'gris', 'crema', 'rosado', 'vidrio1', 'vidrio2', 'vidrio3', 'hormigon', 'cobre', 'pizarra', 'zinc', 'teja', 'blanco'].map((k, i) => [k, i]));

const tramos = {}; export const PALETA = [];
for (const [k, v] of Object.entries({ popular, medio, rico, centro, torre, vidrio, galpon, techo, hito })) { tramos[k] = [PALETA.length, v.length]; PALETA.push(...v); }
for (const k in HITO) HITO[k] += tramos.hito[0];

/** Índice de color para la pared, según tipo de edificio (ver TIPO) y nivel del barrio. */
export function colorPared(tipo, nivel, r) {
  const k = tipo === 4 ? 'vidrio' : tipo === 3 ? 'torre' : tipo === 7 || tipo === 10 ? 'galpon' : tipo === 5 || tipo === 12 || tipo === 9 ? 'centro' : tipo === 8 || tipo === 11 ? 'torre' : nivel === 3 ? (tipo < 2 ? 'popular' : 'centro') : nivel === 2 ? 'rico' : nivel === 1 ? 'medio' : 'popular';
  const [o, n] = tramos[k]; return o + Math.floor(r * n * .9999);
}
/** Índice de color para el techo. */
export function colorTecho(tipo, nivel, r) {
  const o = tramos.techo[0];
  const op = tipo === 7 ? [0, 1, 8, 10, 11] : tipo > 1 && tipo !== 9 ? [8, 9, 12, 13, 7, 11] : nivel === 2 ? [4, 5, 6, 7, 5, 4] : nivel === 1 ? [0, 1, 4, 5, 6, 3, 7] : [0, 0, 1, 1, 2, 3, 3, 6, 10];
  return o + op[Math.floor(r * op.length * .9999)];
}
