// Personas: un solo cuerpo con 16 huesos dibujado muchas veces en una llamada.
// Los huesos y los colores de cada persona viajan en una textura.
import * as T from 'three';
import { parchar, ORDEN_MOVIL } from '../mundo/materiales.js';

export const H = { PELVIS: 0, CINTURA: 1, PECHO: 2, CABEZA: 3, BRAZO_I: 4, ANTE_I: 5, MANO_I: 6, BRAZO_D: 7, ANTE_D: 8, MANO_D: 9, MUSLO_I: 10, PIERNA_I: 11, PIE_I: 12, MUSLO_D: 13, PIERNA_D: 14, PIE_D: 15 };
const PADRE = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14];
const REP = [[0, .96, 0], [0, 1.06, 0], [0, 1.24, -.005], [0, 1.495, -.012], [.176, 1.42, -.012], [.216, 1.15, -.014], [.24, .91, 0], [-.176, 1.42, -.012], [-.216, 1.15, -.014], [-.24, .91, 0], [.092, .925, 0], [.1, .5, .004], [.103, .085, -.012], [-.092, .925, 0], [-.1, .5, .004], [-.103, .085, -.012]];
const Z = { PIEL: 0, CABEZA: 1, TORSO: 2, MANGA: 3, PIERNA: 4, ZAPATO: 5, PELO: 6, GORRO: 7, EXTRA: 8, FALDA: 9 };
/** Cortes de pelo y gorros. */
export const PELO = { NADA: 0, CORTO: 1, SOPAIPILLA: 2, LARGO: 3, TOMATE: 4, RIZADO: 5, JOCKEY: 6, GORRO: 7, CASCO: 8, QUEPI: 9, CHUPALLA: 10, MELENA: 11, CANOSO: 12, MOTO: 13 };
export const ROPA = { POLERA: 0, POLERON: 1, PARKA: 2, TERNO: 3, CAMISA: 4, POLICIA: 5, CHALECO: 6, DELANTAL: 7, FUTBOL: 8, VESTIDO: 9 };

// ---------------------------------------------------------------- malla
class Cuerpo {
  constructor(esc = 1) { this.P = []; this.B = []; this.O = []; this.Z = []; this.I = []; this.esc = esc; }
  get n() { return this.P.length / 3; }
  /** Une anillos. a: {c:[x,y,z], r:[a,b], h:[hueso,hueso2,peso2], e:exponente} ; eje 'y' (vertical) o 'z' (pies). */
  tubo(an, seg, zona, vari = 0, o = {}) {
    if (this.esc < 1) { seg = Math.max(5, Math.round(seg * this.esc)); if (an.length > 6) an = an.filter((_, i) => i === 0 || i === an.length - 1 || i % 2 === 0); }
    const i0 = this.n, eje = o.eje || 'y', arco = o.arco || Math.PI * 2, ini = o.ini || 0, abierto = arco < 6.28, m = abierto ? seg + 1 : seg;
    for (const a of an) for (let i = 0; i < m; i++) {
      const t = ini + (i / seg) * arco, ex = 2 / (a.e || 2), s = Math.sin(t), c = Math.cos(t), u = Math.sign(s) * Math.abs(s) ** ex, v = Math.sign(c) * Math.abs(c) ** ex, dx = u * a.r[0], dz = v * a.r[1];
      if (eje === 'y') this.P.push(a.c[0] + dx, a.c[1] + (a.d ? a.d * v : 0), a.c[2] + dz); else this.P.push(a.c[0] + dx, a.c[1] + dz, a.c[2]);
      const l = Math.hypot(dx, dz) || 1; if (eje === 'y') this.O.push(dx / l, 0, dz / l); else this.O.push(dx / l, dz / l, 0); this.B.push(a.h[0], a.h[1] ?? a.h[0], a.h[2] ?? 0, 0); this.Z.push(zona, vari);
    }
    const k = (j, i) => i0 + j * m + (i % m); for (let j = 0; j < an.length - 1; j++) for (let i = 0; i < seg; i++) { const a = k(j, i), b = k(j, i + 1), c = k(j + 1, i + 1), d = k(j + 1, i); const inv = (eje === 'z') !== !!o.inv; inv ? this.I.push(a, d, c, a, c, b) : this.I.push(a, b, c, a, c, d); }
    if (o.tapas !== false && !abierto) for (const [j, up] of [[0, 0], [an.length - 1, 1]]) { if (o.tapas === 'arriba' && !up) continue; if (o.tapas === 'abajo' && up) continue; const a = an[j], q = this.n; this.P.push(...a.c); this.O.push(0, 0, 0); this.B.push(a.h[0], a.h[1] ?? a.h[0], a.h[2] ?? 0, 0); this.Z.push(zona, vari); for (let i = 0; i < seg; i++) { const x = k(j, i), y = k(j, i + 1); ((eje === 'z') !== !!up) ? this.I.push(q, x, y) : this.I.push(q, y, x); } }
    return this;
  }
  caja(x, y, z, w, h, d, hueso, zona, vari = 0) { const e = 6; return this.tubo([{ c: [x, y - h / 2, z], r: [w / 2, d / 2], h: [hueso], e }, { c: [x, y + h / 2, z], r: [w / 2, d / 2], h: [hueso], e }], 8, zona, vari); }
  espejo(desde) { // duplica los vértices agregados desde un índice, del otro lado
    const n = this.n, m = new Map(), par = { 4: 7, 5: 8, 6: 9, 10: 13, 11: 14, 12: 15 }, It = this.I.length; for (let i = desde.v; i < n; i++) { m.set(i, this.n); this.P.push(-this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]); this.O.push(-this.O[i * 3], this.O[i * 3 + 1], this.O[i * 3 + 2]); this.B.push(par[this.B[i * 4]] ?? this.B[i * 4], par[this.B[i * 4 + 1]] ?? this.B[i * 4 + 1], this.B[i * 4 + 2], 0); this.Z.push(this.Z[i * 2], this.Z[i * 2 + 1]); }
    for (let i = desde.i; i < It; i += 3) this.I.push(m.get(this.I[i]), m.get(this.I[i + 2]), m.get(this.I[i + 1])); return this;
  }
  marca() { return { v: this.n, i: this.I.length }; }
  geo() {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3)); g.setIndex(this.I); g.computeVertexNormals(); g.setAttribute('aO', new T.Float32BufferAttribute(this.O, 3)); g.setAttribute('aB', new T.Float32BufferAttribute(this.B, 4)); g.setAttribute('aZ', new T.Float32BufferAttribute(this.Z, 2)); g.instanceCount = 0; return g;
  }
}

const CAB = [[1.503, .026, .028, .04], [1.516, .044, .05, .03], [1.54, .057, .07, .017], [1.572, .0655, .083, .007], [1.608, .072, .092, .001], [1.645, .0755, .0965, -.002], [1.68, .0765, .0985, -.005], [1.71, .0715, .0925, -.008], [1.735, .056, .073, -.011], [1.75, .032, .042, -.013], [1.756, .006, .008, -.013]];
function enCabeza(y) { let i = 0; while (i < CAB.length - 2 && CAB[i + 1][0] < y) i++; const a = CAB[i], b = CAB[i + 1], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]; }

