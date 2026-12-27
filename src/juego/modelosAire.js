// Avioneta de aeródromo y helicóptero. Mismos ejes que los autos: +z adelante, +x izquierda.
import { Casco, K } from './modelosAutos.js';

const anillo = (z, rx, ry, cy, e = 2.4, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 6.283185, s = Math.sin(t), c = -Math.cos(t), p = 2 / e; return [Math.sign(s) * Math.abs(s) ** p * rx, cy + Math.sign(c) * Math.abs(c) ** p * ry, z]; });
const tapa = (m, a, frente, c, k) => m.cara(frente ? a.slice(0, -1) : a.slice(0, -1).reverse(), c, k);
/** Ala o plano de cola con perfil: x0..x1, cuerda por estación. */
function ala(m, est, col) { // est: [x, y, z borde de ataque, cuerda, grosor]
  const per = [[0, 0], [.12, .62], [.35, 1], [.7, .6], [1, 0], [.7, -.25], [.35, -.35], [.12, -.35], [0, 0]], s = est.map(([x, y, z, c, g]) => per.map(([u, v]) => [x, y + v * g, z - u * c]));
  for (let i = 0; i < s.length - 1; i++) for (let j = 0; j < per.length - 1; j++) { const [cc, k] = col(i); m.cara([s[i][j], s[i + 1][j], s[i + 1][j + 1], s[i][j + 1]].reverse(), cc, k); }
  m.cara(s[0].slice(0, -1), ...col(0)); m.cara(s[s.length - 1].slice(0, -1).reverse(), ...col(s.length - 2));
}

function avioneta() {
  const m = new Casco(), g = new Casco(), BL = '#f2f1ec', S = [[-5.3, .05, .1, 1.62], [-4.7, .1, .19, 1.55], [-3.4, .2, .32, 1.45], [-2.0, .38, .5, 1.35], [-1.1, .53, .66, 1.33], [-.2, .57, .72, 1.34], [.75, .56, .7, 1.32], [1.0, .54, .5, 1.12], [1.7, .47, .44, 1.1], [2.15, .36, .35, 1.12], [2.25, .2, .2, 1.14]].map(([z, a, b, c]) => anillo(z, a, b, c));
  m.piel(S, (i, j) => { const z = S[i][0][2]; if (i >= 4 && i <= 5 && ((j >= 5 && j <= 6) || (j >= 9 && j <= 10))) return ['#101417', K.VIDRIO]; if (i === 6 && j >= 5 && j <= 10) return ['#101417', K.VIDRIO]; if ((j === 3 || j === 12) && z > -4.8) return ['#ffffff', K.PINTURA]; if (j < 2 || j > 13) return ['#ffffff', K.PINTURA]; return [BL, K.BRILLO]; }); tapa(m, S[S.length - 1], true, '#222', K.MATE); tapa(m, S[0], false, BL, K.BRILLO);
  // Alas altas con montantes, cola
  for (const x of [0]) { void x; } ala(m, [[-5.5, 2.16, .72, 1.05, .07], [-5.0, 2.14, .78, 1.3, .1], [-2.6, 2.08, .85, 1.6, .12], [2.6, 2.08, .85, 1.6, .12], [5.0, 2.14, .78, 1.3, .1], [5.5, 2.16, .72, 1.05, .07]].reverse(), (i) => (i === 0 || i === 4 ? ['#ffffff', K.PINTURA] : [BL, K.BRILLO]));
  for (const s of [1, -1]) { const a = [s * .54, 1.0, .35], b = [s * 2.7, 2.02, .3], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); m.caja((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .33, L, .05, .14, BL, K.BRILLO, 0, 0, Math.atan2(dy, dx)); m.caja(s * .95, .5, .1, 1.05, .07, .2, BL, K.BRILLO, 0, 0, -s * .75); m.disco(s * 1.3, .2, .1, [[-.07, .13], [-.07, .2], [.07, .2], [.07, .13]], '#1b1b1c', K.GOMA, 12); m.disco(s * 1.3, .2, .1, [[-.065, .001], [-.065, .14]], '#ddd', K.METAL, 10); m.disco(s * 1.3, .2, .1, [[.065, .14], [.065, .001]], '#ddd', K.METAL, 10); m.caja(s * 5.56, 2.17, .3, .06, .07, .16, s > 0 ? '#ff2010' : '#10ff60', K.LUZ); }
  m.caja(0, .55, 1.75, .06, .6, .06, '#888', K.METAL); m.disco(0, .19, 1.78, [[-.06, .1], [-.06, .19], [.06, .19], [.06, .1]], '#1b1b1c', K.GOMA, 12); ala(m, [[1.75, 1.6, -4.55, .7, .05], [0, 1.6, -4.3, 1.1, .07], [-1.75, 1.6, -4.55, .7, .05]], () => [BL, K.BRILLO]);
  const q = [[-3.7, 1.75], [-4.5, 2.95], [-5.25, 2.98], [-5.45, 1.62]]; for (const s of [1, -1]) { const f = q.map(([z, y]) => [s * .045, y, z]); m.cara(s > 0 ? f : [...f].reverse(), '#ffffff', K.PINTURA); } for (let i = 0; i < 3; i++) { const [a, b] = [q[i], q[i + 1]]; m.cara([[.045, a[1], a[0]], [-.045, a[1], a[0]], [-.045, b[1], b[0]], [.045, b[1], b[0]]], '#ffffff', K.PINTURA); }
  m.caja(0, 1.02, 2.2, .3, .1, .06, '#e8ecee', K.FARO); m.caja(0, 3.02, -4.9, .06, .1, .06, '#ff3010', K.LUZ); void g; return { op: m.geo(), vi: null };
}

