// Aeródromos de Santiago: pistas y puestos de estacionamiento con sus medidas reales (mapa de OpenStreetMap / Overture).
// Sin dependencias: lo usan el obrero, el mundo y las misiones.

/** a y b son los dos extremos; n[0] es el número que se lee parado en a mirando hacia b. */
export const PISTAS = [
  { id: 'pudahuelOeste', nom: 'Aeropuerto de Santiago', n: ['35L', '17R'], a: [-13752, -4083], b: [-13922, -7880], w: 45, comercial: true },
  { id: 'pudahuelEste', nom: 'Aeropuerto de Santiago', n: ['35R', '17L'], a: [-12171, -3679], b: [-12340, -7421], w: 55, comercial: true },
  { id: 'tobalaba', nom: 'Aeródromo Tobalaba', n: ['01', '19'], a: [9850, 2004], b: [10108, 923], w: 22 },
  { id: 'bosque', nom: 'Base Aérea El Bosque', n: ['21', '03'], a: [-2752, 12386], b: [-3632, 13980], w: 30 },
  { id: 'vitacura', nom: 'Aeródromo Vitacura', n: ['08', '26'], a: [6403, -6860], b: [6943, -6962], w: 18 },
];
for (const p of PISTAS) { const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1]; p.L = Math.hypot(dx, dz); p.fx = dx / p.L; p.fz = dz / p.L; p.giro = Math.atan2(dx, dz); }

/** Aviones comerciales en sus puertas de Pudahuel: x, z, giro, 1 = de fuselaje ancho. */
export const PUESTOS = [[-13202, -4487, 0.87, 0], [-13208, -4355, 3.58, 0], [-13289, -4474, 1.22, 0], [-13313, -4350, 2.79, 0], [-13367, -4480, 0.7, 0], [-13379, -4346, 3.49, 0], [-13282, -4847, 0, 0], [-13273, -4945, 1.66, 1], [-13116, -5207, 0.26, 0], [-12952, -5214, 6.02, 0], [-13044, -5210, 0.35, 0], [-12604, -5228, 6.11, 0], [-13192, -5204, 0.26, 0], [-13265, -5003, 1.83, 0], [-13380, -4841, 0.44, 0], [-12576, -3736, 3.32, 0], [-12820, -5218, 0.35, 0], [-13277, -5201, 0.09, 0], [-13241, -4707, 3.14, 0], [-13400, -4700, 3.4, 0], [-13351, -5195, 5.93, 0], [-12673, -5226, 0.26, 0], [-12775, -5222, 0.35, 0], [-12727, -5220, 0.52, 0], [-13313, -4704, 3.49, 0], [-13347, -5078, 3.14, 0], [-13439, -5075, 3.05, 0], [-12684, -4517, 0.26, 0], [-12678, -5108, 3.23, 0], [-12706, -4377, 3.32, 0], [-12626, -5111, 3.32, 0], [-12633, -4380, 3.05, 0], [-12665, -4739, 2.62, 0], [-12760, -4374, 3.05, 0], [-12765, -4515, 0.17, 0], [-12719, -4732, 3.4, 0], [-12765, -4730, 3.32, 0], [-12620, -4891, 0.26, 1], [-12703, -4887, 0.26, 1], [-12770, -4875, 6.2, 0], [-12579, -4530, 6.02, 0], [-12596, -3864, 0.26, 0], [-12600, -3971, 2.53, 0], [-12603, -4049, 2.18, 0], [-12728, -5381, 2.79, 0], [-12604, -5384, 3.14, 0]];

/** Punto de una pista a s metros del extremo a y d metros a la derecha, mirando hacia b (o al revés). */
export function enPista(id, s, d = 0, alReves = false) { const p = PISTAS.find((q) => q.id === id); return { x: p.a[0] + p.fx * s - p.fz * d, z: p.a[1] + p.fz * s + p.fx * d, giro: p.giro + (alReves ? Math.PI : 0) }; }

/** ¿Está este punto sobre el pavimento de una pista? No depende de que la ciudad haya cargado. */
export function sobrePista(x, z, m = 2) { for (const p of PISTAS) { const dx = x - p.a[0], dz = z - p.a[1], s = dx * p.fx + dz * p.fz; if (s > -25 && s < p.L + 25 && Math.abs(dz * p.fx - dx * p.fz) < p.w / 2 + m) return true; } return false; }

const PUDAHUEL = [-14150, -8000, -11950, -3450], ISLA = [-13230, -5130, -12790, -3400], dentro = (r, x, z, m = 0) => x > r[0] - m && z > r[1] - m && x < r[2] + m && z < r[3] + m;
/** 0 nada; 1 campo de vuelo, sin árboles ni postes; 2 accesos y terminal. */
export function aerodromo(x, z) {
  if (dentro(PUDAHUEL, x, z)) return dentro(ISLA, x, z) ? 2 : 1;
  for (const p of PISTAS) { const dx = x - p.a[0], dz = z - p.a[1], s = dx * p.fx + dz * p.fz, d = Math.abs(-dx * p.fz + dz * p.fx); if (s > -140 && s < p.L + 140 && d < (p.comercial ? 200 : 62)) return 1; } return 0;
}
/** Nombre del aeródromo en que está este punto, o null. */
export function campoEn(x, z) { for (const p of PISTAS) { const dx = x - p.a[0], dz = z - p.a[1], s = dx * p.fx + dz * p.fz; if (s > -100 && s < p.L + 100 && Math.abs(dz * p.fx - dx * p.fz) < (p.comercial ? 200 : 75)) return p.nom; } return null; }
/** ¿Toca esta celda algún aeródromo? */
export function hayAerodromo(x0, z0, lado) {
  if (dentro(PUDAHUEL, x0 + lado / 2, z0 + lado / 2, lado / 2 + 10)) return true;
  return PISTAS.some((p) => { const cx = x0 + lado / 2 - p.a[0], cz = z0 + lado / 2 - p.a[1], s = Math.max(0, Math.min(p.L, cx * p.fx + cz * p.fz)); return Math.hypot(cx - p.fx * s, cz - p.fz * s) < lado * .71 + 220; });
}
/** Los edificios del aeropuerto son terminales y galpones, no blocks de departamentos. */
export function tipoAero(x, z, t, h, area) { return !dentro(PUDAHUEL, x, z) || t === 10 || t === 7 ? t : area > 1800 || h > 13 ? 4 : 7; }
