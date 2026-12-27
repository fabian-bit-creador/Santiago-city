// Policía Metropolitana: delitos, estrellas, persecución, arresto y helicóptero.
import { Conductor } from './conductor.js';
import { frase } from './frases.js';

const A = {}, SAL = {}, lim = (v, a, b) => (v < a ? a : v > b ? b : v);
// calor que suma cada delito y si se busca aunque nadie llame
const DELITO = { choque: [4, 0], danos: [8, 0], agresion: [16, 0], robo: [26, 0], atropello: [30, .5], disparar: [55, 1], balacera: [38, 1], agredirPolicia: [70, 1], dispararPolicia: [120, 1], robarPatrulla: [110, 1], fuga: [60, 1], explosion: [80, 1] };
const NIVEL = [0, 20, 90, 200, 380, 620], LEVE = { choque: 5, danos: 10 };

export class Policia {
  constructor(j) { this.j = j; this.calor = 0; this.nivel = 0; this.busca = 0; this.autos = []; this.pie = []; this.prox = 0; this.x = this.z = 0; this.activa = true; this.arr = 0; this.visto = 99; this.helo = null; }
  get buscado() { return this.nivel > 0; }

  /** ¿Algún policía ve este punto? */
  ve(x, z, r = 55) { for (const p of this.j.gente.lista) if (p.bando === 'policia' && p.est !== 'ko' && !p.auto && Math.hypot(p.x - x, p.z - z) < r) return true; for (const v of this.j.flota.lista) if (v.id === 'patrulla' && v.chofer && v.chofer !== this.j.jug && v.dano < 1 && Math.hypot(v.x - x, v.z - z) < r) return true; return false; }

