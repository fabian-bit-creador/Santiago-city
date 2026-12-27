// Todos los vehículos: dibujo instanciado, física arcade, choques y autos estacionados.
import { ORDEN_MOVIL } from '../mundo/materiales.js';
import * as T from 'three';
import { AUTOS, COLORES, materialVehiculo, texRotulos, ruedas } from './modelosAutos.js';
import { AIRE, helice } from './modelosAire.js';
import { azar } from '../mundo/formato.js';
import { S } from '../mundo/obrero.js';

const TIPOS = { ...AUTOS, ...AIRE }, G = 9.81, lim = (v, a, b) => (v < a ? a : v > b ? b : v), PERM = { x: 0, z: 0 }, SAL = {}, SUE = {};
const _m = new T.Matrix4(), _r = new T.Matrix4(), _w = new T.Matrix4(), _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _u = new T.Vector3(1, 1, 1), _c = new T.Color();
export { TIPOS };

/** Lote instanciado con color y estado propios. */
class Lote {
  constructor(escena, geo, mat, cap, sombra) {
    this.geo = geo; this.cap = cap; this.n = 0; geo.setAttribute('iCol', (this.col = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3))); geo.setAttribute('iEst', (this.est = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4))); this.col.setUsage(T.DynamicDrawUsage); this.est.setUsage(T.DynamicDrawUsage);
    this.m = new T.InstancedMesh(geo, mat, cap); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.frustumCulled = false; this.m.castShadow = sombra; this.m.receiveShadow = true; this.m.count = 0; this.m.visible = false; this.m.renderOrder = ORDEN_MOVIL; escena.add(this.m);
  }
  pon(m, c, l, i, z, d) { if (this.n >= this.cap) return; const k = this.n++; m.toArray(this.m.instanceMatrix.array, k * 16); this.col.array.set(c, k * 3); const e = this.est.array, o = k * 4; e[o] = l; e[o + 1] = i; e[o + 2] = z; e[o + 3] = d; }
  fin() { const n = this.n; this.m.count = n; this.m.visible = n > 0; if (n) for (const [a, k] of [[this.m.instanceMatrix, 16], [this.col, 3], [this.est, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } this.n = 0; }
}

export class Flota {
  constructor(mundo, obst, efectos) {
    this.mundo = mundo; this.ciudad = mundo.ciudad; this.obst = obst; this.efectos = efectos; this.lista = []; this.est = new Map(); this.tomados = new Set(); this.malla = new Map(); this.id = 0; this.aviso = () => {}; // aviso(tipo, datos): choques, para sonido y policía
    const es = mundo.cerca, rot = (this.rot = texRotulos()), op = (this.mo = materialVehiculo(rot)), vi = (this.mv = materialVehiculo(rot, true)), so = mundo.cal.sombras > 0; this.lotes = {};
    for (const [k, a] of Object.entries(AUTOS)) { const alto = a.hacer(2), bajo = a.hacer(0); this.lotes[k] = { op: new Lote(es, alto.op, op, 26, so), vi: alto.vi ? new Lote(es, alto.vi, vi, 26, false) : null, lj: new Lote(es, bajo.op, op, 90, false) }; if (this.lotes[k].vi) this.lotes[k].vi.m.renderOrder = 6; }
    const ru = ruedas(); this.ruedas = { auto: new Lote(es, ru.auto, op, 150, so), micro: new Lote(es, ru.micro, op, 60, so), moto: new Lote(es, ru.moto, op, 30, so) }; this.escena = es; this.aire = {};
    this.distAlta = mundo.cal.nombre === 'baja' ? 26 : mundo.cal.nombre === 'media' ? 42 : 62; this.distBaja = mundo.cal.nombre === 'baja' ? 130 : mundo.cal.nombre === 'media' ? 210 : 320;
  }

  // ------------------------------------------------------------ altas y bajas
  crear(id, x, z, giro, o = {}) {
    const t = TIPOS[id]; if (!t) throw new Error('vehículo desconocido ' + id); const n = ++this.id; _c.set(o.color ?? COLORES[Math.floor(Math.random() * COLORES.length)]);
    const v = { n, t, id, x, z, y: 0, giro, cab: 0, lad: 0, vx: 0, vz: 0, vy: 0, wy: 0, dir: 0, rod: 0, col: [_c.r, _c.g, _c.b], placa: Math.floor(Math.random() * 16), luces: 0, inter: 0, dano: 0, modo: 'libre', ctrl: { ac: 0, fr: 0, dir: 0, mano: 1 }, enSuelo: true, chofer: null, pas: [], derr: 0, bal: 0, bcv: 0, t0: 0, ...o };
    delete v.color; if (o.y === undefined) v.y = this.ciudad.suelo(x, z, this.ciudad.terreno(x, z) + 1.2, .8).y; if (t.aire) this.#armarAire(v); this.lista.push(v); return v;
  }
  quitar(v) { const i = this.lista.indexOf(v); if (i < 0) return; this.lista.splice(i, 1); v.fuera = true; if (v.grupo) { this.escena.remove(v.grupo); } }
  #armarAire(v) {
    const t = v.t, g = (v.grupo = new T.Group()); this.aire[t.id] ||= { geo: t.hacer().op, rot: t.rotores.map((r) => helice(r.r, r.palas, r.ancho, r.eje !== 'z')) }; const uno = (geo) => { const q = geo.clone(); q.setAttribute('iCol', new T.InstancedBufferAttribute(new Float32Array(v.col), 3)); q.setAttribute('iEst', new T.InstancedBufferAttribute(new Float32Array([0, 0, v.placa, 0]), 4)); const m = new T.InstancedMesh(q, this.mo, 1); m.setMatrixAt(0, new T.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = ORDEN_MOVIL; return m; };
    v.cuerpo = uno(this.aire[t.id].geo); g.add(v.cuerpo); v.rot = this.aire[t.id].rot.map((q, i) => { const m = uno(q), r = t.rotores[i], d = new T.Mesh(new T.CircleGeometry(r.r * 1.02, 28), new T.MeshBasicMaterial({ color: '#20242a', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })), e = new T.Group(); e.position.set(...r.pos); if (r.eje === 'x') m.rotation.z = Math.PI / 2; e.add(m, d); if (r.eje === 'y') d.rotation.x = Math.PI / 2; if (r.eje === 'x') d.rotation.y = Math.PI / 2; g.add(e); return { m, d, r }; }); v.giroH = 0; v.motor = 0; this.escena.add(g);
  }

  // ------------------------------------------------------------ estacionados
  llegar(c) {
    if (!c.aut?.length) return; const l = [], A = c.aut; for (let i = 0; i < A.length; i += 5) {
      const k = c.cx + ',' + c.cz + ',' + i; if (this.tomados.has(k)) continue; const s = A[i + 4] | 0, r = azar(s, 1), r2 = azar(s, 2); const id = r < .36 ? 'sedan' : r < .66 ? 'hatch' : r < .82 ? 'suv' : r < .92 ? 'camioneta' : r < .96 ? 'furgon' : r < .975 ? 'taxi' : r < .985 ? 'deportivo' : 'colectivo'; _c.set(COLORES[Math.floor(r2 * COLORES.length * .999)]);
      l.push({ k, id, t: AUTOS[id], x: A[i] + c.x0, y: A[i + 1] + .05, z: A[i + 2] + c.z0, giro: A[i + 3] + (azar(s, 3) - .5) * .05, col: [_c.r, _c.g, _c.b], placa: s & 15, polvo: azar(s, 4) < .1 ? .18 : 0 });
    }
    this.est.set(c, l);
  }
  irse(c) { this.est.delete(c); }
  /** Convierte un estacionado en vehículo de verdad. */
  activar(p, o = {}) { this.tomados.add(p.k); for (const l of this.est.values()) { const i = l.indexOf(p); if (i >= 0) l.splice(i, 1); } const v = this.crear(p.id, p.x, p.z, p.giro, { y: p.y, placa: p.placa, ...o }); v.col = p.col; v.dano = p.polvo || 0; return v; }
  /** Recorre estacionados cercanos. */
  aparcados(x, z, r, fn) { for (const [c, l] of this.est) { if (x < c.x0 - r || z < c.z0 - r || x > c.x0 + 512 + r || z > c.z0 + 512 + r) continue; for (const p of l) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) fn(p); } }
  /** Vehículo (activo o estacionado) más cercano al que se puede subir. */
  masCercano(x, y, z, r) { let m = null, md = r; const ver = (v) => { if (Math.abs(v.y - y) > 3 || v.dano >= 1 || v.cerrado) return; const s = Math.sin(v.giro), c = Math.cos(v.giro), dx = x - v.x, dz = z - v.z, a = Math.max(0, Math.abs(dx * s + dz * c) - v.t.L / 2), b = Math.max(0, Math.abs(dx * c - dz * s) - v.t.w / 2), d = Math.hypot(a, b); if (d < md) { md = d; m = v; } }; for (const v of this.lista) ver(v); this.aparcados(x, z, r + 7, ver); return m; }

  // ------------------------------------------------------------ física
  actualizar(dt, foco) {
    this.t = (this.t || 0) + dt; const ac = this.lista; for (const v of ac) { v.ox = v.x; v.oz = v.z; if (v.modo === 'riel') continue; if (v.t.aire) continue; const d2 = (v.x - foco.x) ** 2 + (v.z - foco.z) ** 2; if (d2 > 90000 && !v.importante) continue; if (v.dormido && !v.chofer) continue; const n = Math.hypot(v.vx, v.vz) > 16 ? 2 : 1; for (let i = 0; i < n; i++) this.#fisica(v, dt / n); }
    this.#pares(dt);
    for (const v of ac) if (v.dano > .7 && v.dano < 1.6) { v.humo = (v.humo || 0) - dt; if (v.humo < 0) { v.humo = v.dano >= 1 ? .05 : .16; const s = Math.sin(v.giro), c = Math.cos(v.giro), a = v.t.L * .34; this.efectos.humo(v.x + s * a, v.y + v.t.h * .62, v.z + c * a, v.dano >= 1 ? 1 : .4, v.dano >= 1); } if (v.dano >= 1 && v.arde !== undefined) { v.arde -= dt; if (v.arde < 0 && !v.quemado) { v.quemado = true; v.dano = 1; this.aviso('explota', v); this.efectos.explosion(v.x, v.y + .8, v.z); } } }
  }

  #fisica(v, dt) {
    const t = v.t, c = v.ctrl; let s = Math.sin(v.giro), k = Math.cos(v.giro), vl = v.vx * s + v.vz * k, vt = v.vx * k - v.vz * s; const sue = this.ciudad.suelo(v.x, v.z, v.y, .9, SUE), blando = sue.tipo === S.PASTO || sue.tipo === S.CERRO || sue.tipo === S.CULTIVO || sue.tipo === S.LIBRE || sue.tipo === S.CANAL, agua = sue.tipo === S.RIO, mu = (blando ? .72 : .98) * (1 - .22 * (this.lluvia || 0)) * (t.dosRuedas ? 1.12 : t.masa > 4000 ? .8 : 1), muerto = v.dano >= 1 || !v.chofer; if (blando !== v.blando) v.blando = blando;
    if (v.enSuelo) {
      let a = 0; const gas = muerto ? 0 : c.ac, fr = muerto ? 0 : c.fr; if (gas > 0) a = vl < -.6 ? gas * 9.5 : gas * t.pot * (v.turbo || 1) * lim(1 - (vl / (t.vmax * (blando ? .55 : 1))) ** 2, -1, 1) * (vl < 6 ? 1.12 : 1);
      if (fr > 0) a = vl > .6 ? -fr * 9.6 * mu : -fr * t.pot * .55 * Math.max(0, 1 + vl / 9); if (!gas && !fr) a = -Math.sign(vl) * Math.min(Math.abs(vl) / dt, muerto ? 3.4 : .85); if (c.mano) a -= Math.sign(vl) * Math.min(Math.abs(vl) / dt, 6.2); a -= vl * Math.abs(vl) * .0006 + (agua ? vl * 1.6 : 0); a += G * Math.sin(v.cab) * (muerto || (c.mano && Math.abs(vl) < 1) ? 0 : .8); const nv = vl + a * dt; vl = !gas && !fr && nv * vl < 0 ? 0 : nv;
      const tope = Math.min(.62, Math.atan((t.wb * mu * G * 1.25) / Math.max(1, vl * vl))), obj = c.dir * tope; v.dir += lim(obj - v.dir, -dt * 2.6, dt * 2.6); let w = (vl * Math.tan(v.dir)) / t.wb; const mx = ((c.mano ? 2.1 : 1.2) * mu * G) / Math.max(5, Math.abs(vl)); if (c.mano) w *= 1.55; w = lim(w, -mx, mx); v.wy += (w - v.wy) * Math.min(1, dt * (c.mano ? 4.5 : 10));
      const ag = mu * G * (c.mano ? .42 : Math.abs(vt) > 4 ? .78 : 1) * dt; vt -= lim(vt, -ag, ag); v.derr = Math.abs(vt); v.acel = a;
    } else { v.wy *= 1 - dt * .3; v.derr = 0; v.acel = 0; }
    v.giro += v.wy * dt; s = Math.sin(v.giro); k = Math.cos(v.giro); v.vx = s * vl + k * vt; v.vz = k * vl - s * vt; v.vl = vl; const ax = v.x, az = v.z; v.x += v.vx * dt; v.z += v.vz * dt; v.rod += (vl * dt) / t.r;
    this.#muros(v, dt); s = Math.sin(v.giro); k = Math.cos(v.giro);
    // Suelo: cuatro ruedas
    const [ef, er] = t.ejes, tr = t.trocha || .3, C = this.ciudad, y = v.y, al = (u, w) => C.suelo(v.x + s * w + k * u, v.z + k * w - s * u, y, .9, SAL).y; let hf, hr, hi, hd; if (t.dosRuedas) { hf = al(0, ef); hr = al(0, er); hi = hd = (hf + hr) / 2; } else { const a = al(tr, ef), b = al(-tr, ef), e = al(tr, er), f = al(-tr, er); hf = (a + b) / 2; hr = (e + f) / 2; hi = (a + e) / 2; hd = (b + f) / 2; }
    let yg = hr + (hf - hr) * (-er / (ef - er)); const dy = yg - v.y; if (dy > 1.3 && v.enSuelo) { v.x = ax; v.z = az; const vn = Math.hypot(v.vx, v.vz); v.vx *= -.2; v.vz *= -.2; if (vn > 5) this.#golpe(v, vn); return; }
    if (v.enSuelo) { const p = dy * Math.min(1, dt * 13), nv = p / dt; if (dy < -.3 - Math.abs(vl) * dt || (v.vy - 11 * dt > nv + 1.4 && Math.abs(vl) > 13)) { v.enSuelo = false; } else { v.y += p; v.vy = lim(nv, -9, 9); } } else { v.vy -= 11 * dt; v.y += v.vy * dt; if (v.y <= yg) { const i = -v.vy; v.y = yg; v.vy = 0; v.enSuelo = true; if (i > 6) this.#golpe(v, i * .8); } }
    if (v.enSuelo) { const cb = -Math.atan((hf - hr) / (ef - er)), ld = t.dosRuedas ? 0 : Math.atan((hi - hd) / (2 * tr)); v.cab += (cb - v.cab) * Math.min(1, dt * 11); v.lad += (ld - v.lad) * Math.min(1, dt * 11); } else { v.cab += lim(-v.vy * .012 - v.cab, -.4, .4) * dt; }
    // Balanceo de la carrocería
    const ob = lim((v.acel || 0) * .0052, -.05, .05), ol = t.dosRuedas ? -lim((v.wy * vl) / G, -.75, .75) : lim(v.wy * vl * .0075, -.075, .075); v.bal += (ob - v.bal) * Math.min(1, dt * 7); v.bcv += (ol - v.bcv) * Math.min(1, dt * (t.dosRuedas ? 9 : 7));
    if (v.enSuelo && (v.derr > 3 || (c.mano && Math.abs(vl) > 5))) this.efectos.huella(v, s, k, blando); if (blando && Math.abs(vl) > 9 && Math.random() < dt * 14) this.efectos.polvo(v.x - s * t.L * .4, v.y + .2, v.z - k * t.L * .4);
    if (Math.abs(vl) < .05 && Math.abs(v.wy) < .02 && muerto && v.enSuelo && Math.abs(dy) < .02) { v.vx = v.vz = 0; v.dormido = true; } else v.dormido = false;
  }

  #impulso(v, px, pz, nx, nz, reb) { // devuelve la velocidad normal de choque
    const rx = px - v.x, rz = pz - v.z, vn = (v.vx + v.wy * rz) * nx + (v.vz - v.wy * rx) * nz; if (vn >= 0) return 0; const I = ((v.t.L ** 2 + v.t.w ** 2) / 12) * 1.25, rn = rz * nx - rx * nz, j = (-(1 + reb) * vn) / (1 + (rn * rn) / I); v.vx += j * nx; v.vz += j * nz; v.wy = lim(v.wy + (rn * j) / I, -4, 4); const tx = -nz, tz = nx, vt = v.vx * tx + v.vz * tz, f = Math.sign(vt) * Math.min(Math.abs(vt), j * .22); v.vx -= f * tx; v.vz -= f * tz; return -vn;
  }
  #muros(v, dt) {
    const t = v.t, r = t.w * .47, n = Math.max(2, Math.ceil(t.L / (t.w * .95))), y = v.y + .3, h = Math.min(1.6, t.h - .3); let mx = 0; for (let i = 0; i < n; i++) {
      const s = Math.sin(v.giro), k = Math.cos(v.giro), o = -t.L / 2 + r + ((t.L - 2 * r) * i) / (n - 1), px = v.x + s * o, pz = v.z + k * o; PERM.x = px; PERM.z = pz; SAL.nx = 0; if (this.ciudad.chocar(PERM, r, y, h, SAL)) { const dx = PERM.x - px, dz = PERM.z - pz, d = Math.hypot(dx, dz); if (d > 1e-4) { v.x += dx; v.z += dz; const g = this.#impulso(v, PERM.x - (dx / d) * r, PERM.z - (dz / d) * r, dx / d, dz / d, .12); if (g > mx) { mx = g; this.gx = PERM.x - (dx / d) * r; this.gz = PERM.z - (dz / d) * r; } } }
      const qx = v.x + s * o, qz = v.z + k * o; PERM.x = qx; PERM.z = qz; if (this.obst.chocar(PERM, r, v.y, SAL)) { const e = SAL.e, vel = Math.hypot(v.vx, v.vz); if (e.rompe && vel * Math.min(2.5, t.masa / 1100) > 5.5) { this.obst.botar(e, v.vx, v.vz); const f = Math.max(.55, 1 - 260 / t.masa); v.vx *= f; v.vz *= f; this.#golpe(v, vel * .35); this.aviso('poste', { v, e }); } else { v.x += PERM.x - qx; v.z += PERM.z - qz; const g = this.#impulso(v, e.x, e.z, SAL.nx, SAL.nz, .08); if (g > mx) { mx = g; this.gx = e.x; this.gz = e.z; } } }
    }
    if (mx > 1.2) this.#golpe(v, mx, this.gx, this.gz); void dt;
  }
  /** Choque a f m/s. v.fragil: cuánto lo dañan los choques (menos al del jugador, más al que persigue). */
  #golpe(v, f, x = v.x, z = v.z) { v.choque = f; if (f > 3.2) { v.dano = Math.min(v.dano < 1 ? 1 : v.dano, v.dano + (f - 3.2) * .0125 * (v.t.masa > 4000 ? .4 : 1) * (v.blindaje || 1) * (v.fragil || 1)); this.efectos.chispas(x, v.y + .6, z, Math.min(16, f * 1.4)); if (v.dano >= 1 && v.arde === undefined) v.arde = 5; } if (f > 1.6) this.aviso('choque', { v, f, x, z }); if (v.modo === 'riel' && f > 2) { v.modo = 'libre'; v.dormido = false; } }

  /** Daño directo (disparos, golpes). */
  danar(v, d) { v.dano = Math.min(1, v.dano + d * (v.blindaje || 1)); if (v.dano >= 1 && v.arde === undefined) v.arde = 4.5; if (v.modo === 'riel' && v.dano >= 1) v.modo = 'libre'; }

  #pares() {
    const l = this.lista, h = new Map(); for (const v of l) { if (v.t.aire && v.y - this.ciudad.terreno(v.x, v.z) > 4) continue; const k = Math.floor(v.x / 14) * 7919 + Math.floor(v.z / 14); let q = h.get(k); if (!q) h.set(k, (q = [])); q.push(v); } this.hash = h;
    for (const a of l) { if (a.modo === 'riel' && !a.tocable) continue; if (a.dormido) continue; const i = Math.floor(a.x / 14), j = Math.floor(a.z / 14); for (let u = i - 1; u <= i + 1; u++) for (let w = j - 1; w <= j + 1; w++) { const q = h.get(u * 7919 + w); if (q) for (const b of q) if (b !== a && (b.n > a.n || b.dormido || b.modo === 'riel')) this.#dos(a, b); } if (Math.hypot(a.vx, a.vz) > .3) { const s = Math.sin(a.giro), c = Math.cos(a.giro); this.aparcados(a.x, a.z, a.t.L / 2 + 3.4, (p) => { if (Math.abs(p.y - a.y) > 2.2) return; if (this.#toca(a, p, s, c)) { const v = this.activar(p); v.dormido = false; this.#dos(a, v); this.alarma?.(v); } }); } }
  }
  #toca(a, b) { const r = a.t.w * .47, q = b.t.w * .47, s = Math.sin(a.giro), k = Math.cos(a.giro), u = Math.sin(b.giro), w = Math.cos(b.giro), n = Math.max(2, Math.ceil(a.t.L / a.t.w)), m = Math.max(2, Math.ceil(b.t.L / b.t.w)); for (let i = 0; i < n; i++) { const o = -a.t.L / 2 + r + ((a.t.L - 2 * r) * i) / (n - 1), x = a.x + s * o, z = a.z + k * o; for (let j = 0; j < m; j++) { const e = -b.t.L / 2 + q + ((b.t.L - 2 * q) * j) / (m - 1); if ((b.x + u * e - x) ** 2 + (b.z + w * e - z) ** 2 < (r + q) ** 2) return true; } } return false; }
  #dos(a, b) {
    if (Math.abs(a.y - b.y) > 2.2 || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > ((a.t.L + b.t.L) / 2) ** 2 + 6) return; const r = a.t.w * .47, q = b.t.w * .47, n = Math.max(2, Math.ceil(a.t.L / a.t.w)), m = Math.max(2, Math.ceil(b.t.L / b.t.w)); let mx = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const s = Math.sin(a.giro), k = Math.cos(a.giro), u = Math.sin(b.giro), w = Math.cos(b.giro), o = -a.t.L / 2 + r + ((a.t.L - 2 * r) * i) / (n - 1), e = -b.t.L / 2 + q + ((b.t.L - 2 * q) * j) / (m - 1), ax = a.x + s * o, az = a.z + k * o, bx = b.x + u * e, bz = b.z + w * e; let dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz); if (d >= r + q) continue; if (d < .001) { dx = 1; dz = 0; d = 1; } const nx = dx / d, nz = dz / d, pe = r + q - d, ma = a.t.masa, mb = b.t.masa, fa = mb / (ma + mb); a.x += nx * pe * fa; a.z += nz * pe * fa; b.x -= nx * pe * (1 - fa); b.z -= nz * pe * (1 - fa);
      const cx = bx + nx * q, cz = bz + nz * q, ra = [cx - a.x, cz - a.z], rb = [cx - b.x, cz - b.z], va = [a.vx + a.wy * ra[1], a.vz - a.wy * ra[0]], vb = [b.vx + b.wy * rb[1], b.vz - b.wy * rb[0]], vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (vn >= 0) continue;
      if (b.modo === 'riel' && -vn > 1) { b.modo = 'libre'; b.golpeado = this.t; } if (a.modo === 'riel' && -vn > 1) { a.modo = 'libre'; a.golpeado = this.t; } b.dormido = a.dormido = false; const Ia = ma * ((a.t.L ** 2 + a.t.w ** 2) / 12) * 1.25, Ib = mb * ((b.t.L ** 2 + b.t.w ** 2) / 12) * 1.25, na = ra[1] * nx - ra[0] * nz, nb = rb[1] * nx - rb[0] * nz, J = (-1.18 * vn) / (1 / ma + 1 / mb + (na * na) / Ia + (nb * nb) / Ib); a.vx += (J * nx) / ma; a.vz += (J * nz) / ma; b.vx -= (J * nx) / mb; b.vz -= (J * nz) / mb; a.wy = lim(a.wy + (na * J) / Ia, -4, 4); b.wy = lim(b.wy - (nb * J) / Ib, -4, 4); if (-vn > mx) { mx = -vn; this.gx = cx; this.gz = cz; this.culpa = (va[0] + vb[0]) * nx + (va[1] + vb[1]) * nz < 0 ? a : b; /* quién venía hacia el otro */ }
    }
    if (mx > 1.2) { const gx = this.gx, gz = this.gz; this.#golpe(a, mx * (2 * b.t.masa) / (a.t.masa + b.t.masa), gx, gz); this.#golpe(b, mx * (2 * a.t.masa) / (a.t.masa + b.t.masa), gx, gz); this.aviso('topon', { a, b, f: mx, culpa: this.culpa }); }
  }
  /** Activos cerca de un punto (usa la grilla del cuadro). */
  cercanos(x, z, r, fn) { if (!this.hash) return; for (let u = Math.floor((x - r) / 14); u <= Math.floor((x + r) / 14); u++) for (let w = Math.floor((z - r) / 14); w <= Math.floor((z + r) / 14); w++) { const q = this.hash.get(u * 7919 + w); if (q) for (const b of q) fn(b); } }

  // ------------------------------------------------------------ dibujo
  matriz(v, m = _m) { _e.set((v.cab || 0) - (v.bal || 0), v.giro, (v.lad || 0) + (v.bcv || 0), 'YXZ'); _q.setFromEuler(_e); return m.compose(_p.set(v.x, v.y, v.z), _q, _u); }
  dibujar(cam) {
    const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, DA = this.distAlta ** 2, DB = this.distBaja ** 2, zoom = 62 / cam.fov;
    const uno = (v, din) => {
      const dx = v.x - cx, dz = v.z - cz, d2 = (dx * dx + dz * dz + (v.y - cy) ** 2) / (zoom * zoom); if (d2 > DB) return; if (dx * fx + dz * fz < -v.t.L - 14) return; const L = this.lotes[v.id], m = this.matriz(v); if (d2 > DA) { L.lj.pon(m, v.col, din ? v.luces : 0, din ? v.inter : 0, v.placa, v.dano || v.polvo || 0); return; }
      const lu = din ? v.luces : 0, it = din ? v.inter : 0, da = v.dano || v.polvo || 0; L.op.pon(m, v.col, lu, it, v.placa, da); L.vi?.pon(m, v.col, lu, it, v.placa, da); const t = v.t, R = this.ruedas[t.rueda], es = t.r / (t.rueda === 'micro' ? .5 : .31), rod = v.rod || 0, q = Math.cos(rod) * es, w = Math.sin(rod) * es;
      for (let a = 0; a < 2; a++) for (const s of t.dosRuedas ? [0] : [1, -1]) { const g = a === 0 ? (v.dir || 0) : 0, cg = Math.cos(g), sg = Math.sin(g); _r.set(cg, sg * w, sg * q, s * t.trocha, 0, q, -w, t.r - (din ? (v.bal || 0) * t.ejes[a] * .8 : 0), -sg, cg * w, cg * q, t.ejes[a], 0, 0, 0, 1); _w.multiplyMatrices(m, _r); R.pon(_w, v.col, 0, 0, 0, 0); }
    };
    for (const v of this.lista) { if (v.t.aire) { this.#aire(v); continue; } uno(v, true); } for (const [c, l] of this.est) { if (cx < c.x0 - 330 || cz < c.z0 - 330 || cx > c.x0 + 842 || cz > c.z0 + 842) continue; for (const p of l) uno(p, false); }
    for (const k in this.lotes) { const L = this.lotes[k]; L.op.fin(); L.vi?.fin(); L.lj.fin(); } for (const k in this.ruedas) this.ruedas[k].fin();
  }
  #aire(v) { const g = v.grupo; _e.set(v.cab, v.giro, v.lad, 'YXZ'); g.quaternion.setFromEuler(_e); g.position.set(v.x, v.y, v.z); const est = v.cuerpo.geometry.attributes.iEst; if (est.array[0] !== v.luces || est.array[3] !== v.dano) { est.array[0] = v.luces; est.array[3] = v.dano; est.needsUpdate = true; } for (const r of v.rot) { const w = v.giroH * (r.r.eje === 'x' ? 4 : 1); if (r.r.eje === 'z') r.m.rotation.z = w; else if (r.r.eje === 'y') r.m.rotation.y = w; else r.m.rotation.x = w; r.d.material.opacity = Math.min(.22, v.motor * .26); r.m.visible = v.motor < .75 || r.r.eje === 'y'; } }
}
