// Pistas con sus marcas y luces, y aviones comerciales estacionados en el terminal de Pudahuel.
import * as T from 'three';
import { altura } from './formato.js';
import { Pieza, VIDRIO, METAL, NOCHE, MATE } from './piezas.js';
import { PISTAS, PUESTOS } from './aerodromos.js';

const PI = Math.PI, LIBREAS = [{ casco: '#f1f2f0', cola: '#1f3f8f', raya: '#c8322b', motor: '#1f3f8f' }, { casco: '#f3f1ea', cola: '#c4282d', raya: '#c4282d', motor: '#e8e6df' }, { casco: '#e9eef0', cola: '#0f7c78', raya: '#f0a21c', motor: '#0f7c78' }];

/** Avión de pasillo único a escala real (37,6 m); la nariz apunta a +z. */
function avion(p, c) {
  const Y = 3.55, R = 1.98; p.en(0, Y, 0, (q) => {
    q.torno([[0, -18.7], [.3, -18.5], [.75, -17], [1.3, -13.6], [1.8, -9.4], [R, -6.4], [R, 12.4], [1.86, 14.4], [1.55, 16.2], [1.05, 17.6], [.5, 18.5], [0, 18.8]], 0, 0, 0, c.casco, MATE, 14, { rx: PI / 2 });
    for (const l of [-1, 1]) { q.caja(.06, .42, 24.6, l * 1.95, .42, 1.2, '#1c242b', VIDRIO); q.caja(.06, .3, 27, l * 1.93, -.5, .6, c.raya); q.caja(.07, 1.75, .9, l * 1.95, .1, 13.4, '#c9ccca'); q.caja(.07, 1.75, .9, l * 1.95, .1, -9.6, '#c9ccca'); }
    q.caja(2.3, .62, .5, 0, .72, 16.05, '#151b20', VIDRIO, { rx: -.62 }); q.caja(3.2, 1.1, 8.4, 0, -1.55, -.2, '#d7dad8');
    for (const l of [-1, 1]) {
      q.en(l * 1.4, -1.15, 0, (w) => { w.prisma([[0, 3.6], [l * 16, -4.4], [l * 16.2, -5.9], [l * 5.2, -3.1], [0, -3.4]], -.16, .22, '#cfd3d3', METAL); w.caja(.12, 1.9, 1.5, l * 16.2, 1, -5.3, c.cola, MATE, { rz: -l * .16 }); }, { rz: l * .095 });
      q.torno([[0, -1.7], [.7, -1.7], [1.05, -.4], [1.12, 1.3], [1, 1.75], [.9, 1.7], [.86, 1.2], [0, 1.2]], l * 5.7, -1.72, 3.1, c.motor, MATE, 12, { rx: PI / 2 }); q.cil(.84, .84, .1, l * 5.7, -1.72, 4.35, '#23282c', METAL, 12, { rx: PI / 2 }); q.caja(.24, .8, 2.6, l * 5.7, -.86, 2, '#cfd3d3');
      q.prisma([[l * .5, -13.9], [l * 6.2, -17.3], [l * 6.2, -18.6], [l * .4, -17.2]], .75, 1, '#cfd3d3', METAL);
      for (const w of [-.45, .45]) q.cil(.57, .57, .4, l * 3.8 + w, -2.98, -1.4, '#17181a', MATE, 10, { rz: PI / 2 }); q.cil(.13, .13, 2.2, l * 3.8, -1.9, -1.4, '#b9bcbc', METAL, 6);
    }
    q.en(.17, 0, 0, (w) => w.prisma([[1.5, -11.2], [7.9, -16.9], [7.9, -19], [1, -17.9]], 0, .34, c.cola), { rz: PI / 2 });
    for (const w of [-.24, .24]) q.cil(.38, .38, .22, w, -3.17, 13.2, '#17181a', MATE, 10, { rz: PI / 2 }); q.cil(.1, .1, 1.7, 0, -2.4, 13.2, '#b9bcbc', METAL, 6);
  });
}

// Letras de pista a trazos: [x0, y0, x1, y1] en una caja de 3 x 9
const TR = { a: [0, 9, 3, 9], b: [3, 9, 3, 4.5], c: [3, 4.5, 3, 0], d: [0, 0, 3, 0], e: [0, 4.5, 0, 0], f: [0, 9, 0, 4.5], g: [0, 4.5, 3, 4.5] };
const SIG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 5: 'afgcd', 6: 'afgecd', 7: 'abc', 8: 'abcdefg', 9: 'gfabcd', L: 'fed', R: 'feabg' };