function helicoptero() {
  const m = new Casco(), S = [[-1.9, .2, .22, 1.75], [-1.4, .55, .55, 1.6], [-.6, .84, .86, 1.45], [.3, .92, .95, 1.4], [1.2, .86, .88, 1.32], [1.8, .62, .62, 1.18], [2.15, .3, .3, 1.05]].map(([z, a, b, c]) => anillo(z, a, b, c, 2.5));
  const V = '#1d5b35'; m.piel(S, (i, j) => { if (i >= 3 && j >= 4 && j <= 11) return ['#101417', K.VIDRIO]; if (i === 2 && ((j >= 5 && j <= 6) || (j >= 9 && j <= 10))) return ['#101417', K.VIDRIO]; if (j >= 3 && j <= 4 || j === 12 || j === 11) return [V, K.BRILLO]; return ['#f2f3ef', K.BRILLO]; }); tapa(m, S[S.length - 1], true, '#f2f3ef', K.BRILLO); tapa(m, S[0], false, V, K.BRILLO);
  const C = [[-6.6, .08, .09, 2.02], [-4, .15, .17, 1.93], [-1.7, .27, .3, 1.8]].map(([z, a, b, c]) => anillo(z, a, b, c, 2, 10)); m.piel(C, ['#f2f3ef'][0], K.BRILLO); const q = [[-5.9, 1.95], [-6.5, 3.0], [-6.95, 3.0], [-6.7, 1.4], [-6.3, 1.4]]; for (const s of [1, -1]) { const f = q.map(([z, y]) => [s * .05, y, z]); m.cara(s > 0 ? f : [...f].reverse(), V, K.BRILLO); } m.caja(0, 1.95, -5.2, 1.6, .05, .4, V, K.BRILLO);
  m.caja(0, 2.42, -.35, .9, .34, 1.7, '#f2f3ef', K.BRILLO); m.disco(0, 0, 0, [], '#000', 0, 4); m.caja(0, 2.72, -.2, .16, .5, .16, '#55585b', K.METAL); for (const s of [1, -1]) { m.caja(s * 1.05, .06, .1, .08, .08, 3.4, '#33363a', K.METAL); m.caja(s * 1.05, .14, 1.85, .08, .08, .35, '#33363a', K.METAL, -.6); for (const z of [-.7, .9]) m.caja(s * .8, .38, z, .07, .75, .07, '#33363a', K.METAL, 0, 0, s * .75); }
  m.caja(0, .62, 1.55, .3, .14, .2, '#e8ecee', K.FARO); m.caja(.25, .5, -.6, .12, .1, .12, '#c01616', K.SIRENA_R); m.caja(-.25, .5, -.6, .12, .1, .12, '#1a3fd0', K.SIRENA_A); return { op: m.geo(), vi: null };
}

/** Hélice en el plano xy (avioneta) o rotor en el plano xz. */
export function helice(r, palas, ancho, acostada) { const m = new Casco(); for (let i = 0; i < palas; i++) { const a = (i / palas) * 6.283185; acostada ? m.caja(Math.sin(a) * r * .5, 0, Math.cos(a) * r * .5, ancho, .035, r, '#2a2c2f', K.MATE, 0, a) : m.caja(Math.cos(a) * r * .5, Math.sin(a) * r * .5, 0, r, ancho, .04, '#2a2c2f', K.MATE, 0, 0, a); } if (!acostada) { const s = [anillo(-.05, .17, .17, 0, 2, 10), anillo(.12, .13, .13, 0, 2, 10), anillo(.26, .02, .02, 0, 2, 10)]; m.piel(s, '#ffffff', K.PINTURA); } return m.geo(); }

export const AIRE = {
  avioneta: { id: 'avioneta', nom: 'Avioneta', L: 7.6, w: 2.6, h: 2.6, masa: 900, r: .2, hacer: avioneta, asiento: [.24, 1.02, .1], aire: 'ala', rotores: [{ r: .95, palas: 2, ancho: .13, pos: [0, 1.12, 2.28], eje: 'z' }], ejes: [1.7, .1], trocha: 1.3, cola: [0, 3.04, -4.9], puntas: [5.6, 2.17, .3] },
  helicoptero: { id: 'helicoptero', nom: 'Helicóptero', L: 6, w: 2.2, h: 3, masa: 1400, r: .05, hacer: helicoptero, asiento: [.4, 1.12, .75], aire: 'rotor', rotores: [{ r: 4.6, palas: 3, ancho: .26, pos: [0, 2.98, -.2], eje: 'y' }, { r: .85, palas: 2, ancho: .12, pos: [.14, 2.55, -6.6], eje: 'x' }], ejes: [1.2, -1.2], trocha: 1.05, cola: [0, 3.04, -6.7] },
};