  delito(k, x, z, victima) {
    if (!this.activa || this.j.sinPolicia) return; const [c, grave] = DELITO[k] || [10, 0], u = this.j.jug; if (victima?.bando && !['civil', 'policia'].includes(victima.bando)) return; if (LEVE[k] && this.calor + LEVE[k] >= NIVEL[3]) return; /* choques y abollones solos no suben de 2 estrellas */ this.x = x; this.z = z; const visto = this.ve(x, z); if (this.nivel > 0 && !visto && this.visto > 3 && grave < 1) this.calor = Math.min(NIVEL[Math.min(5, this.nivel + 1)] - 1, this.calor + c * .4); else if (this.nivel > 0 || visto || grave >= 1) { this.#sumar(c * (visto ? 1.25 : 1)); } else { this.pend = Math.min(90, (this.pend || 0) + c); if (grave && Math.random() < grave) this.#sumar(c); } this.ultimo = k; this.j.alDelito?.(k, victima); void u;
  }
  /** Un testigo termina de llamar. */
  reporte(x, z) { if (!this.activa || this.j.sinPolicia) return; this.x = x; this.z = z; this.#sumar(Math.max(20, this.pend || 0)); this.pend = 0; }
  #sumar(c) { this.calor = Math.min(760, this.calor + c); let n = 0; while (n < 5 && this.calor >= NIVEL[n + 1]) n++; if (n > this.nivel) { if (!this.nivel) this.prox = Math.max(this.prox, n > 2 ? 1 : 3.5); /* un respiro antes de que lleguen */ this.nivel = n; this.j.ui?.estrellas(n); this.j.alBuscar?.(n); } this.busca = 0; this.visto = Math.min(this.visto, 1); this.x = this.j.jug.x; this.z = this.j.jug.z; }
  subirA(n) { if (n > this.nivel) this.#sumar(NIVEL[n] - this.calor + 5); }
  limpiar(quedan = false) { this.calor = this.nivel = this.pend = 0; this.arr = 0; this.j.ui?.estrellas(0); for (const e of this.autos) { e.v.sirena = false; e.v.luces &= ~8; if (e.v.fuera) continue; if (e.v.chofer && e.v.chofer !== this.j.jug) { e.v.importante = false; e.v.espera = .5; if (!this.j.transito.lista.includes(e.v)) this.j.transito.lista.push(e.v); } else if (!quedan) e.v.importante = false; } for (const p of this.pie) { if (p.fuera || p.est === 'ko') continue; p.obj = null; p.amb = true; this.j.gente.caminar(p); } this.autos = []; this.pie = []; if (this.helo) this.helo.va = true; }

  /** Un policía llega cerca del sospechoso: intenta detenerlo. Devuelve true si se encarga. */
  cerca(p, o, D) {
    const j = this.j; if (o !== j.jug || !j.jug.vivo) return false; const v = o.auto, vel = v ? Math.hypot(v.vx, v.vz) : Math.hypot(o.vx, o.vz); if (this.nivel >= 3 || j.jug.apunta > .5) { if (D > 3) return false; } if (D < (v ? 3 : 2.1) && vel < 1.6) { this.arr += j.dt * (o.caido > 0 ? 2.5 : 1); this.tocando = .3; if (this.arr > .3 && !(p.mudo > j.gente.t)) j.gente.decir(p, 'policia', 1.6); if (this.arr > (v ? 3 : 2.1)) this.#detener(); return true; } return false;
  }
  /** Con 1 o 2 estrellas, si te golpean hasta el límite te reducen en vez de matarte. */
  reducir() { if (this.activa && this.nivel && this.nivel < 3) this.#detener(); }
  #detener() { this.arr = 0; if (this.j.detenido) this.j.detenido(); }

  #llegar(t) { // una patrulla nueva por una calle a la vuelta de donde te vieron por última vez
    const j = this.j, l = j.jug.lugar, ojo = this.visto < 3, u = ojo ? l : this, T = j.red.tramos; if (!ojo && Math.hypot(l.x - this.x, l.z - this.z) > 230) return null; for (let q = 0; q < 60; q++) { const e = T[Math.floor(Math.random() * T.length)]; if (!e || e.cl > 6 || e.w < 5 || e.L < 14 || e.alto) continue; j.red.punto(e, e.L / 2, A); const dx = A.x - u.x, dz = A.z - u.z, r = Math.hypot(dx, dz); if (r < 80 || r > (q < 30 ? 140 : 230) || (!ojo && Math.hypot(A.x - l.x, A.z - l.z) < 110) || (dx * j.mira.x + dz * j.mira.z > r * .4 && r < 110)) continue; let ch = false; for (const v of j.flota.lista) if (Math.hypot(v.x - A.x, v.z - A.z) < 8) ch = true; if (ch) continue; const d = e.una || A.tx * -dx + A.tz * -dz > 0 ? 1 : -1, o = j.red.carril(e, 0); return this.#patrulla(A.x - A.tz * d * o, A.z + A.tx * d * o, Math.atan2(A.tx * d, A.tz * d), A.y + .05, t); } return null;
  }
  #patrulla(x, z, g, y, t) { const j = this.j, v = j.flota.crear('patrulla', x, z, g, { y, color: '#ffffff', chofer: j.gente.chofer('patrulla'), sirena: true, luces: 8, blindaje: .7 }); v.pas.push(j.gente.chofer('patrulla')); v.vx = Math.sin(g) * 9; v.vz = Math.cos(g) * 9; const c = new Conductor(j, v, () => this.#donde(), { ...this.#estilo(), directo: 40 }), e = { v, c, t: 0 }; this.autos.push(e); void t; return e; }
  /** Cómo manejan según el nivel: con 1 o 2 estrellas siguen y rodean; desde 3, embisten. */
  #estilo() { const n = this.nivel, b = n >= 3; return { vel: 14.5 + n * 2.4, bravo: b, llegada: b ? 5.5 : 9 }; }
  /** Dónde creen que está: la posición real si lo ven, si no la última conocida. */
  #donde() { return this.visto < 2.5 ? this.j.jug.lugar : this; }

  actualizar(dt) {
    const j = this.j, u = j.jug, n = this.nivel; this.tocando = (this.tocando || 0) - dt; if (this.tocando < 0) this.arr = Math.max(0, this.arr - dt * 1.5); if (this.pend && Math.random() < dt * .05) this.pend *= .5; this.#aire(dt); if (!n) { this.#rondas(dt); return; }
    // ¿Lo están viendo?
    this.pv = (this.pv || 0) - dt; if (this.pv < 0) { this.pv = .35; let si = false; const mira = (x, y, z, r, g) => { if (si) return; const dx = u.x - x, dy = u.y + 1 - y, dz = u.z - z, d = Math.hypot(dx, dy, dz); if (d > r || (g !== undefined && d > 22 && (dx * Math.sin(g) + dz * Math.cos(g)) / d < -.15)) return; if (d < 9 || j.ciudad.rayo(x, y, z, dx / d, dy / d, dz / d, d) > d - 1.4) si = true; }; for (const p of this.pie) if (!p.fuera && p.est !== 'ko' && p.est !== 'caido') mira(p.x, p.y + 1.6, p.z, 52, p.giro); for (const e of this.autos) if (e.v.chofer && !e.v.fuera && e.v.dano < 1) mira(e.v.x, e.v.y + 1.4, e.v.z, 72, e.v.giro); if (this.helo && !this.helo.va) mira(this.helo.v.x, this.helo.v.y, this.helo.v.z, 170); if (si) { this.visto = 0; this.x = u.x; this.z = u.z; } }
    this.visto += dt; if (this.visto > 3) { this.busca += dt; if (this.busca > 8 + n * 3) { this.nivel--; this.busca = 0; this.calor = this.nivel ? NIVEL[this.nivel] + 5 : 0; j.ui?.estrellas(this.nivel); if (!this.nivel) { this.limpiar(); j.alLibrar?.(); } return; } } else this.busca = Math.max(0, this.busca - dt * 3);
    if (u.auto && !u.auto.t.aire) u.auto.fragil = n < 4 ? .4 : .6;
    // Refuerzos
    const es = this.#estilo(); for (const e of this.autos) Object.assign(e.c, es); this.prox -= dt; const meta = [0, 1, 2, 3, 4, 6][n]; this.autos = this.autos.filter((e) => { const v = e.v; if (v.fuera || v.chofer === u) return false; const r = Math.hypot(v.x - u.x, v.z - u.z); if (r > 300 || (v.dano >= 1 && r > 60) || (!v.chofer && !v.pas.length && r > 90)) { if (r > 110) j.flota.quitar(v); return r <= 110; } return true; }); let act = 0; for (const e of this.autos) if (e.v.chofer && e.v.dano < 1) act++; if (this.prox < 0 && act < meta && this.autos.length < meta + 1) { this.prox = 2.4 + Math.random() * 2.5; this.#llegar(); }
    for (const e of this.autos) { const v = e.v; e.t += dt; if (!v.chofer || v.dano >= 1) { if (v.dano >= 1 && v.chofer && v.chofer !== u) { this.#desembarcar(e); } continue; } e.c.actualizar(dt); const D = Math.hypot(u.x - v.x, u.z - v.z), vu = u.auto ? Math.hypot(u.auto.vx, u.auto.vz) : 0; if (u.auto && this.nivel >= 3 && D < 9 && vu > 5) { v.ctrl.fr = 0; v.ctrl.ac = 1; } else if (u.auto && this.nivel < 3 && D < 12 && vu > 3 && v.vl > vu) { v.ctrl.ac = 0; v.ctrl.fr = Math.min(1, (v.vl - vu) * .2); } if (D < (u.auto ? 13 : 19) && vu < 2.4 && Math.hypot(v.vx, v.vz) < 6 && this.visto < 1.5) { v.ctrl.fr = 1; v.ctrl.ac = 0; if (Math.abs(v.vl) < 1.6 && this.pie.length < 2 * n) this.#desembarcar(e); } }
    this.pie = this.pie.filter((p) => !p.fuera && p.est !== 'ko'); for (const p of this.pie) { const D = Math.hypot(p.x - u.x, p.z - u.z); p.arma = this.nivel >= 3 || (u.arma === 'pistola' && u.apunta > .3) ? 'pistola' : D < 6 && this.nivel >= 2 ? 'bate' : null; p.punteria = .5 + this.nivel * .06; p.dano = 5 + this.nivel; if (D > 130) j.gente.quitar(p); else if (p.est === 'fijo' || p.est === 'camina') j.gente.pelear(p, u); else if (u.auto && Math.hypot(u.auto.vx, u.auto.vz) > 7 && D > 14 && p.est === 'pelea' && this.nivel < 3) this.#volver(p); }
    if (n >= 4 && !this.helo && Math.random() < dt * .25) this.#traerHelo();
  }
  #desembarcar(e) { const j = this.j, v = e.v; for (const [c, lado] of [[v.chofer, 1], [v.pas[0], -1]]) { if (!c || c === j.jug) continue; const p = j.gente.bajar(v, c, { lado, bando: 'policia', tipo: 'policia', vida: 90, vidaMax: 90, amb: true, est: 'fijo', casa: v }); this.pie.push(p); j.gente.pelear(p, j.jug); } v.chofer = null; v.pas.length = 0; v.ctrl.ac = 0; v.ctrl.mano = 1; j.audio?.puerta(v.x, v.y, v.z); }
  #volver(p) { const v = p.casa, j = this.j; if (!v || v.fuera || v.dano >= 1 || v.chofer) return; const D = Math.hypot(v.x - p.x, v.z - p.z); if (D > 40) return; if (p.est !== 'ir') j.gente.ir(p, v.x, v.z, { vel: 5.6, m: v.t.L * .45 }).then(() => { if (v.fuera || v.dano >= 1 || v.chofer || !this.nivel) return; const c = { look: p.look, tipo: 'policia', pose: p.pose, des: p.des, k: p.k, valor: 1 }; v.chofer = c; v.pas = [j.gente.chofer('patrulla')]; v.ctrl.mano = 0; v.dormido = false; j.gente.quitar(p); }); }

  /** Patrullas y policías a pie de ronda cuando no pasa nada. */
  #rondas(dt) { const j = this.j; this.pr = (this.pr ?? 12) - dt; if (this.pr > 0) return; this.pr = 25 + Math.random() * 40; let n = 0; for (const v of j.transito.lista) if (v.id === 'patrulla') n++; if (n) return; const T = j.red.tramos; for (let q = 0; q < 30; q++) { const t = T[Math.floor(Math.random() * T.length)]; if (!t || t.cl < 2 || t.cl > 5 || t.L < 25) continue; j.red.punto(t, t.L / 2, A); const r = Math.hypot(A.x - j.foco.x, A.z - j.foco.z); if (r < 130 || r > 230) continue; const v = j.transito.nacer('patrulla', t, 1, t.L / 2, 0); v.col = [1, 1, 1]; v.pas.push(j.gente.chofer('patrulla')); return; } }

  // ------------------------------------------------------------ helicóptero
  #traerHelo() { const j = this.j, u = j.jug, a = Math.random() * 6.28, x = u.x + Math.sin(a) * 260, z = u.z + Math.cos(a) * 260, v = j.flota.crear('helicoptero', x, z, a + Math.PI, { y: j.ciudad.terreno(x, z) + 90, color: '#ffffff', chofer: j.gente.chofer('patrulla'), motor0: 1, bloqueado: 'Está en vuelo' }); v.motor = 1; v.luces = 9; this.helo = { v, a, cd: 2 }; j.ui?.radio?.('Policía Metropolitana', 'Unidad aérea en camino.'); }
  #aire(dt) {
    const h = this.helo; if (!h) return; const j = this.j, v = h.v, u = j.jug; v.giroH += dt * 52; if (v.dano >= 1) { v.vy = Math.max(-26, (v.vy || 0) - 9 * dt); v.wy = 3; v.giro += 3 * dt; v.y += v.vy * dt; v.x += v.vx * dt; v.z += v.vz * dt; if (v.y < j.ciudad.suelo(v.x, v.z, v.y, 2, SAL).y + .5) { j.efectos.explosion(v.x, v.y, v.z); j.flota.quitar(v); this.helo = null; } return; }
    h.a += dt * .16; const m = this.visto < 4 ? u : this; let tx = m.x + Math.sin(h.a) * 34, tz = m.z + Math.cos(h.a) * 34; if (h.va) { tx = v.x + Math.sin(v.giro) * 200; tz = v.z + Math.cos(v.giro) * 200; if (Math.hypot(v.x - u.x, v.z - u.z) > 420) { j.flota.quitar(v); this.helo = null; return; } } let alto = 0; for (let i = 0; i < 4; i++) { const q = i * 1.57; alto = Math.max(alto, j.ciudad.suelo(v.x + Math.sin(q) * 14, v.z + Math.cos(q) * 14, 1e5, 1, SAL).y); } const ty = Math.max(alto + 16, j.ciudad.terreno(m.x, m.z) + 38); const ax = lim((tx - v.x) * .22, -21, 21), az = lim((tz - v.z) * .22, -21, 21); v.vx += (ax - v.vx) * Math.min(1, dt * .9); v.vz += (az - v.vz) * Math.min(1, dt * .9); v.vy = lim((ty - v.y) * .5, -7, 9); v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt; let g = Math.atan2(u.x - v.x, u.z - v.z) - v.giro; while (g > Math.PI) g -= 6.283; while (g < -Math.PI) g += 6.283; v.giro += lim(g, -1, 1) * dt * 1.3; const s = Math.sin(v.giro), c = Math.cos(v.giro); v.cab = (v.vx * s + v.vz * c) * .012; v.lad = -(v.vx * c - v.vz * s) * .012; v.vl = Math.hypot(v.vx, v.vz); v.luces = 9;
    if (this.visto < 2 && j.noche) j.efectos.foco = { x: u.x, y: u.y, z: u.z, hx: v.x, hy: v.y, hz: v.z }; h.cd -= dt; if (this.nivel >= 5 && !h.va && h.cd < 0 && this.visto < 1 && u.vivo) { h.cd = 1.5 + Math.random(); const dx = u.x - v.x, dy = u.y + 1 - v.y, dz = u.z - v.z, L = Math.hypot(dx, dy, dz), e = () => (Math.random() - .5) * .09; j.gente.disparar({ auto: v, x: v.x, y: v.y, z: v.z }, v.x + (dx / L) * 4, v.y + (dy / L) * 4, v.z + (dz / L) * 4, dx / L + e(), dy / L + e(), dz / L + e(), L + 12, 7); }
  }
}
export { frase };