function pista(rel, P) {
  const p = new Pieza(), fx = P.fx, fz = P.fz, cx = (P.a[0] + P.b[0]) / 2, cz = (P.a[1] + P.b[1]) / 2, BL = '#e9e9e2', gr = P.comercial;
  const pt = (s, d) => { const x = P.a[0] + fx * s - fz * d, z = P.a[1] + fz * s + fx * d; return [x - cx, altura(rel, x, z) + .06, z - cz]; };
  const franja = (s0, s1, d0, d1) => { const n = Math.max(1, Math.ceil((s1 - s0) / 12)); for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n; p.cuad(pt(a, d0), pt(a, d1), pt(b, d1), pt(b, d0), BL); } };
  const trazo = (S, D, x0, y0, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = ((x1 - x0) / l) * w / 2, uy = ((y1 - y0) / l) * w / 2, q = [[x0 - ux + uy, y0 - uy - ux], [x0 - ux - uy, y0 - uy + ux], [x1 + ux - uy, y1 + uy + ux], [x1 + ux + uy, y1 + uy - ux]].map(([a, b]) => pt(S(b), D(a))); p.cuad(q[0], q[1], q[2], q[3], BL, MATE, true); };
  const m = P.w / 2, L = P.L; franja(0, L, -m + .7, -m + (gr ? 1.7 : 1.2)); franja(0, L, m - (gr ? 1.7 : 1.2), m - .7); const eje = gr ? .45 : .22; for (let s = gr ? 95 : 50; s < L - (gr ? 95 : 50); s += 50) franja(s, s + 30, -eje, eje);
  for (const [i, sent] of [[0, 1], [1, -1]]) {
    const S = (v) => (sent > 0 ? v : L - v), D = (v) => v * sent, tira = (a, b, c, d) => (sent > 0 ? franja(a, b, c, d) : franja(L - b, L - a, -d, -c)), n = gr ? 6 : 3, an = gr ? 1.8 : 1.1; for (let k = 0; k < n; k++) for (const l of [-1, 1]) { const o = l * (an + k * an * 2); tira(6, gr ? 36 : 20, o - an / 2, o + an / 2); }
    const t = P.n[i], e = gr ? 1.35 : .62, y0 = gr ? 48 : 26, num = t.slice(0, 2), let3 = t[2]; if (let3) for (const k of SIG[let3]) { const [a, b, c, d] = TR[k]; trazo((v) => S(y0 + v * e), (v) => D((v - 1.5) * e), a, b, c, d, .9); } if (let3 === 'R') trazo((v) => S(y0 + v * e), (v) => D((v - 1.5) * e), 1, 4.5, 3, 0, .9);
    const y1 = let3 ? y0 + 9 * e + 6 : y0; [...num].forEach((ch, q) => { for (const k of SIG[ch] || '') { const [a, b, c, d] = TR[k]; trazo((v) => S(y1 + v * e), (v) => D((v + (q ? .9 : -3.9)) * e), a, b, c, d, .9); } }); if (gr) for (const l of [-1, 1]) { tira(400, 460, l * 9 - 3, l * 9 + 3); for (const z of [150, 300, 600]) for (let k = 0; k < (z === 600 ? 1 : 3 - (z === 300)); k++) tira(z, z + 22.5, l * (9 + k * 3.2) - .9, l * (9 + k * 3.2) + .9); }
  }
  // Luces: bordes blancos, cabeceras verdes y rojas, y la calle de aproximación
  const luz = (s, d, col, t = .34, h = .3) => { const [x, y, z] = pt(s, d); p.caja(t, h, t, x, y + h / 2, z, col, NOCHE); }; for (let s = 30; s < L; s += 60) for (const l of [-1, 1]) luz(s, l * (m + 1.6), '#fff2cc'); for (const e of [-3, L + 3]) for (let d = -m; d <= m; d += gr ? 3.6 : 3) luz(e, d, Math.round(d / 3) & 1 ? '#52e08a' : '#ff4a3a');
  if (gr) for (const [e, q] of [[0, -1], [L, 1]]) for (let k = 1; k <= 14; k++) for (const d of k === 10 ? [-12, -8, -4, 0, 4, 8, 12] : [-1.2, 0, 1.2]) luz(e + q * k * 30, d, '#ffffff', .4, .7);
  return { p, x: cx, z: cz, R: L / 2 };
}

export class Aeropuertos {
  constructor({ cerca, rel, ciudad, material }) {
    this.pistas = PISTAS.map((P) => { const q = pista(rel, P), m = new T.Mesh(q.p.geo(), material); m.position.set(q.x, 0, q.z); m.receiveShadow = true; m.renderOrder = 1; cerca.add(m); return { m, x: q.x, z: q.z, R: q.R }; });
    const M = new T.Matrix4(), q = new T.Quaternion(), eje = new T.Vector3(0, 1, 0), v = new T.Vector3(), e = new T.Vector3(); this.aviones = LIBREAS.map((c, k) => {
      const l = PUESTOS.filter((_, i) => i % 3 === k), p = new Pieza(); avion(p, c); const m = new T.InstancedMesh(p.geo(), material, l.length); m.castShadow = m.receiveShadow = true; if (material.sombra) m.customDepthMaterial = material.sombra;
      l.forEach(([x, z, g, ancho], i) => { const s = ancho ? 1.62 : 1, y = altura(rel, x, z) + .02; m.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromAxisAngle(eje, g), e.set(s, s, s))); const ca = Math.cos(g), sa = -Math.sin(g); ciudad.agregarSolido({ x, z, hw: 2 * s, hd: 18.4 * s, ca, sa, y0: y - 1, y1: y + 5.5 * s }); for (const d of [-1, 1]) ciudad.agregarSolido({ x: x + ca * 5.7 * s * d + Math.sin(g) * 3 * s, z: z + sa * 5.7 * s * d + Math.cos(g) * 3 * s, hw: 1.1 * s, hd: 1.8 * s, ca, sa, y0: y - 1, y1: y + 3 * s }); });
      m.computeBoundingSphere(); m.renderOrder = -1; cerca.add(m); return m;
    });
  }
  actualizar(x, z) { for (const p of this.pistas) p.m.visible = Math.hypot(p.x - x, p.z - z) < p.R + 2600; const v = Math.hypot(-12950 - x, -4600 - z) < 3600; for (const a of this.aviones) a.visible = v; }
}
