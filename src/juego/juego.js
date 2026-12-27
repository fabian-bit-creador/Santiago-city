// Junta todos los sistemas y lleva el tiempo del juego.
import * as T from 'three';
import { U } from '../mundo/materiales.js';
import { NIVEL } from '../mundo/paleta.js';
import { X0, Z0, xz } from '../mundo/formato.js';
import { OBJ, S } from '../mundo/obrero.js';
import { Red, Gps } from './red.js';
import { Obstaculos } from './obstaculos.js';
import { Efectos } from './efectos.js';
import { Flota } from './flota.js';
import { Transito } from './transito.js';
import { Gentio, dif } from './gentio.js';
import { Jugador, mallaParacaidas } from './jugador.js';
import { Camara } from './camara.js';
import { Policia } from './policia.js';
import { Audio } from './audio.js';

export const LUGARES = {
  hospitales: [['Posta Central', -33.44205, -70.63735], ['Hospital del Salvador', -33.4362, -70.6236], ['Hospital Sótero del Río', -33.5772, -70.5812], ['Hospital Padre Hurtado', -33.5487, -70.6318], ['Hospital San Juan de Dios', -33.4373, -70.6822], ['Hospital de Maipú', -33.5122, -70.7755]].map(([nom, a, b]) => ({ nom, p: xz(a, b) })),
  comisarias: [['Primer Cuartel Centro', -33.4359, -70.6574], ['Cuartel La Pintana', -33.5862, -70.6292], ['Cuartel Puente Alto', -33.6078, -70.5792], ['Cuartel Providencia', -33.4284, -70.6167], ['Cuartel Maipú', -33.5107, -70.7583]].map(([nom, a, b]) => ({ nom, p: xz(a, b) })),
};
const A = {}, _m = new T.Matrix4(), _q = new T.Matrix4(), _v = new T.Vector3();