function armar(esc = 1) {
  const m = new Cuerpo(esc), cb = [H.CABEZA], seg = 14;
  // Cabeza, cuello, nariz y orejas
  m.tubo(CAB.map(([y, a, b, z]) => ({ c: [0, y, z], r: [a, b], h: cb, e: 2.25 })), 16, Z.CABEZA);
  m.tubo([{ c: [0, 1.43, -.014], r: [.062, .062], h: [H.PECHO] }, { c: [0, 1.485, -.012], r: [.053, .057], h: [H.PECHO, H.CABEZA, .4] }, { c: [0, 1.55, -.004], r: [.052, .06], h: cb }], 10, Z.PIEL, 0, { tapas: false });
  m.tubo([{ c: [0, 1.594, .094], r: [.013, .006], h: cb }, { c: [0, 1.603, .102], r: [.0155, .0135], h: cb }, { c: [0, 1.618, .1], r: [.0095, .0105], h: cb }, { c: [0, 1.65, .092], r: [.0065, .005], h: cb }], 6, Z.CABEZA);
  let k = m.marca(); m.tubo([{ c: [.074, 1.602, -.006], r: [.006, .009], h: cb }, { c: [.081, 1.622, -.01], r: [.0085, .016], h: cb }, { c: [.081, 1.643, -.013], r: [.008, .017], h: cb }, { c: [.076, 1.655, -.013], r: [.004, .009], h: cb }], 6, Z.CABEZA); m.espejo(k);
  // Torso
  const P = H.PELVIS, C = H.CINTURA, E = H.PECHO;
  m.tubo([{ c: [0, .855, .002], r: [.118, .088], h: [P] }, { c: [0, .885, .001], r: [.158, .108], h: [P] }, { c: [0, .94, -.004], r: [.168, .118], h: [P] }, { c: [0, 1.0, -.002], r: [.158, .112], h: [P, C, .35] }, { c: [0, 1.06, .002], r: [.151, .108], h: [C, P, .35] }, { c: [0, 1.13, .004], r: [.154, .109], h: [C, E, .35] }, { c: [0, 1.22, .003], r: [.168, .119], h: [E, C, .3] }, { c: [0, 1.31, .001], r: [.181, .126], h: [E] }, { c: [0, 1.375, -.004], r: [.184, .119], h: [E] }, { c: [0, 1.42, -.009], r: [.163, .1], h: [E] }, { c: [0, 1.452, -.012], r: [.112, .078], h: [E] }, { c: [0, 1.472, -.013], r: [.066, .066], h: [E] }].map((a) => ({ e: 2.5, ...a })), seg, Z.TORSO, 0, { tapas: 'abajo' });
  // Brazo izquierdo y mano
  k = m.marca(); const A = H.BRAZO_I, F = H.ANTE_I, M = H.MANO_I;
  m.tubo([{ c: [.146, 1.449, -.012], r: [.012, .016], h: [E, A, .5] }, { c: [.152, 1.441, -.012], r: [.034, .042], h: [E, A, .55] }, { c: [.164, 1.418, -.012], r: [.049, .06], h: [A, E, .35] }, { c: [.178, 1.38, -.012], r: [.052, .063], h: [A] }, { c: [.195, 1.33, -.012], r: [.047, .054], h: [A] }, { c: [.205, 1.24, -.013], r: [.043, .049], h: [A] }, { c: [.213, 1.175, -.014], r: [.04, .045], h: [A, F, .25] }, { c: [.217, 1.14, -.014], r: [.0385, .043], h: [F, A, .3] }, { c: [.223, 1.08, -.01], r: [.038, .043], h: [F] }, { c: [.233, .985, -.004], r: [.031, .035], h: [F] }, { c: [.24, .915, 0], r: [.0255, .029], h: [F] }, { c: [.241, .9, 0], r: [.022, .026], h: [F] }], 9, Z.MANGA, 0, { tapas: 'abajo' });
  m.tubo([{ c: [.241, .915, 0], r: [.018, .025], h: [F, M, .5] }, { c: [.243, .885, .002], r: [.018, .034], h: [M] }, { c: [.245, .845, .004], r: [.0185, .041], h: [M] }, { c: [.244, .805, .006], r: [.017, .038], h: [M] }, { c: [.24, .765, .008], r: [.0135, .031], h: [M] }, { c: [.236, .738, .009], r: [.008, .02], h: [M] }], 7, Z.PIEL);
  m.tubo([{ c: [.236, .875, .03], r: [.01, .012], h: [M] }, { c: [.232, .842, .05], r: [.0105, .0125], h: [M] }, { c: [.23, .812, .056], r: [.008, .009], h: [M] }], 5, Z.PIEL); m.espejo(k);
  // Pierna izquierda y zapato
  k = m.marca(); const Q = H.MUSLO_I, G = H.PIERNA_I, D = H.PIE_I;
  m.tubo([{ c: [.078, .94, -.004], r: [.082, .1], h: [P] }, { c: [.086, .885, -.002], r: [.081, .098], h: [P, Q, .5] }, { c: [.091, .82, .001], r: [.0785, .092], h: [Q] }, { c: [.095, .7, .004], r: [.0695, .08], h: [Q] }, { c: [.099, .57, .006], r: [.0585, .066], h: [Q] }, { c: [.1, .51, .007], r: [.055, .061], h: [Q, G, .4] }, { c: [.1, .46, .003], r: [.052, .058], h: [G, Q, .25] }, { c: [.101, .37, -.007], r: [.0505, .059], h: [G] }, { c: [.102, .24, -.008], r: [.042, .048], h: [G] }, { c: [.103, .13, -.008], r: [.0365, .042], h: [G] }, { c: [.103, .07, -.006], r: [.0375, .044], h: [G, D, .4] }], 10, Z.PIERNA, 0, { tapas: false });
  m.tubo([{ c: [.103, .05, -.088], r: [.022, .03], h: [D] }, { c: [.103, .054, -.075], r: [.034, .05], h: [D] }, { c: [.103, .056, -.03], r: [.041, .056], h: [D] }, { c: [.103, .052, .03], r: [.043, .052], h: [D] }, { c: [.105, .041, .08], r: [.0465, .041], h: [D] }, { c: [.105, .032, .13], r: [.044, .032], h: [D] }, { c: [.104, .026, .165], r: [.034, .026], h: [D] }, { c: [.103, .02, .183], r: [.016, .014], h: [D] }].map((a) => ({ e: 2.8, ...a })), 9, Z.ZAPATO, 0, { eje: 'z' }); m.espejo(k);
  // Pelo: capas sobre la cabeza con borde propio. f, l, a: altura del borde adelante, al lado y atrás
  const capa = (vari, { f, l, a, g, gt = g, z = Z.PELO, filas = 5, techo = 1.756, cae = 0, ancho = 1 }) => {
    const i0 = m.n, S = esc < 1 ? 8 : 14; if (esc < 1) filas = 3; for (let j = 0; j <= filas; j++) for (let i = 0; i < S; i++) { const t = (i / S) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), bo = c > 0 ? l + (f - l) * c ** 1.4 : l + (a - l) * (-c) ** 1.2, u = j / filas, y = bo + (techo + gt - bo) * Math.sin(u * 1.5708) ** .9, yc = Math.min(1.7555, Math.max(1.505, bo + (1.7555 - bo) * Math.sin(u * 1.5708) ** .9)), [rx, rz, zc] = enCabeza(yc), gg = g * (j === 0 ? .55 : 1) + (gt - g) * u, bajo = y < 1.56 ? (1.56 - y) : 0; const ex = 2 / 2.25, uu = Math.sign(s) * Math.abs(s) ** ex, vv = Math.sign(c) * Math.abs(c) ** ex; m.P.push(uu * (Math.max(rx, bajo ? .062 : 0) + gg) * ancho * (1 + bajo * cae), y, zc + vv * (Math.max(rz, bajo ? .078 : 0) + gg) - bajo * .1); m.O.push(uu, 0, vv); m.B.push(H.CABEZA, H.PECHO, Math.min(.75, bajo * 5), 0); m.Z.push(z, vari); }
    for (let j = 0; j < filas; j++) for (let i = 0; i < S; i++) { const q = i0 + j * S + i, w = i0 + j * S + (i + 1) % S; m.I.push(q, w, w + S, q, w + S, q + S); }
    const t = m.n, [, , zc] = enCabeza(1.7555); m.P.push(0, techo + gt + .002, zc); m.O.push(0, 0, 0); m.B.push(H.CABEZA, H.CABEZA, 0, 0); m.Z.push(z, vari); for (let i = 0; i < S; i++) m.I.push(i0 + filas * S + i, i0 + filas * S + (i + 1) % S, t);
  };
  capa(PELO.CORTO, { f: 1.706, l: 1.652, a: 1.555, g: .008, gt: .016 }); capa(PELO.CANOSO, { f: 1.722, l: 1.648, a: 1.56, g: .006, gt: .009 });
  capa(PELO.SOPAIPILLA, { f: 1.7, l: 1.69, a: 1.665, g: .004, gt: .034 }); capa(PELO.RIZADO, { f: 1.7, l: 1.62, a: 1.53, g: .034, gt: .045 });
  capa(PELO.LARGO, { f: 1.712, l: 1.44, a: 1.3, g: .017, gt: .018, cae: .9 }); capa(PELO.MELENA, { f: 1.69, l: 1.53, a: 1.5, g: .018, gt: .022, cae: .6 }); capa(PELO.TOMATE, { f: 1.708, l: 1.65, a: 1.56, g: .009, gt: .013 }); m.tubo([[1.7, .012], [1.712, .032], [1.735, .04], [1.76, .033], [1.774, .012]].map(([y, r]) => ({ c: [0, y, -.098], r: [r, r], h: cb })), 9, Z.PELO, PELO.TOMATE);
  // Gorros
  capa(PELO.JOCKEY, { f: 1.69, l: 1.678, a: 1.665, g: .014, gt: .02, z: Z.GORRO }); m.tubo([{ c: [0, 1.688, .06], r: [.074, .012], h: cb }, { c: [0, 1.692, .1], r: [.072, .009], h: cb }, { c: [0, 1.683, .15], r: [.05, .006], h: cb }, { c: [0, 1.678, .168], r: [.02, .004], h: cb }], 10, Z.GORRO, PELO.JOCKEY, { eje: 'z' }); capa(PELO.JOCKEY, { f: 1.66, l: 1.645, a: 1.565, g: .005, gt: -.02 });
  capa(PELO.GORRO, { f: 1.682, l: 1.655, a: 1.615, g: .016, gt: .034, z: Z.GORRO }); capa(PELO.CASCO, { f: 1.682, l: 1.675, a: 1.66, g: .03, gt: .05, z: Z.GORRO }); m.tubo([{ c: [0, 1.684, .002], r: [.112, .138], h: cb }, { c: [0, 1.69, .002], r: [.1, .124], h: cb }], 18, Z.GORRO, PELO.CASCO); capa(PELO.MOTO, { f: 1.665, l: 1.515, a: 1.51, g: .035, gt: .04, z: Z.GORRO });
  capa(PELO.QUEPI, { f: 1.692, l: 1.685, a: 1.672, g: .012, gt: .004, z: Z.GORRO }); m.tubo([{ c: [0, 1.712, -.004], r: [.09, .11], h: cb }, { c: [0, 1.745, .006], r: [.118, .138], h: cb }, { c: [0, 1.76, .004], r: [.112, .13], h: cb }, { c: [0, 1.768, 0], r: [.04, .05], h: cb }], 16, Z.GORRO, PELO.QUEPI); m.tubo([{ c: [0, 1.688, .07], r: [.074, .009], h: cb }, { c: [0, 1.678, .125], r: [.062, .006], h: cb }, { c: [0, 1.666, .148], r: [.02, .003], h: cb }], 10, Z.EXTRA, PELO.QUEPI, { eje: 'z' }); capa(PELO.QUEPI, { f: 1.66, l: 1.645, a: 1.565, g: .004, gt: -.02 });
  m.tubo([{ c: [0, 1.7, -.004], r: [.215, .225], h: cb }, { c: [0, 1.707, -.004], r: [.21, .22], h: cb }, { c: [0, 1.708, -.004], r: [.094, .115], h: cb }, { c: [0, 1.775, -.006], r: [.084, .104], h: cb }, { c: [0, 1.785, -.006], r: [.075, .095], h: cb }], 20, Z.GORRO, PELO.CHUPALLA); capa(PELO.CHUPALLA, { f: 1.67, l: 1.645, a: 1.555, g: .006, gt: -.02 });
  // Prendas con volumen propio (variante 100 + prenda)
  const X = 100; m.tubo([{ c: [0, 1.395, -.105], r: [.085, .02], h: [E] }, { c: [0, 1.43, -.112], r: [.1, .034], h: [E] }, { c: [0, 1.475, -.095], r: [.096, .036], h: [E] }, { c: [0, 1.5, -.07], r: [.078, .022], h: [E] }], 10, Z.EXTRA, X + ROPA.POLERON);
  m.tubo([{ c: [0, 1.45, -.01], r: [.078, .08], h: [E] }, { c: [0, 1.5, -.008], r: [.07, .075], h: [E, H.CABEZA, .3] }, { c: [0, 1.507, -.008], r: [.06, .065], h: [E, H.CABEZA, .3] }], 12, Z.EXTRA, X + ROPA.PARKA, { tapas: false });
  m.tubo([{ c: [0, 1.1, .004], r: [.17, .126], h: [C, E, .4], e: 2.6 }, { c: [0, 1.22, .003], r: [.186, .137], h: [E], e: 2.6 }, { c: [0, 1.36, -.002], r: [.186, .138], h: [E], e: 2.6 }, { c: [0, 1.43, -.01], r: [.14, .1], h: [E], e: 2.6 }], 14, Z.EXTRA, X + ROPA.POLICIA, { tapas: false });
  // Falda (variante 120) y mochila (121)
  const f0 = m.n; m.tubo([{ c: [0, 1.0, 0], r: [.16, .115], h: [P, C, .35] }, { c: [0, .92, 0], r: [.183, .137], h: [P] }, { c: [0, .8, .004], r: [.198, .158], h: [P] }, { c: [0, .66, .008], r: [.214, .175], h: [P] }, { c: [0, .55, .01], r: [.226, .187], h: [P] }], 16, Z.FALDA, 120, { tapas: false, inv: true }); for (let i = f0; i < m.n; i++) if (m.P[i * 3 + 1] < .9) { const x = m.P[i * 3], y = m.P[i * 3 + 1]; m.B[i * 4 + 1] = x > 0 ? Q : H.MUSLO_D; m.B[i * 4 + 2] = Math.min(.8, (.92 - y) * 2.6) * Math.min(1, Math.abs(x) / .07); }
  m.tubo([{ c: [0, 1.1, -.175], r: [.13, .055], h: [E], e: 3.5 }, { c: [0, 1.12, -.185], r: [.14, .07], h: [E], e: 3.5 }, { c: [0, 1.36, -.18], r: [.135, .066], h: [E], e: 3.5 }, { c: [0, 1.42, -.165], r: [.1, .045], h: [E], e: 3.5 }], 10, Z.EXTRA, 121);
  return m.geo();
}

