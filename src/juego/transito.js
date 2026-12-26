// Tránsito: autos, taxis y micros que siguen pistas, respetan semáforos y esquivan.
import { VEL } from './red.js';
import { OBJ, S } from '../mundo/obrero.js';
import { TIPOS } from './flota.js';

const A = {}, B = {}, lim = (v, a, b) => (v < a ? a : v > b ? b : v), dif = (a, b) => { let d = a - b; while (d > Math.PI) d -= 6.283185; while (d < -Math.PI) d += 6.283185; return d; };
const MEZCLA = [['sedan', 30], ['hatch', 26], ['suv', 17], ['camioneta', 11], ['taxi', 8], ['colectivo', 7], ['furgon', 5], ['moto', 6], ['camion', 4], ['deportivo', 1], ['escolar', 1], ['micro', 9]];

export class Transito {
  constructor(j) { this.j = j; this.red = j.red; this.flota = j.flota; this.lista = []; const n = j.mundo.cal.nombre; this.meta = n === 'baja' ? 14 : n === 'media' ? 30 : 48; this.factor = 1; this.t = 0; this.prox = 0; }

  /** Pone un vehículo sobre un tramo. */
  subir(v, t, d, s, k = 0) { Object.assign(v, { modo: 'riel', tr: t, d, s: d > 0 ? s : t.L - s, k, sig: null, cur: null, v: v.v ?? (VEL[t.cl] || 5) * .7, off: null, quieto: 0, pausa: 0, luces: 0 }); if (!this.lista.includes(v)) this.lista.push(v); this.#elegir(v); return v; }

  nacer(id, t, d, s, k) {
    this.red.punto(t, s, A); const o = this.red.carril(t, k), x = A.x - A.tz * d * o, z = A.z + A.tx * d * o; const v = this.flota.crear(id, x, z, Math.atan2(A.tx * d, A.tz * d), { y: A.y + .05, chofer: this.j.gente.chofer(id, t), transito: true }); v.apuro = .82 + Math.random() * .34; return this.subir(v, t, d, s, k);
  }

  #poblar() {
    const j = this.j, p = j.foco, T = this.red.tramos; if (!T.length || j.sinTransito) return; const h = j.hora, dia = h < 6 ? .34 : h < 7 ? .7 : h < 22 ? 1 : .6, meta = this.meta * this.factor * dia * (p.y - j.ciudad.terreno(p.x, p.z) > 120 ? .3 : 1); if (this.lista.length >= meta) return;
    for (let q = 0; q < 26; q++) {
      const t = T[Math.floor(Math.random() * T.length)]; if (t.cl > 6 || t.w < 4.4 || t.L < 12) continue; if (Math.random() > [1, 1, 1, .85, .6, .3, .06][t.cl] * Math.min(1, t.L / 70)) continue; const s = 4 + Math.random() * (t.L - 8); this.red.punto(t, s, A); const dx = A.x - p.x, dz = A.z - p.z, r = Math.hypot(dx, dz); if (r > 240 || r < 95) continue; const frente = dx * j.mira.x + dz * j.mira.z > r * .35; if (frente && r < 165 && !j.apurado) continue;
      let choca = false; for (const v of this.flota.lista) if (Math.abs(v.x - A.x) < 13 && Math.abs(v.z - A.z) < 13) { choca = true; break; } if (choca) continue;
      const d = t.una || Math.random() < .5 ? 1 : -1, sirve = MEZCLA.filter(([id]) => (id !== 'micro' || (t.cl >= 1 && t.cl <= 4 && t.w >= 7)) && (id !== 'camion' || t.cl <= 5)); let tot = 0; for (const e of sirve) tot += e[1]; let u = Math.random() * tot, id = 'sedan'; for (const e of sirve) if ((u -= e[1]) < 0) { id = e[0]; break; } this.nacer(id, t, d, s, id === 'micro' ? 0 : Math.floor(Math.random() * t.carr)); return;
    }
  }