export class Juego {
  constructor(mundo, entrada) {
    this.mundo = mundo; this.ciudad = mundo.ciudad; this.clima = mundo.cielo.clima; this.entrada = entrada; this.foco = { x: 0, y: 0, z: 0 }; this.mira = { x: 0, z: 1 }; this.tiempo = 0; this.dt = .016; this.hora = 9.6; this.dia = 1; this.velHora = 1 / 60; this.noche = false; this.dinero = 15000; this.rep = { barrio: 0, calle: 0, ley: 0 }; this.apurado = false; this.dureza = 1; this.ui = null; this.accion = null; this.acciones = []; this.stats = {};
    this.red = new Red(this.ciudad); this.gps = new Gps(mundo.base); this.efectos = new Efectos(mundo); this.obst = new Obstaculos(this.ciudad, mundo.cerca); this.audio = new Audio(this); this.flota = new Flota(mundo, this.obst, this.efectos); this.gente = new Gentio(this); this.jug = new Jugador(this); this.transito = new Transito(this); this.camara = new Camara(this); this.policia = new Policia(this);
    this.ciudad.alLlegar = (c) => { this.red.agregar(c); this.flota.llegar(c); this.gente.llegar(c); this.alLlegar?.(c); }; this.ciudad.alIrse = (c) => { this.red.quitar(c); this.flota.irse(c); this.gente.irse(c); }; for (const c of this.ciudad.celdas.values()) if (c.red) this.ciudad.alLlegar(c);
    this.flota.aviso = (t, d) => this.#sucesoAuto(t, d); this.tela = mallaParacaidas(); this.tela.visible = false; mundo.cerca.add(this.tela); this.lluvia = 0; this.farolas = []; this.listaF = 0;
  }
  comunaEn(x, z) { const c = this.mundo.meta.comunas, i = Math.floor((z - Z0) / c.paso) * c.w + Math.floor((x - X0) / c.paso); return c.nombres[this.mundo.rel.comuna[i] - 1] || ''; }
  nivelEn(x, z) { return NIVEL[this.comunaEn(x, z)] ?? 0; }
  /** Altura del suelo a nivel de calle (sin contar techos). */
  piso(x, z) { return this.ciudad.suelo(x, z, this.ciudad.terreno(x, z) + 1.2, .8, {}).y; }
  aviso(t, k) { this.ui?.aviso(t, k); }
  /** Recuerda los controles al subirse a una nave. */
  ayudaVuelo(v) { const t = this.entrada.tactil; this.aviso(v.t.aire === 'ala' ? (t ? 'Mantén Potencia y despega sola. Sube y Baja mueven la nariz, la palanca gira' : 'Mantén W y despega sola. Espacio sube, C baja, A y D giran, S frena') : t ? 'Sube y Baja cambian la altura. La palanca avanza y gira' : 'Espacio sube y C baja. W avanza, A y D giran', 'vuelo'); }
  plata(n, motivo) { this.dinero = Math.max(0, Math.round(this.dinero + n)); this.ui?.plata(n, motivo); if (n) this.audio.moneda(); }
  /** Pide una foto: se copia del cuadro que se está por dibujar. */
  foto() { this.fotoPend = true; }
  #revelar() {
    this.fotoPend = false; const s = this.mundo.r.domElement, W = 384, H = 240, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = Math.min(s.width / W, s.height / H), w = W * k, h = H * k; let url = ''; try { g.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, W, H); url = c.toDataURL('image/jpeg', .74); } catch { /* sin permiso para leer el lienzo */ }
    this.audio.foto(); this.ui?.destello(); this.historia?.alFotografiar?.(url);
  }
  alarma(v) { if (v.t.dosRuedas) return; v.suena = 8; v.inter = 3; v.alarmaHasta = this.tiempo + 8; }

  #sucesoAuto(t, d) {
    const u = this.jug, mio = u.auto; if (t === 'choque') { const { v, f, x, z } = d, y = v.y + .5; if (f > 2) this.audio.golpe(x, y, z, f); if (v === mio) { this.efectos.sacudir(x, y, z, Math.min(1.4, f * .11)); if (v.t.dosRuedas ? f > 7 : f > 10) u.golpear(v.t.dosRuedas ? (f - 7) * 5 : f - 10, 0, 0, { caida: true }); if (v.t.dosRuedas && f > 7.5) { const vx = v.vx, vz = v.vz; u.salir(true); u.vx = -vx * .4; u.vz = -vz * .4; u.vy = 4; u.enSuelo = false; u.caido = 2; u.kc = 1; } this.ultChoque = this.tiempo; } }
    else if (t === 'topon') { const { a, b, f } = d; if (a === mio || b === mio) { const o = a === mio ? b : a; if (o.chofer && o.chofer !== u && f > 2) { if (d.culpa === mio) { if (o.id !== 'patrulla') { if (f > 5) this.policia.delito('choque', o.x, o.z); } else if (f > 4 && !(this.topeP > this.tiempo)) { this.topeP = this.tiempo + 3; this.policia.delito('danos', o.x, o.z); } } if (Math.random() < .55 && !(o.queja > this.tiempo)) { o.queja = this.tiempo + 6; this.ui?.globo({ get x() { return o.x; }, get y() { return o.y + .3; }, get z() { return o.z; } }, null, 2.6, 'choque'); this.audio.bocina(o, .8); } if (f > 9 && o.chofer.valor > .7 && o.dano < 1 && !o.importante) this.enojado = { v: o, t: this.tiempo + 1.6 }; } } }
    else if (t === 'poste') { this.audio.metal(d.e.x, d.e.y + 1, d.e.z); if (d.v === mio) this.efectos.sacudir(d.v.x, d.v.y, d.v.z, .5); }
    else if (t === 'explota') { const v = d; this.audio.explosion(v.x, v.y, v.z); for (const p of [...this.gente.lista]) { const D = Math.hypot(p.x - v.x, p.z - v.z); if (D < 8 && !p.auto) this.gente.golpear(p, 130 - D * 14, (p.x - v.x) / (D || 1), (p.z - v.z) / (D || 1), { tumba: true, fuerza: 2.4, autor: v.tomado ? u : null }); } if (v.chofer === u) { u.vida = Math.min(u.vida, 1); u.salir(true); u.golpear(999, 0, 0, { caida: true }); } else if (!u.auto) { const D = Math.hypot(u.x - v.x, u.z - v.z); if (D < 8) u.golpear(95 - D * 11, (u.x - v.x) / (D || 1), (u.z - v.z) / (D || 1), { tumba: true, fuerza: 2 }); } for (const o of this.flota.lista) if (o !== v && Math.hypot(o.x - v.x, o.z - v.z) < 7) { this.flota.danar(o, .5); o.dormido = false; } if (v.chofer && v.chofer !== u) v.chofer = null; v.pas.length = 0; this.gente.asustar(v.x, v.z, 60, 2, u); if (v.tomado && !v.mio && !this.policia.nivel) this.policia.delito('explosion', v.x, v.z); this.alExplotar?.(v); }
  }

  /** Lleva al jugador a otra parte y espera a que cargue la ciudad. */
  async viajar(x, z, giro = 0, o = {}) {
    const u = this.jug; this.viajando = true; this.apurado = true; u.congelado++; await this.ui?.telon(true, o.texto); for (const p of [...this.gente.lista]) if (p.amb) this.gente.quitar(p); for (const v of [...this.flota.lista]) if (!v.importante && v !== u.auto) this.flota.quitar(v); if (!o.conAuto) u.poner(x, z, giro); else { const v = u.auto; v.x = x; v.z = z; v.giro = giro; v.vx = v.vz = 0; v.y = this.ciudad.terreno(x, z) + .1; } this.foco.x = x; this.foco.z = z; const t0 = performance.now(); this.ciudad.apuro = true; do { await new Promise((r) => setTimeout(r, 40)); } while ((this.ciudad.faltanCerca > 0 || !this.ciudad.celda(x, z)?.occ || this.ciudad.llegadas.length) && performance.now() - t0 < 25000);
    const p = o.punto ? o.punto() : o.vereda ? this.enVereda(x, z) : null; if (p) { x = p.x; z = p.z; giro = p.giro; } if (!o.conAuto) { const q = { x, z }; this.ciudad.chocar(q, .4, this.ciudad.terreno(x, z), 1.7); u.poner(q.x, q.z, giro); } else { const v = u.auto, q = this.enCuneta(x, z, 140, v.t.w) || { x, z, giro }; for (const o of [...this.flota.lista]) if (o !== v && !o.importante && Math.hypot(o.x - q.x, o.z - q.z) < 7) this.flota.quitar(o); v.x = q.x; v.z = q.z; v.giro = q.giro; v.vx = v.vz = v.vl = 0; v.y = q.y ?? this.ciudad.suelo(q.x, q.z, 1e9, 1).y; } this.camara.detras(); this.ciudad.apuro = false; this.paso(1 / 30); this.paso(1 / 30); this.apurado = false; this.viajando = false; u.congelado--; await this.ui?.telon(false);
  }
  /** Punto de vereda más cercano. */
  enVereda(x, z, max = 60) { const F = (t) => t.cl >= 2 && t.cl <= 6 && !t.alto && t.nom, R = this.red, C = this.ciudad; let q0 = null; for (const c of [R.cercano(x, z, Math.min(max, 45), F), R.cercano(x, z, max, (t) => t.cl >= 2 && t.cl <= 7 && !t.alto), R.cercano(x, z, max * 2.2, F)]) { if (!c) continue; R.punto(c.t, c.s, A); const l0 = (z - A.z) * A.tx - (x - A.x) * A.tz > 0 ? 1 : -1;
      for (const l of [l0, -l0]) { const base = this.gente.vereda(c.t, l) ?? c.t.w / 2 + 1; for (const ds of [0, 2.5, -2.5, 5, -5, 8, -8, 12, -12, 17, -17]) { const s = c.s + ds; if (ds && (s < .5 || s > c.t.L - .5)) continue; R.punto(c.t, s, A); for (const m of [0, .5, 1]) { const o = Math.max(c.t.w / 2 - .3, base - m) * l, q = { x: A.x - A.tz * o, z: A.z + A.tx * o, giro: Math.atan2(A.tz * l, -A.tx * l), calle: c }; q0 ||= q; if (C.codigo(q.x, q.z) !== 1 && !C.chocar({ x: q.x, z: q.z }, .35, this.piso(q.x, q.z) + .2, 1.4, {})) return q; } } } }
    return q0; }
  /** Lugar junto a la cuneta para dejar un auto. */
  enCuneta(x, z, max = 60, w = 1.8) { const c = this.red.cercano(x, z, max, (t) => t.cl >= 2 && t.cl <= 6 && t.w > 4.5 && !t.alto); if (!c) return null; this.red.punto(c.t, Math.max(3, Math.min(c.t.L - 3, c.s)), A); const l = (z - A.z) * A.tx - (x - A.x) * A.tz > 0 ? 1 : -1, d = c.t.una ? 1 : l, o = (c.t.w / 2 - w / 2 - .15) * l; return { x: A.x - A.tz * o, z: A.z + A.tx * o, giro: Math.atan2(A.tx * d, A.tz * d), y: A.y + .05 }; }
  cercanoDe(l, x, z) { let m = null, d = 1e9; for (const e of l) { const q = Math.hypot(e.p[0] - x, e.p[1] - z); if (q < d) { d = q; m = e; } } return m; }

  async morir() { if (this.cayendo) return; this.cayendo = true; const u = this.jug; this.audio.fanfarria(false); await this.ui?.cartelFin('hospital'); this.alPerder?.('muerte'); const h = this.cercanoDe(LUGARES.hospitales, u.x, u.z), cobro = Math.min(30000, Math.round(this.dinero * .12 / 100) * 100); if (u.auto) u.salir(true); await this.viajar(h.p[0], h.p[1], 0, { vereda: true, texto: h.nom }); Object.assign(u, { vivo: true, vida: 100, caido: 0, chaleco: 0, aguante: 100 }); this.policia.limpiar(true); if (cobro) this.plata(-cobro, 'Atención de urgencia'); this.cayendo = false; this.guardar?.(); }
  async detenido() { if (this.cayendo || !this.jug.vivo) return; this.cayendo = true; const u = this.jug; u.congelado++; u.gestoForzado = 'manosArriba'; this.audio.fanfarria(false); await this.ui?.cartelFin('detenido'); u.gestoForzado = null; this.alPerder?.('arresto'); const h = this.cercanoDe(LUGARES.comisarias, u.x, u.z), multa = Math.min(60000, 8000 + this.policia.nivel * 7000, this.dinero); if (u.auto) u.salir(true); await this.viajar(h.p[0], h.p[1], 0, { vereda: true, texto: h.nom }); u.congelado--; u.armas = { punos: 1, camara: 1 }; u.balas = 0; u.elegir('punos'); u.vida = Math.max(60, u.vida); u.caido = 0; this.policia.limpiar(true); if (multa) this.plata(-multa, 'Multa y fianza'); this.rep.ley -= 1; this.cayendo = false; this.guardar?.(); }

  // ------------------------------------------------------------ cuadro
  /** Avanza la simulación sin dibujar, para los equipos que dan pocos cuadros. Las teclas recién apretadas esperan a paso(). */
  avanzar(dt) { const e = this.entrada, n = e.nuevas, lx = e.lx, ly = e.ly; e.nuevas = new Set(); e.lx = e.ly = 0; this.#simular(dt); for (const a of e.nuevas) n.add(a); e.nuevas = n; e.lx = lx; e.ly = ly; }
  #simular(dt) {
    this.dt = dt; const u = this.jug; this.tiempo += dt; U.uT.value = this.tiempo; const ci = this.mundo.cielo; this.hora += dt * this.velHora; if (this.hora >= 24) { this.hora -= 24; this.dia++; } if (Math.abs(this.hora - (this.uh ?? -9)) > .012 || this.climaCambia) { this.uh = this.hora; ci.hora = this.hora; ci.actualizar(); this.noche = ci.noche > .35; } this.#clima(dt); this.flota.lluvia = this.clima.lluvia;
    this.historia?.antes?.(dt); u.actualizar(dt); this.flota.actualizar(dt, u); this.transito.actualizar(dt); this.gente.actualizar(dt); this.policia.actualizar(dt); this.obst.actualizar(dt); this.historia?.actualizar(dt); if (this.enojado && this.tiempo > this.enojado.t) { const v = this.enojado.v; this.enojado = null; if (v.chofer && v.chofer !== u && !v.fuera && Math.hypot(v.x - u.x, v.z - u.z) < 25 && Math.hypot(v.vx, v.vz) < 2) { const p = this.gente.bajar(v, v.chofer, { bravo: true, vuelve: true }); v.importante = false; this.gente.pelear(p, u); } }
  }
  /** Avanza la simulación y dibuja. total: lo que duró el cuadro completo, si hubo pasos previos con avanzar(). */
  paso(dt, total = dt) {
    const e = this.entrada, u = this.jug, C = this.ciudad; e.leer(); this.#simular(dt); const f = this.foco, l = u.lugar; if (!this.viajando) { f.x = l.x; f.y = l.y; f.z = l.z; } this.camara.actualizar(total); this.efectos.actualizar(total); const c = this.mundo.cam.position; C.actualizar(f.x, c.y, f.z, l.vx || 0, l.vz || 0); C.recolectar(f.x, f.y, f.z);
    this.tela.visible = !!u.para; if (u.para) { this.tela.position.set(u.x, u.y + 5.4, u.z); this.tela.rotation.y = u.giro; } this.#luces(); this.flota.dibujar(this.mundo.cam); this.gente.dibujar(this.mundo.cam, total); this.efectos.cerrar(); this.mundo.dibujar(); if (this.fotoPend) this.#revelar(); this.#interaccion(); this.audio.actualizar(total); this.ui?.actualizar(total); e.fin();
  }

  #clima(dt) { const k = this.clima, m = this.climaMeta; this.climaCambia = false; if (m) { for (const q of ['nubes', 'smog', 'lluvia']) { const d = (m[q] ?? k[q]) - k[q]; if (Math.abs(d) > .003) { k[q] += Math.sign(d) * Math.min(Math.abs(d), dt * .05); this.climaCambia = true; } } } else if (!this.climaFijo && this.tiempo > (this.proxClima ?? 240)) { this.proxClima = this.tiempo + 260 + Math.random() * 400; const r = Math.random(); this.climaMeta = r < .5 ? { nubes: .15 + Math.random() * .25, smog: .15 + Math.random() * .35, lluvia: 0 } : r < .82 ? { nubes: .55 + Math.random() * .3, smog: .2, lluvia: 0 } : { nubes: .95, smog: .05, lluvia: .5 + Math.random() * .5 }; } this.efectos.agua.actualizar(dt, k.lluvia, this.mundo.cam.position, this.mira, this.ciudad); }

  /** Brillos y conos de focos cuando oscurece; sirenas a toda hora. */
  #luces() {
    const E = this.efectos, c = this.mundo.cam.position, N = U.uNoche.value, t = this.tiempo; for (const v of this.flota.lista) { const dx = c.x - v.x, dz = c.z - v.z, d2 = dx * dx + dz * dz; if (d2 > 48000) continue; if (v.alarmaHasta && t > v.alarmaHasta) { v.alarmaHasta = 0; v.inter = 0; } const s = Math.sin(v.giro), k = Math.cos(v.giro), a = v.t, fr = (dx * s + dz * k) / Math.sqrt(d2 + 1), pon = (x, y, z, r, g, b, w) => E.brillo(v.x + k * x + s * z, v.y + y, v.z - s * x + k * z, r, g, b, w), hy = a.dosRuedas ? .85 : a.masa > 4000 ? .8 : .66;
      if (v.luces & 8 && !a.aire) { const f = Math.floor(t * 7) & 1; for (const l of [1, -1]) if ((l > 0) === !!f) pon(l * a.w * .22, a.h + .1, a.dz ?? 0, f ? 3 : .2, .1, f ? .2 : 3.4, 1.5 + N * 1.4); } if (a.aire) { const en = (x, y, z, r, g, b, w) => { _v.set(x, y, z).applyQuaternion(v.grupo.quaternion); E.brillo(v.x + _v.x, v.y + _v.y, v.z + _v.z, r, g, b, w); }; if (Math.sin(t * 5) > .8) en(...a.cola, 3, .2, .1, .4 + N * .6); if (N > .1) { en(0, .8, a.L * .32, 2, 1.9, 1.6, 1.3); if (a.puntas) { const [x, y, z] = a.puntas; en(x, y, z, 1.8, .12, .06, .4); en(-x, y, z, .06, 1.8, .4, .4); } } continue; }
      if (v.luces & 1 && N > .05) { if (fr > -.1) for (const l of a.dosRuedas ? [0] : [1, -1]) pon(l * a.w * .37, hy, a.L / 2 + .04, 1.7 * N, 1.55 * N, 1.15 * N, .5 + .8 * Math.max(0, fr)); if (fr < .25) for (const l of a.dosRuedas ? [0] : [1, -1]) pon(l * a.w * .4, hy + .12, -a.L / 2 - .04, (v.luces & 2 ? 2.2 : .8) * N, .05, .03, v.luces & 2 ? .75 : .45); if (d2 < 12000) { _m.makeRotationY(v.giro).setPosition(v.x + s * a.L * .5, v.y + .12, v.z + k * a.L * .5); _q.makeScale(6.5, 1, 17); E.cono(_m.multiply(_q)); } } }
    if (N > .1) { if (this.fl !== this.ciudad.foco.x + this.ciudad.foco.z * 7) { this.fl = this.ciudad.foco.x + this.ciudad.foco.z * 7; this.farolas.length = 0; const q = this.ciudad.foco; for (const e of this.ciudad.celdas.values()) { if (!e.obj || Math.abs(e.x0 + 256 - q.x) > 420 || Math.abs(e.z0 + 256 - q.z) > 420) continue; const O = e.obj; for (let i = 0; i < O.length; i += 6) { const p = O[i]; if ((p !== OBJ.FAROL && p !== OBJ.POSTE) || O[i + 5] < 0) continue; const h = p === OBJ.FAROL ? [2.3, 8.66] : [1.76, 7.4], x = O[i + 1] + e.x0 + Math.sin(O[i + 4]) * h[0], z = O[i + 3] + e.z0 + Math.cos(O[i + 4]) * h[0], d = Math.hypot(x - q.x, z - q.z); if (d < 150) this.farolas.push([d, x, O[i + 2] + h[1], z]); } } this.farolas.sort((a, b) => a[0] - b[0]); this.farolas.length = Math.min(this.farolas.length, 130); } for (const [d, x, y, z] of this.farolas) { const f = N * Math.max(.15, 1 - d / 170); E.brillo(x, y, z, 1.5 * f, .95 * f, .45 * f, 1.5); } }
    if (E.foco) { const f = E.foco; E.foco = null; _m.makeRotationY(0).setPosition(f.x, f.y + .1, f.z - 3.5); _q.makeScale(7, 1, 7); E.cono(_m.multiply(_q)); }
  }

  /** Busca qué se puede hacer con la tecla E. */
  #interaccion() {
    const u = this.jug; let m = null, md = 1e9; if (u.vivo && !u.congelado && !this.ui?.modal) { for (const a of this.acciones) { if (a.auto ? !u.auto : u.auto && !a.ambos) continue; const d = Math.hypot(a.x - u.x, a.z - u.z); if (d < (a.r || 2) && Math.abs((a.y ?? u.y) - u.y) < 3 && d - (a.pri || 0) < md && (!a.si || a.si())) { md = d - (a.pri || 0); m = a; } } if (!m) m = this.historia?.accion?.(u) || null; } this.accion = m; if (this.ui) this.ui.accion(m); }
  agregarAccion(a) { this.acciones.push(a); return { quitar: () => { const i = this.acciones.indexOf(a); if (i >= 0) this.acciones.splice(i, 1); }, a }; }
}
export { dif, S };