// ---------------------------------------------------------------- material
const COLS = 56, VP = /* glsl */`
attribute vec3 aO; attribute vec4 aB; attribute vec2 aZ; uniform highp sampler2D uGente; uniform vec2 uFila; varying vec3 vR; flat varying float vZ; flat varying int vId;
#define FILA (int(uFila.x)+int(uFila.y)*gl_InstanceID)
mat4 hueso(int b){ vec4 a=texelFetch(uGente,ivec2(b*3,FILA),0),c=texelFetch(uGente,ivec2(b*3+1,FILA),0),d=texelFetch(uGente,ivec2(b*3+2,FILA),0); return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.); }
float dato(int i){ return texelFetch(uGente,ivec2(48+i,FILA),0).a; }`;
const V = /* glsl */`{
  vId=FILA; vR=position; vZ=aZ.x; int z=int(aZ.x+.5); float va=aZ.y, pelo=dato(0), ropa=dato(1), manga=dato(3), pierna=dato(4), masa=dato(5), ex=dato(6); bool ver=true;
  if(z==6||z==7||(z==8&&va<100.)) ver=abs(va-pelo)<.5; else if(va>119.5&&va<120.5) ver=pierna>1.5; else if(va>120.5) ver=mod(floor(ex/2.),2.)>.5; else if(va>99.5) ver=abs(va-100.-ropa)<.5;
  vec3 q=position; float mujer=mod(ex,2.), y=q.y;
  if(z==2||(z==8&&va>99.5&&va<119.5)){ float inf=ropa==2.?.026:ropa==1.?.013:ropa==3.||ropa==5.?.009:.003; inf*=smoothstep(.87,.93,y)*smoothstep(1.475,1.42,y); inf+=masa*(.05*exp(-pow((y-1.07)/.13,2.))*(q.z>0.?1.35:.7)+.018*smoothstep(1.46,1.3,y)); inf+=mujer*(-.017*exp(-pow((y-1.09)/.08,2.))-.012*smoothstep(1.24,1.4,y)+.008*exp(-pow((y-.92)/.06,2.))+(q.z>0.?.03*exp(-pow((y-1.29)/.05,2.))*smoothstep(.02,.07,abs(q.x))*smoothstep(.17,.1,abs(q.x)):0.)); q+=aO*inf; }
  else if(z==3){ float corte=manga<.25?1.02+9.:manga<.75?1.235:.93; float cub=step(corte,y); q+=aO*(cub*(ropa==2.?.02:ropa==1.?.012:manga<.75?.012:.005)+masa*.008-mujer*.007); }
  else if(z==4){ float larga=pierna<.5?1.:0.; float corta=pierna>.5&&pierna<1.5?step(.44,y):0.; q+=aO*(larga*mix(.012,.002,mujer)*smoothstep(.95,.8,y)+corta*.016+masa*.012*smoothstep(.4,.8,y)-(1.-max(larga,corta))*.004); }
  else if(z==9) q+=aO*(masa*.03);
  int a=int(aB.x+.5), b=int(aB.y+.5); mat4 m=hueso(a)*(1.-aB.z)+hueso(b)*aB.z; miPos=(m*vec4(q,1.)).xyz; miNor=mat3(m)*normal; if(!ver) miPos=vec3(0.,-4000.,0.);
}`;
const FP = /* glsl */`uniform highp sampler2D uGente; varying vec3 vR; flat varying float vZ; flat varying int vId;
vec4 fi(int i){ return texelFetch(uGente,ivec2(48+i,vId),0); }`;
const FR = /* glsl */`{
  int z=int(vZ+.5); vec3 r=vR; vec4 kp=fi(0),kh=fi(1),k1=fi(2),k2=fi(3),kl=fi(4),kz=fi(5),kx=fi(6); float ropa=kh.a, pat=k1.a, manga=k2.a, pierna=kl.a, ex=kx.a; vec3 piel=kp.rgb,c=piel; float ax=abs(r.x); vec4 no=texture2D(uRuido,r.xy*1.9+r.z*1.3+float(vId)*.137);
  bool torso=z==2, brazo=z==3; float mujer=mod(ex,2.);
  if(z==1){ // cara
    c=piel*(.93+.14*no.a); float fr=smoothstep(.02,.06,r.z);
    float cierre=step(.985,fract(uT*.23+float(vId)*.37)); vec2 e=vec2(ax-.0305,r.y-1.6435); float d=length(e/vec2(.0136,(e.y>0.?.0058:.0064)*(1.-cierre*.95)));
    c*=1.-.25*fr*exp(-dot(e*vec2(38.,60.),e*vec2(38.,60.))*1.4); c=mix(c,vec3(.78,.76,.73),fr*smoothstep(1.05,.85,d)); float ir=length(vec2(ax-.030,r.y-1.643)); c=mix(c,vec3(.07,.035,.02),fr*smoothstep(1.,.9,d)*smoothstep(.0068,.0056,ir)); c=mix(c,vec3(.6),fr*smoothstep(.0016,.0008,length(vec2(ax-.0285,r.y-1.6458)))*(1.-cierre));
    c=mix(c,vec3(.03,.02,.015),fr*step(0.,e.y)*smoothstep(.22,.1,abs(d-1.06))*(.55+.4*mujer));
    float cy=1.6635+.004*smoothstep(.012,.03,ax)-.1*max(0.,ax-.036); c=mix(c,kh.rgb*.75,fr*smoothstep(.0042,.0026,abs(r.y-cy))*smoothstep(.011,.015,ax)*smoothstep(.05,.044,ax)*(.9-.35*mujer));
    float abre=kx.g; vec2 b=vec2(ax,r.y-1.5665); float bo=length(b/vec2(.0215,.0052+.01*abre)); c=mix(c,mix(piel*vec3(.74,.45,.42),vec3(.5,.09,.09),mujer*.6),fr*smoothstep(1.1,.8,bo)); c=mix(c,vec3(.05,.01,.01),fr*smoothstep(1.,.6,length(b/vec2(.017,.0012+.0085*abre))));
    c*=1.-.3*fr*exp(-pow((r.y-1.592)/.005,2.))*smoothstep(.018,.0,ax); float ba=kx.r; if(ba>.01){ float zb=smoothstep(1.592,1.575,r.y+.55*max(0.,.05-ax)*step(ba,.5))*smoothstep(-.03,.0,r.z)+smoothstep(.0055,.0035,abs(r.y-1.581+ax*.12))*fr*smoothstep(.03,.022,ax)*step(.45,ba); c=mix(c,kh.rgb,clamp(zb,0.,1.)*ba*(.6+.5*no.g)*(1.-fr*smoothstep(1.3,.95,bo))); }
    if(kp.a<.5) c=mix(c,kh.rgb,.0); c=mix(c,piel*vec3(1.08,.86,.8),.25*fr*exp(-pow(length(vec2(ax-.042,r.y-1.605))/.02,2.)));
    if(mod(floor(ex/4.),2.)>.5){ vec2 g=vec2(ax-.031,r.y-1.642); float l=max(abs(g.x)/.019,abs(g.y)/.0135); c=mix(c,vec3(.02),fr*smoothstep(1.25,1.1,l)); if(l<.95&&fr>.5){ c=vec3(.03,.035,.04); brillo=.3; rugo=.1; } }
    rugo=.7; }
  else if(z==0) c=piel*(.92+.16*no.a);
  else if(torso||brazo||(z==8&&ropa<9.5&&kp.a<20.&&vR.y<1.52)){
    vec3 a=k1.rgb,b=k2.rgb; c=a; float th=r.y;
    if(torso&&th<.905){ c=kl.rgb; }
    else {
      if(pat>.5&&pat<1.5) c=mix(a,b,step(.5,fract(th*13.))); else if(pat>1.5&&pat<2.5) c=mix(a,b,step(.5,fract(r.x*11.+.25))); else if(pat>2.5&&pat<3.5) c=r.x>0.?a:b; else if(pat>3.5&&pat<4.5){ vec2 g=step(.62,fract(vec2(r.x+r.z,th)*15.)); c=mix(a,b,(g.x+g.y)*.42); } else if(pat>4.5&&pat<5.5) c=mix(a,b,smoothstep(.075,.065,abs(th-1.27))*step(ax,.2)); else if(pat>5.5&&pat<6.5) c=brazo?b:a; else if(pat>6.5&&pat<7.5) c=mix(a,b,step(.0,r.z)*smoothstep(.05,.045,length(vec2(r.x,th-1.29))*(1.+.3*sin(atan(r.x,th-1.29)*5.))));
      if(ropa==1.||ropa==2.){ if(torso&&r.z>0.) c=mix(c,vec3(.03),smoothstep(.0045,.003,ax)); if(ropa==2.) c*=.72+.28*smoothstep(0.,.28,abs(fract(th*9.5)-.5)*2.); if(torso&&r.z>.0&&th<1.08) c*=1.-.35*smoothstep(.006,.003,abs(ax-.045-(1.08-th)*.35)); }
      if(ropa==3.&&torso&&r.z>0.){ float v=(th-1.12)*.32; if(ax<v){ c=vec3(.62,.63,.65); if(ax<.016+.01*smoothstep(1.4,1.15,th)) c=b; } else if(ax<v+.03) c=a*.75; c=mix(c,vec3(.02),smoothstep(.006,.004,length(vec2(r.x-.012,mod(th,.09)-.045)))*step(th,1.12)); }
      if(ropa==4.&&torso&&r.z>0.){ c=mix(c,vec3(.5),smoothstep(.004,.003,length(vec2(r.x,mod(th,.075)-.037)))); c*=1.-.3*smoothstep(.012,.008,abs(ax-.0))*.4; }
      if(ropa==5.){ c=z==8?vec3(.012,.02,.014):vec3(.028,.052,.03); if(z==8&&r.z>.0){ float bn=smoothstep(.034,.032,abs(th-1.31))*step(ax,.12); c=mix(c,vec3(.6),bn*step(.5,fract(r.x*42.))*step(abs(th-1.31),.018)); } if(z==8&&r.z<0.&&abs(th-1.32)<.03&&ax<.13) c=mix(c,vec3(.62),step(.45,fract(r.x*34.))*step(abs(th-1.32),.02)); if(brazo&&abs(th-1.3)<.03) c=mix(c,vec3(.5,.36,.05),.8); }
      if(ropa==6.){ if(torso){ c=mix(vec3(.75,.22,.02),vec3(.7),smoothstep(.022,.02,abs(th-1.1))+smoothstep(.022,.02,abs(ax-.09))*step(1.1,th)); } }
      if(ropa==7.&&torso){ float dl=step(0.,r.z)*step(ax,.115+.02*step(th,1.15))*step(th,1.36); c=mix(c,b,dl); c=mix(c,b,step(.985,1.-abs(ax-.075)*.9)*step(1.3,th)*step(0.,r.z)); }
      if(ropa==8.){ if(torso&&r.z<0.) { vec2 g=vec2(ax-.045,th-1.26); c=mix(c,vec3(.8),step(abs(abs(g.x)-.0),.012)*step(abs(g.y),.07)); } }
      if(brazo){ float co=manga<.25?10.:manga<.75?1.235:.93; if(th<co) c=piel*(.93+.12*no.a); else if(th<co+.018) c*=.8; }
      if(torso&&th>1.445&&ropa!=3.) c*=.86; if(torso&&th<.925) c*=.82;
    }
    c*=.82+.3*no.r+.14*(no.a-.5); if(z==8&&ropa==1.) c=a*.8*(.85+.3*no.r); }
  else if(z==8){ c=fi(2).rgb*.35; if(kp.a>8.5&&kp.a<9.5) { c=vec3(.01); brillo=.2; rugo=.2; } if(r.y<1.45) c=kx.b>.5?vec3(.05,.1,.25):vec3(.12,.12,.13); }
  else if(z==4){ c=kl.rgb*(.8+.34*no.r); if(pierna>.5&&(pierna>1.5||r.y<.44)){ c=piel*(.92+.14*no.a); if(mujer>.5&&kx.b>.5) c=mix(c,vec3(.02),.8); } else { c*=1.-.25*smoothstep(.006,.003,abs(ax-.16))*step(.2,r.y); c*=.85+.15*smoothstep(.0,.08,ax); if(r.y<.075) c*=.7; } }
  else if(z==9){ c=(ropa==9.?k1.rgb:kl.rgb)*(.75+.35*no.r)*(.8+.2*smoothstep(0.,.5,abs(fract(atan(r.x,r.z)*3.5)-.5))); if(!gl_FrontFacing) c*=.3; }
  else if(z==5){ c=kz.rgb; if(r.y<.02) c=mix(vec3(.6),kz.rgb,step(.5,fract(kz.r*91.))*.8); else { c*=.85+.25*no.r; if(r.z>.03&&r.z<.1&&ax<.125&&ax>.085) c=mix(c,vec3(.6),step(.55,fract(r.z*62.))*.55); } }
  else if(z==6){ c=kh.rgb*(.55+.75*texture2D(uRuido,vec2(atan(r.x,r.z)*2.6,r.y*.8)).g); brillo=.04; rugo=.5; }
  else if(z==7){ c=k2.rgb; if(kp.a>6.5&&kp.a<7.5) c*=.75+.35*step(.5,fract(atan(r.x,r.z)*9.)); if(kp.a>7.5&&kp.a<8.5||kp.a>12.5){ brillo=.08; rugo=.25; if(kp.a>12.5&&r.z>.03&&r.y>1.6&&r.y<1.7){ c=vec3(.01); brillo=.35; rugo=.05; } } if(kp.a>8.5&&kp.a<9.5){ c=vec3(.028,.052,.03); if(r.y<1.7&&r.y>1.68) c=vec3(.01); if(r.z>.08&&length(vec2(r.x,r.y-1.722))<.014) c=vec3(.6,.42,.08); } if(kp.a>9.5&&kp.a<10.5) c=r.y<1.72&&ax<.1&&r.y>1.708?vec3(.02):vec3(.62,.47,.24)*(.8+.3*fract(r.x*60.+r.z*40.)); if(kp.a>5.5&&kp.a<6.5&&r.z>.07&&r.y>1.7) c=mix(c,k1.rgb,step(length(vec2(r.x,r.y-1.725)),.018)); }
  float ao=.72+.28*smoothstep(0.,.25,abs(r.y-1.35)+ax*.9); if(z==3||z==2) c*=mix(1.,ao,.4); diffuseColor.rgb=c; }`;