  /** Elige por dónde sigue al terminar el tramo. */
  #elegir(v) {
    const { tr: t, d } = v, l = this.red.salidas(t, d, v.id === 'micro' ? 5 : 6); let m = null, mw = 0; for (const e of l) { if (e.t.w < 4 || (v.t.L > 9 && e.t.w < 6.5)) continue; const a = Math.abs(e.ang); let w = a > 2.6 ? .001 : a < .5 ? 3 : 1; if (e.t.nom && e.t.nom === t.nom) w *= v.id === 'micro' ? 30 : 3; w *= [2, 2, 2, 1.6, 1.2, .7, .1][e.t.cl] ?? .05; if (t.carr > 1 && a > .5) { const der = e.ang < 0; if (der ? v.k !== 0 : v.k !== t.carr - 1) w *= .02; } if (e.t.L < 3) w *= .5; w *= Math.random(); if (w > mw) { mw = w; m = e; } }
    v.sig = m; v.fin = m ? Math.min(this.red.margen(t, d), t.L * .48) : 0; v.inter = m && t.L > 20 && Math.abs(m.ang) > .6 && Math.abs(m.ang) < 2.7 ? (m.ang > 0 ? 1 : 2) : 0; if (m) { m.k = Math.min(m.t.carr - 1, m.ang < -.5 ? 0 : m.ang > .5 ? m.t.carr - 1 : v.k); m.ini = Math.min(this.red.margen(m.t, -m.d), m.t.L * .48); }
  }

  actualizar(dt) {
    this.t += dt; this.prox -= dt; const j = this.j, red = this.red, p = j.foco; if (this.prox < 0) { this.prox = j.apurado ? .01 : .22; this.#poblar(); if (j.apurado) for (let i = 0; i < 8; i++) this.#poblar(); }
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const v = this.lista[i]; if (v.fuera) { this.lista.splice(i, 1); continue; } const dx = v.x - p.x, dz = v.z - p.z, r = Math.hypot(dx, dz);
      if (!v.importante && (r > 330 || (r > 210 && dx * j.mira.x + dz * j.mira.z < 0) || (v.dano >= 1 && r > 150))) { this.flota.quitar(v); this.lista.splice(i, 1); continue; }
      if (v.modo !== 'riel') { if (v.chofer && !v.tomado && v.dano < 1) this.#reponer(v, dt); continue; }
      if (v.tr.muerto) { const c = red.cercano(v.x, v.z, 14, (t) => t.cl <= 7 && t.w > 4); if (!c) { this.flota.quitar(v); this.lista.splice(i, 1); continue; } const d = c.t.una ? 1 : Math.cos(c.giro - v.giro) >= 0 ? 1 : -1; Object.assign(v, { tr: c.t, d, s: d > 0 ? c.s : c.t.L - c.s, cur: null }); this.#elegir(v); }
      if (r < 260) this.#mover(v, dt, r); else v.vx = v.vz = 0;
    }
  }

  /** Después de un choque el chofer se detiene, reclama y vuelve a la pista. */
  #reponer(v, dt) {
    v.espera = (v.espera ?? 2.5 + Math.random() * 3) - dt; v.ctrl.ac = 0; v.ctrl.fr = Math.hypot(v.vx, v.vz) > .4 && v.vl > 0 ? 1 : 0; v.ctrl.mano = 0; v.inter = 3; if (v.espera > 0 || Math.hypot(v.vx, v.vz) > 1) return; v.espera = undefined; v.inter = 0; if (v.dano > .8) { v.espera = 1e9; return; }
    const c = this.red.cercano(v.x, v.z, 16, (t) => t.cl <= 7 && t.w > 4 && !(t.una && Math.cos(this.red.rumboIni(t, 1) - v.giro) < -.3)); if (!c) { v.espera = 4; return; } const d = c.t.una ? 1 : Math.cos(c.giro - v.giro) >= 0 ? 1 : -1; v.v = 0; this.subir(v, c.t, d, c.s, 0); this.red.punto(c.t, c.s, A); v.off = -((v.x - A.x) * A.tz - (v.z - A.z) * A.tx) * d; v.giroLibre = v.giro; v.vuelta = 1;
  }

  /** Avance sobre el riel con seguimiento del vehículo de adelante. */
  #mover(v, dt, r) {
    const j = this.j, red = this.red, t = v.tr, L = v.t.L, sn = Math.sin(v.giro), cs = Math.cos(v.giro); let v0 = (VEL[t.cl] || 5) * v.apuro * (v.id === 'micro' || v.id === 'camion' ? .8 : 1) * (v.nervioso ? 1.7 : 1), gap = 1e9, vd = 0;
    const falta = v.cur ? 1e9 : t.L - v.s - v.fin; // hasta la línea de detención
    if (v.sig && Math.abs(v.sig.ang) > .5) v0 = Math.min(v0, Math.max(v.cur ? 4.6 : 0, v.cur ? 0 : Math.sqrt(4.4 ** 2 + 2 * 2.6 * Math.max(0, falta)))); if (!v.sig && !v.cur) v0 = Math.min(v0, Math.sqrt(2 * 2.5 * Math.max(0, t.L - v.s - 3)));
    if (!v.cur && v.sig && !v.nervioso) { const luz = red.luz(t, v.d, j.tiempo); if (luz >= 0 && luz < 2 && falta > -1.5 && !(luz === 1 && falta < v.v * 1.1)) { gap = Math.max(.05, falta - L / 2 - .6); vd = 0; } else if (luz < 0 && t.cl >= 5 && v.fin > 3 && v.sig.t.cl < t.cl + (Math.abs(v.sig.ang) > .5 ? 1 : 0)) { v0 = Math.min(v0, Math.max(2.2, Math.sqrt(4 + 2 * 2.4 * Math.max(0, falta - L / 2)))); if (falta < L / 2 + 2.5 && falta > 0 && this.#vieneAlguien(v, t)) { gap = Math.max(.05, falta - L / 2 + .3); vd = 0; } } }
    // Vehículos, jugador y peatones adelante
    const vis = 7 + v.v * 2.2 + L / 2, ver = (o, ol, ow, ovx, ovz, og) => { const dx = o.x - v.x, dz = o.z - v.z, a = dx * sn + dz * cs; if (a < 0 || a > vis + ol) return; const lat = Math.abs(dx * cs - dz * sn), cg = og === undefined ? 1 : Math.abs(Math.cos(og - v.giro)), sg = Math.sqrt(1 - cg * cg), hl = (cg * ol + sg * ow) / 2, hw = (cg * ow + sg * ol) / 2; if (lat > v.t.w / 2 + hw + (og === undefined ? .5 : .22)) return; if (og !== undefined && Math.cos(og - v.giro) < -.6 && lat > 1.1) return; const g = a - L / 2 - hl; if (g < gap) { gap = Math.max(.05, g); vd = Math.max(0, ovx * sn + ovz * cs); v.tras = o; } };
    v.tras = null; if (v.pasa > 0) v.pasa -= dt; else this.flota.cercanos(v.x + sn * vis * .5, v.z + cs * vis * .5, vis * .5 + 6, (o) => { if (o !== v && Math.abs(o.y - v.y) < 3) ver(o, o.t.L, o.t.w, o.vx, o.vz, o.giro); }); if (r < 130) j.gente.enRuta(v, vis, ver);
    // Micro: se detiene en los paraderos
    if (v.id === 'micro' && !v.cur) { v.par = (v.par ?? 1) - dt; if (v.par < 0 && v.v > 1) { v.par = .5; const c = j.ciudad.celda(v.x, v.z); if (c?.obj && v.ultPar !== c) { const O = c.obj; for (let i = 0; i < O.length; i += 6) if (O[i] === OBJ.PARADERO) { const dx = O[i + 1] + c.x0 - v.x, dz = O[i + 3] + c.z0 - v.z, a = dx * sn + dz * cs, b = dz * sn - dx * cs; if (a > 4 && a < 20 && b > 0 && b < 9 && v.par0 !== i) { v.par0 = i; v.parada = v.s + v.d * 0 + a; v.paraEn = a; } } } } if (v.paraEn !== undefined) { v.paraEn -= v.v * dt; if (v.paraEn < gap) { gap = Math.max(.05, v.paraEn); vd = 0; } if (v.paraEn < 1.2 && v.v < .4) { v.pausa = 5 + Math.random() * 4; v.paraEn = undefined; v.par = 12; } } }
    if (v.pausa > 0) { v.pausa -= dt; gap = .05; vd = 0; v.inter = 2; if (v.pausa <= 0) v.inter = 0; }
    // Modelo de conductor
    const am = v.nervioso ? 4 : v.t.masa > 4000 ? 1.2 : 2.1, sg = 1.6 + v.v * 1.05 + (v.v * (v.v - vd)) / (2 * Math.sqrt(am * 3)); let ac = am * (1 - (v.v / Math.max(.5, v0)) ** 4 - (gap < 1e8 ? (Math.max(1.6, sg) / Math.max(.3, gap)) ** 2 : 0)); ac = lim(ac, -8.5, am); v.v = Math.max(0, v.v + ac * dt); if (gap < .5) v.v = 0;
    v.quieto = v.v < .25 && !(v.pausa > 0) ? v.quieto + dt : 0; const enLuz = !v.cur && red.luz(t, v.d, j.tiempo) >= 0; if (v.quieto > (enLuz ? 34 : 9) && v.tras) { if (v.tras.bocina === undefined && Math.random() < dt * .8) j.audio?.bocina(v, .5); if (v.quieto > (enLuz ? 46 : 16) && v.tras !== j.jug.auto && v.tras !== j.jug) { v.pasa = 2.5; v.quieto = 0; } }
    if (v.tras === j.jug.auto && v.quieto > 2.5 && Math.random() < dt * .5) j.audio?.bocina(v, .7);
    // Esquivar estacionados: corre el carril hacia el centro
    let ob = red.carril(t, v.k); if (!v.cur && t.cl >= 4 && r < 150) { let m = ob; this.flota.aparcados(v.x + sn * 7, v.z + cs * 7, 12, (q) => { const dx = q.x - v.x, dz = q.z - v.z, a = dx * sn + dz * cs; if (a < -4 || a > 15) return; const sa = lim(v.s + a, 0, t.L); red.punto(t, v.d > 0 ? sa : t.L - sa, B); const lt = -((q.x - B.x) * B.tz - (q.z - B.z) * B.tx) * v.d; if (lt < 0) return; m = Math.min(m, lt - q.t.w / 2 - .3 - v.t.w / 2); }); ob = Math.max(m, t.una ? -t.w / 2 + 1.2 : -.9); } v.off = v.off === null ? ob : v.off + lim(ob - v.off, -dt * (.5 + v.v * .22), dt * (.5 + v.v * .22));
    // Posición
    const px = v.x, pz = v.z; let x, z, y, g; const paso = v.v * dt;
    if (v.cur) { const c = v.cur; c.u += paso / c.L; if (c.u >= 1) { v.tr = c.t; v.d = c.d; v.k = c.k; v.s = c.s; v.off = c.off; v.cur = null; this.#elegir(v); } else { const u = c.u, w = 1 - u, b0 = w * w * w, b1 = 3 * w * w * u, b2 = 3 * w * u * u, b3 = u * u * u; x = c.p[0] * b0 + c.p[2] * b1 + c.p[4] * b2 + c.p[6] * b3; z = c.p[1] * b0 + c.p[3] * b1 + c.p[5] * b2 + c.p[7] * b3; y = c.y0 + (c.y1 - c.y0) * u; const d0 = 3 * w * w, d1 = 6 * w * u, d2 = 3 * u * u; g = Math.atan2(d0 * (c.p[2] - c.p[0]) + d1 * (c.p[4] - c.p[2]) + d2 * (c.p[6] - c.p[4]), d0 * (c.p[3] - c.p[1]) + d1 * (c.p[5] - c.p[3]) + d2 * (c.p[7] - c.p[5])); } }
    if (!v.cur) {
      v.s += paso * 1; const s = v.d > 0 ? v.s : v.tr.L - v.s; red.punto(v.tr, s, A); const tx = A.tx * v.d, tz = A.tz * v.d; x = A.x - tz * v.off; z = A.z + tx * v.off; y = A.y; g = Math.atan2(tx, tz);
      if (v.sig && v.s >= v.tr.L - v.fin) { const e = v.sig; if (e.t.muerto) { this.#elegir(v); return; } const si = e.d > 0 ? e.ini : e.t.L - e.ini; red.punto(e.t, si, B); const of = red.carril(e.t, e.k), ux = B.tx * e.d, uz = B.tz * e.d, x1 = B.x - uz * of, z1 = B.z + ux * of, D = Math.hypot(x1 - x, z1 - z), m = D * (Math.abs(e.ang) > 2.4 ? .9 : .39); if (D < .3 || (Math.abs(e.ang) < .6 && v.fin < .5)) { v.tr = e.t; v.d = e.d; v.k = e.k; v.s = e.ini; this.#elegir(v); } else v.cur = { t: e.t, d: e.d, k: e.k, s: e.ini, off: of, u: 0, p: [x, z, x + tx * m, z + tz * m, x1 - ux * m, z1 - uz * m, x1, z1], y0: y, y1: B.y, L: Math.max(D * (1 + Math.min(.5, Math.abs(e.ang) * .12)), .5) }; }
      else if (!v.sig && v.s >= v.tr.L - 1.5) { v.v = 0; if (r > 60 || v.quieto > 6) { this.flota.quitar(v); return; } }
    }
    if (x === undefined) return; if (v.vuelta > 0) { v.vuelta -= dt * .8; g = v.giro + dif(g, v.giro) * Math.min(1, dt * 3); }
    v.x = x; v.z = z; const gi = dif(g, v.giro); v.dir += (lim(gi * (v.t.wb / Math.max(.6, paso)) * .5, -.6, .6) - v.dir) * Math.min(1, dt * 6); v.giro += gi * Math.min(1, dt * 14 + (Math.abs(gi) > 1 ? 1 : 0)); v.vx = (x - px) / dt; v.vz = (z - pz) / dt; v.vl = v.v; v.rod += paso / v.t.r;
    if (r < 160) { const s = Math.sin(v.giro), c = Math.cos(v.giro), [ef, er] = v.t.ejes, a = j.ciudad.suelo(x + s * ef, z + c * ef, y + .4, .8, B).y, b = j.ciudad.suelo(x + s * er, z + c * er, y + .4, .8, B).y; y = b + (a - b) * (-er / (ef - er)); v.cab += (-Math.atan((a - b) / (ef - er)) - v.cab) * Math.min(1, dt * 9); v.y += (y - v.y) * Math.min(1, dt * 14); if (Math.abs(y - v.y) > 1.5) v.y = y; } else { v.y = y + .05; v.cab = 0; }
    v.lad *= .9; v.bal += (ac * .006 - v.bal) * Math.min(1, dt * 5); v.bcv += (lim(gi / dt * v.v * .003, -.05, .05) * (v.t.dosRuedas ? -5 : 1) - v.bcv) * Math.min(1, dt * 5); v.luces = (j.noche ? 1 : 0) | (ac < -.8 || v.v < .2 ? 2 : 0) | (v.luces & 8); v.acel = ac;
  }

  /** ¿Viene alguien por la vía preferente? */
  #vieneAlguien(v) { const nd = v.d > 0 ? v.tr.b : v.tr.a; let si = false; this.flota.cercanos(nd.x, nd.z, 26, (o) => { if (o === v || si || Math.abs(o.y - v.y) > 3) return; const vv = Math.hypot(o.vx, o.vz); if (vv < 2.5 || o.tr === v.tr) return; const dx = nd.x - o.x, dz = nd.z - o.z, d = Math.hypot(dx, dz), a = (dx * o.vx + dz * o.vz) / vv; if (a > -3 && d < 4 + vv * 1.9 && Math.abs(dx * o.vz - dz * o.vx) / vv < 6) si = true; }); return si; }
}
export { TIPOS, S };