// ---------------------------------------------------------------- poses
export const Q = 52; // 16 huesos x (x,y,z) + desplazamiento de la pelvis (x,y,z) + boca
const s = Math.sin, c = Math.cos, rui = (t, k) => s(t * 1.13 + k * 7.1) * .5 + s(t * 2.37 + k * 3.3) * .3 + s(t * .53 + k) * .2;
const pon = (p, b, x, y = 0, z = 0) => { p[b * 3] = x; p[b * 3 + 1] = y; p[b * 3 + 2] = z; };
const lados = [[4, 5, 6, 10, 11, 12, 1], [7, 8, 9, 13, 14, 15, -1]];
/** Todas las poses escriben en p (Float32Array de Q). e: {t, fase, v, a, k} */
export const POSES = {
  quieto(p, { t = 0, k = 0 }) {
    const r = s(t * 1.7 + k) * .012, w = rui(t * .35, k) * .06; pon(p, 0, 0, w * .5, w * .4); pon(p, 1, r, -w * .3, -w * .4); pon(p, 2, .03 + r, 0, 0); pon(p, 3, .02 + rui(t * .5, k + 2) * .06, rui(t * .28, k + 4) * .35, 0); for (const [a, f, m, q, g, d, l] of lados) { pon(p, a, .03 + r, 0, l * .06); pon(p, f, -.16 + r, 0, 0); pon(p, m, 0, 0, 0); pon(p, q, -.02 - l * w * .5, l * .12, l * .035 - w * .4); pon(p, g, .04 + Math.max(0, l * w), 0, 0); pon(p, d, -.02, l * .14, -l * .02); }
    p[48] = w * .25; p[49] = -.008; p[50] = 0;
  },
  andar(p, { fase = 0, v = 1.4, k = 0 }) {
    const co = Math.min(1, Math.max(0, (v - 2) / 2.6)), a = .26 + v * .105 - co * .1 * Math.max(0, v - 4) * .45, inc = .03 + co * .15 + Math.max(0, v - 5) * .02; pon(p, 0, inc * .5, s(fase) * .1, c(fase) * .03); pon(p, 1, inc * .5, -s(fase) * .12, -c(fase) * .03); pon(p, 2, inc * .4, -s(fase) * .14, 0); pon(p, 3, -inc * .9, s(fase) * .12, 0);
    for (const [b, f, m, q, g, d, l] of lados) { const h = fase + (l > 0 ? 0 : Math.PI), sn = s(h), cs = c(h), fl = Math.max(0, cs) ** 1.2; const mu = -a * sn * (sn > 0 ? 1.12 : .82) - co * .16 - fl * co * .25, ro = .08 + fl * (.72 + co * 1.05) + Math.max(0, -sn) * co * .12; pon(p, q, mu, 0, l * .02); pon(p, g, ro, 0, 0); pon(p, d, -mu * .35 - ro * .42 + Math.max(0, -sn) ** 3 * (.42 + co * .2) - .02, l * .08, 0); pon(p, b, a * sn * (.72 + co * .55) + co * .12, 0, l * (.07 + co * .06)); pon(p, f, -(.2 + co * 1.28) - Math.max(0, -sn) * .22 * (1 - co), 0, 0); pon(p, m, -.05, 0, 0); }
    p[48] = c(fase) * .012; p[49] = -.02 - co * .03 + Math.abs(c(fase)) * (.022 + co * .05); p[50] = 0;
  },
  aire(p, { v = 0, t = 0 }) { pon(p, 0, .1); pon(p, 1, .06); pon(p, 2, .04); pon(p, 3, -.1); const u = Math.max(-1, Math.min(1, v / 5)); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -.35 - u * .3 + s(t * 9) * .1 * (u < -.5 ? 1 : 0), 0, l * (.75 + (u < 0 ? .5 : 0))); pon(p, f, -.6); pon(p, m, 0); pon(p, q, l > 0 ? -.75 : -.15, 0, l * .06); pon(p, g, l > 0 ? 1.1 : .55); pon(p, d, .3); } p[48] = p[49] = p[50] = 0; },
  agachado(p, { t = 0 }) { pon(p, 0, .55); pon(p, 1, .35); pon(p, 2, .3); pon(p, 3, .2, rui(t * 2, 1) * .2); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -2.3, 0, l * .35); pon(p, f, -2.1, 0, -l * .4); pon(p, m, 0); pon(p, q, -2.05, 0, l * .12); pon(p, g, 2.2); pon(p, d, -.6); } p[48] = 0; p[49] = -.52 + s(t * 14) * .004; p[50] = -.06; },
  manosArriba(p, e) { POSES.quieto(p, e); for (const [b, f, m, , , , l] of lados) { pon(p, b, -.25, 0, l * 2.45); pon(p, f, -.5, 0, l * .3); pon(p, m, 0); } },
  manejar(p, { a = 0, k = 0, t = 0 }) { pon(p, 0, -.32); pon(p, 1, .1); pon(p, 2, .1); pon(p, 3, .12, -a * .35 + rui(t * .3, k) * .1); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -.92 - l * a * .35, 0, l * .02 - a * .12); pon(p, f, -.72 + l * a * .25, 0, -l * .22); pon(p, m, -.1); pon(p, q, -1.22, 0, l * .1); pon(p, g, 1.12); pon(p, d, .1); } p[48] = 0; p[49] = -.42; p[50] = 0; },
  copiloto(p, e) { POSES.manejar(p, e); for (const [b, f, m, , , , l] of lados) { pon(p, b, -.35, 0, l * .05); pon(p, f, -1, 0, -l * .3); pon(p, m, 0); } },
  moto(p, { a = 0 }) { pon(p, 0, .32, 0, 0); pon(p, 1, .22); pon(p, 2, .1); pon(p, 3, -.45, -a * .2); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -1.35 - l * a * .2, 0, l * .16); pon(p, f, -.3, 0, -l * .15); pon(p, m, -.2); pon(p, q, -1.55, 0, l * .26); pon(p, g, 1.6); pon(p, d, .05); } p[48] = 0; p[49] = -.14; p[50] = 0; },
  sentado(p, { t = 0, k = 0 }) { pon(p, 0, -.12); pon(p, 1, .06); pon(p, 2, .06); pon(p, 3, .05, rui(t * .3, k) * .5); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -.38, 0, l * .06); pon(p, f, -.95, 0, -l * .35); pon(p, m, 0); pon(p, q, -1.46, 0, l * .1); pon(p, g, 1.45); pon(p, d, 0); } p[48] = 0; p[49] = -.46; p[50] = 0; },
  hablar(p, e) { POSES.quieto(p, e); const { t = 0, k = 0 } = e; for (const [b, f, m, , , , l] of lados) { const u = rui(t * 1.9, k + l), w = Math.max(0, rui(t * .6, k + l * 3) + .35); pon(p, b, .03 - .55 * w - u * .12 * w, 0, l * (.08 + .22 * w)); pon(p, f, -.2 - 1.05 * w + u * .35 * w, 0, 0); pon(p, m, u * .2, 0, 0); } p[H.CABEZA * 3] += rui(t * 2.6, k) * .07; p[H.CABEZA * 3 + 1] *= .35; p[51] = Math.max(0, s(t * 13 + k) * .6 + s(t * 7.7) * .5); },
  telefono(p, e) { POSES.quieto(p, e); pon(p, 7, -.55, 0, -.42); pon(p, 8, -2.35, 0, .28); pon(p, 9, 0, 0, 0); p[H.CABEZA * 3 + 2] = -.12; p[51] = Math.max(0, s(e.t * 11) * .5); },
  celular(p, e) { POSES.quieto(p, e); pon(p, 7, -.5, 0, .1); pon(p, 8, -1.55, 0, .4); pon(p, 9, -.2); pon(p, 3, .42, .06); },
  brazosCruzados(p, e) { POSES.quieto(p, e); for (const [b, f, m, , , , l] of lados) { pon(p, b, -.62, 0, -l * .1); pon(p, f, -1.55, 0, -l * (1.05 + (l > 0 ? .1 : 0))); pon(p, m, 0); } },
  saludar(p, e) { POSES.quieto(p, e); pon(p, 7, -.4, 0, -2.3); pon(p, 8, -.45, 0, s(e.t * 9) * .4); },
  apuntar(p, { a = 0, k = 1, t = 0 }) { POSES.quieto(p, { t }); pon(p, 1, 0, -.12, 0); pon(p, 2, -a * .35, -.16, 0); pon(p, 3, -a * .4, .26, 0); pon(p, 7, -1.5 - a * .65 - k * .0, 0, .2); pon(p, 8, -.1); pon(p, 9, 0); pon(p, 4, -1.25 - a * .6, 0, -.55); pon(p, 5, -.62, 0, -.3); pon(p, 10, -.12, .1, .08); pon(p, 13, .1, -.1, -.1); },
  golpe(p, { a = 0, k = 0 }) { // a: avance 0..1, k: 0 derecho, 1 izquierdo, 2 patada
    POSES.quieto(p, { t: 0 }); const u = a < .35 ? -(a / .35) * .5 : a < .55 ? -.5 + ((a - .35) / .2) * 1.5 : 1 - (a - .55) / .45, L = k === 1 ? 0 : 1, R = 1 - L, sg = L ? -1 : 1; for (const i of [0, 1]) { const [b, f, , , , , l] = lados[i]; pon(p, b, -.75, 0, l * .1); pon(p, f, -1.95, 0, -l * .15); } pon(p, 0, .06, 0, 0);
    if (k === 2) { const x = Math.max(0, u); pon(p, 13, -1.35 * x + .3 * Math.max(0, -u), 0, 0); pon(p, 14, u < 0 ? 1.3 * -u * 2 : .25, 0, 0); pon(p, 1, -.25 * x); return; }
    const [b, f, , , , , l] = lados[L]; const x = Math.max(0, u); pon(p, b, -.75 - .85 * x + .5 * Math.max(0, -u), 0, l * (.1 - .3 * x)); pon(p, f, -1.95 + 1.85 * x, 0, 0); pon(p, 2, .05, -sg * -.55 * u, 0); pon(p, 1, .04, -sg * -.3 * u, 0); pon(p, 10, -.3); pon(p, 11, .3); pon(p, 13, .2); pon(p, 14, .25); void R; p[49] = -.05;
  },
  batazo(p, { a = 0 }) { POSES.quieto(p, { t: 0 }); const u = a < .4 ? a / .4 : 1 - (a - .4) / .22, g = Math.max(-1.2, Math.min(1, u)); pon(p, 1, .05, -.45 * g, 0); pon(p, 2, .08, -.7 * g, 0); pon(p, 3, 0, .8 * g, 0); pon(p, 7, -1.5 + .2 * g, 0, -.55 * g - .1); pon(p, 8, -.9 - .5 * Math.max(0, g)); pon(p, 4, -1.45, 0, -.75 - .25 * g); pon(p, 5, -.8); pon(p, 10, -.35, 0, .12); pon(p, 11, .35); pon(p, 13, .22, 0, -.12); pon(p, 14, .25); p[49] = -.05; },
  herido(p, { a = 0 }) { POSES.quieto(p, { t: 0 }); const u = s(Math.min(1, a) * Math.PI); pon(p, 1, .35 * u, .2 * u, 0); pon(p, 2, .3 * u, .25 * u, 0); pon(p, 3, .2 * u, .3 * u); for (const [b, f, , , , , l] of lados) { pon(p, b, -.6 * u, 0, l * .3 * u); pon(p, f, -1.4 * u); } pon(p, 10, -.3 * u); pon(p, 11, .5 * u); pon(p, 13, .25 * u); pon(p, 14, .4 * u); p[49] = -.08 * u; },
  caido(p, { k = 0, t = 0 }) { const b = k % 2 ? 1 : -1; pon(p, 0, b * 1.5, 0, 0); pon(p, 1, b * .05, 0, .08); pon(p, 2, .03, .06, 0); pon(p, 3, b * .1, .5); pon(p, 4, -.25 * b, 0, 1.1); pon(p, 5, -.7); pon(p, 7, .2 * b, 0, -.5); pon(p, 8, -1.1); pon(p, 6, 0); pon(p, 9, 0); pon(p, 10, -.15, 0, .16); pon(p, 11, .35); pon(p, 13, b < 0 ? -.5 : .05, 0, -.1); pon(p, 14, .85); pon(p, 12, .4); pon(p, 15, .4); p[48] = 0; p[49] = -.84 + s(t * 1.5) * .004; p[50] = 0; },
  levantar(p, { a = 0 }) { POSES.agachado(p, { t: 0 }); for (const [b, f, , , , , l] of lados) { pon(p, b, -.5, 0, l * .4); pon(p, f, -.4); } pon(p, 0, .5 * (1 - a) + .2); p[49] = -.52 * (1 - a * .7); },
  trepar(p, { a = 0 }) { const u = Math.min(1, a * 1.5); pon(p, 0, .3 * u); pon(p, 1, .1); pon(p, 2, .1); pon(p, 3, -.3); for (const [b, f, m, q, g, d, l] of lados) { pon(p, b, -2.9 + 2.5 * u, 0, l * .12); pon(p, f, -.35 - .5 * (1 - Math.abs(u * 2 - 1))); pon(p, m, 0); pon(p, q, l > 0 ? -1.7 * u : -.2 * u, 0, l * .2 * u); pon(p, g, l > 0 ? 1.6 * u : .5 * u); pon(p, d, .3); } p[48] = p[49] = p[50] = 0; },
  cueca(p, { t = 0, k = 0 }) { const f = t * 7.4; POSES.andar(p, { fase: f, v: 1.5 }); pon(p, 7, -.5 + s(t * 3.7) * .25, 0, -2.35 + s(t * 7.4) * .3); pon(p, 8, -.35 + s(t * 7.4) * .3); if (k % 2) { pon(p, 4, .1, 0, .75); pon(p, 5, -1.55, 0, -.9); } else { pon(p, 4, .55, 0, .3); pon(p, 5, -1.4, 0, -.5); } p[49] += Math.abs(s(f)) * .03; },
  barrer(p, { t = 0 }) { POSES.quieto(p, { t }); const u = s(t * 2.4); pon(p, 0, .1, u * .15); pon(p, 1, .16, u * .2); pon(p, 2, .16, u * .2); pon(p, 3, .3); pon(p, 7, -.75 + u * .15, 0, .25); pon(p, 8, -.75); pon(p, 4, -.95 - u * .15, 0, -.35); pon(p, 5, -.55); },
  escribir(p, { t = 0 }) { POSES.quieto(p, { t }); pon(p, 4, -.6, 0, -.1); pon(p, 5, -1.3, 0, -.25); pon(p, 7, -.7, 0, .15); pon(p, 8, -1.15 + s(t * 11) * .04, 0, .3 + s(t * 7) * .05); pon(p, 3, .4); },
};

// ---------------------------------------------------------------- lote
const _c = new T.Color(), lin = (h) => { _c.set(h); return [_c.r, _c.g, _c.b]; };
const RL = new Float32Array(16 * 9), PL = new Float32Array(16 * 3);
export class Gente {
  constructor(escena, cap = 96, sombra = true) {
    this.cap = cap; this.d = new Float32Array(cap * COLS * 4); this.tx = new T.DataTexture(this.d, COLS, cap, T.RGBAFormat, T.FloatType); this.tx.magFilter = this.tx.minFilter = T.NearestFilter; const un = { uGente: { value: this.tx } };
    this.m = []; this.foco = new T.Vector3(); this.n = this.nl = 0;
    for (const [esc, fila] of [[1, new T.Vector2(0, 1)], [.55, new T.Vector2(cap - 1, -1)]]) {
      const g = armar(esc), u = { ...un, uFila: { value: fila } }, m = new T.Mesh(g, parchar(new T.MeshLambertMaterial({ side: T.DoubleSide }), { clave: 'gente', uniforms: u, vp: VP, v: V, fp: FP, f: FR })); m.customDepthMaterial = parchar(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), { clave: 'gente', uniforms: u, vp: VP, v: V }); m.frustumCulled = false; m.castShadow = sombra && (esc === 1 || sombra === 2); m.receiveShadow = true; m.userData.tris = g.index.count / 3; m.renderOrder = ORDEN_MOVIL; escena.add(m); this.m.push(m);
    }
  }
  /** Comienza un cuadro. Las posiciones se guardan relativas a este punto. */
  abrir(x, y, z) { this.n = this.nl = 0; this.foco.set(Math.round(x), Math.round(y), Math.round(z)); for (const m of this.m) m.position.copy(this.foco); }
  /** Agrega una persona: p = {x,y,z,giro,pose,look,inclina}. Devuelve su fila. */
  poner(p, lejos = false) {
    if (this.n + this.nl >= this.cap) return -1; const i = lejos ? this.cap - 1 - this.nl++ : this.n++, o = i * COLS * 4, d = this.d, q = p.pose, e = p.look.alto; huesos(q);
    const cy = Math.cos(p.giro), sy = Math.sin(p.giro), inc = p.inclina || 0, ci = Math.cos(inc), si = Math.sin(inc), tx = p.x - this.foco.x, ty = p.y - this.foco.y, tz = p.z - this.foco.z;
    for (let b = 0; b < 16; b++) {
      const r = b * 9, t = b * 3, R = REP[b], k = o + b * 12; // M = T * Ry * Rz(inc) * S * [R | pos - R*rep]
      for (let c = 0; c < 4; c++) {
        let x, y, z; if (c < 3) { x = RL[r + c]; y = RL[r + 3 + c]; z = RL[r + 6 + c]; } else { x = PL[t] - (RL[r] * R[0] + RL[r + 1] * R[1] + RL[r + 2] * R[2]); y = PL[t + 1] - (RL[r + 3] * R[0] + RL[r + 4] * R[1] + RL[r + 5] * R[2]); z = PL[t + 2] - (RL[r + 6] * R[0] + RL[r + 7] * R[1] + RL[r + 8] * R[2]); }
        const u = (x * ci - y * si) * e, w = (x * si + y * ci) * e, zz = z * e; d[k + c] = u * cy + zz * sy + (c === 3 ? tx : 0); d[k + 4 + c] = w + (c === 3 ? ty : 0); d[k + 8 + c] = -u * sy + zz * cy + (c === 3 ? tz : 0);
      }
    }
    d.set(p.look.datos, o + 192); d[o + 192 + 24 + 1] = q[51]; return i;
  }
  /** Matriz de mundo de un hueso ya puesto en este cuadro (para objetos en la mano). */
  matriz(i, b, m = new T.Matrix4()) { const k = i * COLS * 4 + b * 12, d = this.d; const R = REP[b]; m.set(d[k], d[k + 1], d[k + 2], d[k + 3], d[k + 4], d[k + 5], d[k + 6], d[k + 7], d[k + 8], d[k + 9], d[k + 10], d[k + 11], 0, 0, 0, 1); const x = m.elements; const px = d[k] * R[0] + d[k + 1] * R[1] + d[k + 2] * R[2] + d[k + 3], py = d[k + 4] * R[0] + d[k + 5] * R[1] + d[k + 6] * R[2] + d[k + 7], pz = d[k + 8] * R[0] + d[k + 9] * R[1] + d[k + 10] * R[2] + d[k + 11]; x[12] = px + this.foco.x; x[13] = py + this.foco.y; x[14] = pz + this.foco.z; return m; }
  cerrar() { this.m.forEach((m, i) => { const n = i ? this.nl : this.n; m.geometry.instanceCount = n; m.visible = n > 0; }); this.tx.needsUpdate = true; }
}
function huesos(q) {
  for (let b = 0; b < 16; b++) {
    const ax = q[b * 3], ay = q[b * 3 + 1], az = q[b * 3 + 2], cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
    const a = cz * cy - sz * sx * sy, b1 = -sz * cx, c1 = cz * sy + sz * sx * cy, d = sz * cy + cz * sx * sy, e = cz * cx, f = sz * sy - cz * sx * cy, g = -cx * sy, h = sx, i = cx * cy, o = b * 9, p = PADRE[b];
    if (p < 0) { RL[o] = a; RL[o + 1] = b1; RL[o + 2] = c1; RL[o + 3] = d; RL[o + 4] = e; RL[o + 5] = f; RL[o + 6] = g; RL[o + 7] = h; RL[o + 8] = i; PL[0] = REP[0][0] + q[48]; PL[1] = REP[0][1] + q[49]; PL[2] = REP[0][2] + q[50]; continue; }
    const r = p * 9; for (let k = 0; k < 3; k++) { const x = RL[r + k * 3], y = RL[r + k * 3 + 1], z = RL[r + k * 3 + 2]; RL[o + k * 3] = x * a + y * d + z * g; RL[o + k * 3 + 1] = x * b1 + y * e + z * h; RL[o + k * 3 + 2] = x * c1 + y * f + z * i; const u = REP[b][0] - REP[p][0], v = REP[b][1] - REP[p][1], w = REP[b][2] - REP[p][2]; PL[b * 3 + k] = PL[p * 3 + k] + x * u + y * v + z * w; }
  }
}

// ---------------------------------------------------------------- apariencia
/** Convierte una descripción en los datos que lee el material. */
export function crearLook(a) {
  const d = new Float32Array(32), f = (i, col, v) => { const k = lin(col); d[i * 4] = k[0]; d[i * 4 + 1] = k[1]; d[i * 4 + 2] = k[2]; d[i * 4 + 3] = v; };
  f(0, a.piel ?? '#c68b63', a.pelo ?? 1); f(1, a.colorPelo ?? '#17100b', a.ropa ?? 0); f(2, a.c1 ?? '#888', a.patron ?? 0); f(3, a.c2 ?? '#eee', a.manga ?? .5); f(4, a.pant ?? '#2a3446', a.pierna ?? 0); f(5, a.zap ?? '#ddd', a.masa ?? 0); d[24] = a.barba ?? 0; d[25] = 0; d[26] = a.medias ?? 0; d[27] = (a.mujer ? 1 : 0) + (a.mochila ? 2 : 0) + (a.lentes ? 4 : 0); return { datos: d, alto: a.alto ?? 1, a };
}
const PIELES = ['#e3b48f', '#d9a47c', '#cf966c', '#c68b63', '#b97b54', '#a96c48', '#93593a', '#e9c3a4', '#6e422c'], PELOS = ['#120c08', '#1c120b', '#2a1a10', '#3b2616', '#0c0908', '#54341d', '#7a5230'], VIVOS = ['#b8322a', '#1f5fa8', '#2d7f4f', '#d59a22', '#f0ede4', '#1b1c20', '#7b3f8c', '#e07b39', '#3f8f9b', '#c94f7c', '#5b6470', '#8a2030'], SOBRIOS = ['#26303d', '#3a3a40', '#5b5650', '#6e6a62', '#20303a', '#46382e', '#7a7468', '#2f3b33'], JEANS = ['#2b3b56', '#1d2636', '#4b5f7f', '#15171c', '#38322c', '#5a5a55', '#6a7f9b'], ZAPS = ['#e8e8e4', '#1a1a1c', '#7a2320', '#30353d', '#5a4030', '#c9ccd2'];
/** Genera una persona al azar. tipo: vecino, oficina, feriante, obrero, joven, mayor, policia, guardia, hincha, o una banda. r: función al azar 0..1 */
export function aspecto(tipo, r, nivel = 0) {
  const de = (l) => l[Math.floor(r() * l.length * .9999)], mujer = tipo === 'policia' ? r() < .25 : tipo === 'obrero' || tipo === 'hincha' ? r() < .12 : ['pericotes', 'wilson', 'dogos'].includes(tipo) ? r() < .2 : r() < .5, a = { mujer, piel: de(nivel === 2 ? PIELES.slice(0, 5) : PIELES), colorPelo: de(PELOS), zap: de(ZAPS), pant: de(JEANS), alto: (mujer ? .93 : .995) + (r() - .5) * .09, masa: r() < .55 ? r() * .35 : r(), manga: .5, barba: !mujer && r() < .4 ? .25 + r() * .7 : 0, mochila: r() < .16, lentes: r() < .1, c1: de(VIVOS), c2: de(['#f0ede4', '#1b1c20', '#d59a22', '#b8322a']), pierna: 0 };
  a.pelo = mujer ? de([PELO.LARGO, PELO.LARGO, PELO.TOMATE, PELO.MELENA, PELO.RIZADO, PELO.LARGO]) : de([PELO.CORTO, PELO.CORTO, PELO.CORTO, PELO.SOPAIPILLA, PELO.JOCKEY, PELO.RIZADO, PELO.NADA, PELO.CANOSO]);
  a.ropa = de([ROPA.POLERA, ROPA.POLERA, ROPA.POLERON, ROPA.CAMISA, ROPA.POLERON, ROPA.PARKA]); if (a.ropa) a.manga = a.ropa === ROPA.CAMISA && r() < .5 ? .5 : 1; a.patron = a.ropa === ROPA.POLERA ? de([0, 0, 1, 5, 7, 0]) : a.ropa === ROPA.CAMISA ? de([0, 4, 4, 2]) : a.ropa === ROPA.POLERON ? de([0, 0, 6, 7]) : 0; if (a.ropa === ROPA.PARKA) a.c1 = de(SOBRIOS); if (mujer && r() < .22) { a.pierna = 2; a.medias = r() < .4 ? 1 : 0; if (r() < .5) { a.ropa = ROPA.VESTIDO; a.manga = .5; a.patron = 0; } } else if (r() < .14) a.pierna = 1;
  if (tipo === 'oficina') { a.ropa = r() < .6 ? ROPA.TERNO : ROPA.CAMISA; a.c1 = a.ropa === ROPA.TERNO ? de(SOBRIOS) : de(['#e9ecf0', '#c7d6e6', '#e8d9d4']); a.patron = 0; a.manga = 1; a.pant = a.ropa === ROPA.TERNO ? a.c1 : de(SOBRIOS); a.zap = '#1b1410'; a.mochila = r() < .3; if (a.pelo === PELO.JOCKEY || a.pelo === PELO.SOPAIPILLA) a.pelo = PELO.CORTO; a.pierna = mujer && r() < .4 ? 2 : 0; }
  if (tipo === 'feriante') { a.ropa = ROPA.DELANTAL; a.c2 = de(['#2f6b3f', '#b8322a', '#e6e2d6', '#1f4f88']); a.manga = r() < .5 ? .5 : 1; a.patron = 0; a.pierna = 0; a.mochila = false; if (r() < .4) a.pelo = PELO.JOCKEY; }
  if (tipo === 'obrero') { a.ropa = ROPA.CHALECO; a.pelo = PELO.CASCO; a.c2 = de(['#e8e4d8', '#f2b62c', '#2f6fb0']); a.manga = 1; a.pant = '#39404a'; a.zap = '#4a3423'; a.pierna = 0; a.mochila = false; }
  if (tipo === 'joven') { a.pelo = mujer ? de([PELO.LARGO, PELO.TOMATE, PELO.MELENA]) : de([PELO.SOPAIPILLA, PELO.JOCKEY, PELO.SOPAIPILLA, PELO.RIZADO, PELO.GORRO]); a.ropa = de([ROPA.POLERON, ROPA.POLERON, ROPA.POLERA, ROPA.FUTBOL]); a.masa = r() * .15; a.mochila = r() < .35; if (a.ropa === ROPA.FUTBOL) { a.patron = de([2, 3, 5]); a.manga = .5; a.pierna = r() < .5 ? 1 : 0; } }
  if (tipo === 'mayor') { a.colorPelo = de(['#b9b4ac', '#d8d4cc', '#8f8a84']); a.pelo = mujer ? de([PELO.TOMATE, PELO.MELENA]) : de([PELO.CANOSO, PELO.NADA, PELO.GORRO]); a.ropa = de([ROPA.CAMISA, ROPA.POLERON, ROPA.PARKA]); a.c1 = de(mujer ? ['#8a5d7a', '#5f7f8c', '#b08d57', '#a34c4c'] : SOBRIOS); a.patron = r() < .4 ? 4 : 0; a.manga = 1; a.pierna = mujer ? 2 : 0; a.medias = 0; a.alto -= .05; a.mochila = false; a.barba = mujer ? 0 : r() * .6; }
  if (tipo === 'hincha') { const e = de([['#f0ede4', '#17181c', 0], ['#1f4fa0', '#c8282d', 5], ['#f0ede4', '#1f4fa0', 5], ['#2d7f4f', '#f0ede4', 2]]); a.ropa = ROPA.FUTBOL; a.c1 = e[0]; a.c2 = e[1]; a.patron = e[2]; a.manga = .5; }
  if (tipo === 'policia') Object.assign(a, { ropa: ROPA.POLICIA, pelo: PELO.QUEPI, c1: '#2f4632', c2: '#2f4632', pant: '#2c422f', zap: '#0d0d0e', manga: 1, patron: 0, pierna: 0, mochila: false, masa: r() * .3, lentes: r() < .2 });
  if (tipo === 'guardia') Object.assign(a, { ropa: ROPA.CAMISA, pelo: PELO.JOCKEY, c1: '#e9ecf0', c2: '#17181c', pant: '#17181c', zap: '#0d0d0e', manga: 1, patron: 0, pierna: 0, mochila: false });
  if (tipo === 'huaso') Object.assign(a, { ropa: mujer ? ROPA.VESTIDO : ROPA.CAMISA, pelo: PELO.CHUPALLA, patron: mujer ? 0 : 4, c1: de(['#b8322a', '#1f5fa8', '#d9ccb0']), c2: '#17181c', pant: '#17181c', zap: '#1b1410', manga: 1, pierna: mujer ? 2 : 0, mochila: false });
  const banda = { pericotes: ['#1d1e22', '#b8322a', '#2a2b30'], wilson: ['#234f8e', '#f0ede4', '#1d2636'], dogos: ['#d8752a', '#17181c', '#3a3a40'] }[tipo];
  if (banda) Object.assign(a, { ropa: r() < .65 ? ROPA.POLERON : ROPA.POLERA, c1: banda[0], c2: banda[1], pant: banda[2], patron: de([0, 6, 7]), pelo: de([PELO.JOCKEY, PELO.SOPAIPILLA, PELO.GORRO, PELO.JOCKEY]), manga: 1, pierna: 0, mochila: r() < .15, masa: r() * .5 });
  if (a.ropa === ROPA.POLERA && !banda) a.manga = .5; if (banda && a.ropa === ROPA.POLERA) a.manga = .5; return crearLook(a);
}

/** Mezcla la pose actual hacia la deseada. */
export function mezclar(p, d, k) { for (let i = 0; i < Q; i++) p[i] += (d[i] - p[i]) * k; }
