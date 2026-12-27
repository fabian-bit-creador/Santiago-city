// Toda la gente: peatones, vendedores, bandas, policías y personajes de la historia.
import * as T from 'three';
import { Gente, POSES, Q, H, aspecto, crearLook, mezclar } from './personas.js';
import { S, OBJ } from '../mundo/obrero.js';
import { Pieza, METAL, LUZ } from '../mundo/piezas.js';
import { materialPiezas, ORDEN_MOVIL } from '../mundo/materiales.js';
import { frase } from './frases.js';
import { caminoPie } from './caminos.js';

const A = {}, B = {}, P = { x: 0, z: 0 }, SAL = {}, SUE = {}, lim = (v, a, b) => (v < a ? a : v > b ? b : v), az = Math.random, de = (l) => l[Math.floor(az() * l.length)];
export const dif = (a, b) => { let d = a - b; while (d > Math.PI) d -= 6.283185; while (d < -Math.PI) d += 6.283185; return d; };
const GRUPO = { pericotes: 1, wilson: 1, dogos: 1 }, _m = new T.Matrix4(), _o = new T.Matrix4();

// Objetos que la gente lleva en la mano derecha. La mano apunta hacia -y y el frente es +z.
const OBJETOS = {
  bate: [(p) => p.cil(.018, .034, .78, 0, 0, .36, '#8a5a30', 0, 8, { rx: Math.PI / 2 }), [0, -.05, .02]],
  pistola: [(p) => p.caja(.028, .036, .19, 0, .02, .07, '#1a1b1e', METAL).caja(.026, .11, .042, 0, -.04, .0, '#24262a'), [0, -.06, .02], 1],
  celular: [(p) => p.caja(.07, .14, .009, 0, 0, 0, '#16181c', METAL).caja(.062, .125, .002, 0, 0, -.0055, '#9fd0ff', LUZ), [0, -.07, .03]],
  escoba: [(p) => p.cil(.012, .012, 1.25, 0, -.25, .06, '#b8894f', 0, 6).caja(.3, .16, .06, 0, -.92, .06, '#c9a13a'), [0, -.05, .02]],
  bolsa: [(p) => p.caja(.26, .3, .12, 0, -.28, 0, '#e8e4d6').caja(.2, .16, .02, 0, -.06, 0, '#e8e4d6'), [0, -.06, 0]],
  camara: [(p) => p.caja(.07, .14, .009, 0, 0, 0, '#16181c', METAL), [0, -.05, .04], 1],
  carpeta: [(p) => p.caja(.24, .32, .03, 0, -.1, 0, '#c9a26a'), [.02, -.06, 0]],
};

/** Puestos donde se puede comprar comida. */
const VENDE = { [OBJ.KIOSCO]: 1, [OBJ.CARRITO]: 1 };

export class Gentio {
  constructor(j) {
    this.j = j; const n = j.mundo.cal.nombre; this.cap = n === 'baja' ? 44 : n === 'media' ? 80 : 120; this.meta = n === 'baja' ? 18 : n === 'media' ? 36 : 62; this.factor = 1; this.lista = []; this.id = 0; this.t = 0; this.prox = 0; this.puestos = new Map(); this.detalle = n === 'baja' ? 12 : n === 'media' ? 22 : 34;
    this.lote = new Gente(j.mundo.cerca, this.cap, n === 'baja' ? 0 : n === 'media' ? 1 : 2); this.obj = {}; const mat = materialPiezas({ clave: 'mano' }); for (const [k, [f]] of Object.entries(OBJETOS)) { const p = new Pieza(); f(p); const m = new T.InstancedMesh(p.geo(), mat, 28); m.frustumCulled = false; m.castShadow = n !== 'baja'; m.count = 0; m.visible = false; m.renderOrder = ORDEN_MOVIL; j.mundo.cerca.add(m); this.obj[k] = m; }
  }

  // ------------------------------------------------------------ altas y bajas
  crear(o = {}) {
    const j = this.j, tipo = o.tipo || 'vecino', x = o.x ?? 0, z = o.z ?? 0, nv = o.nivel ?? j.nivelEn(x, z), p = { n: ++this.id, tipo, x, z, y: 0, giro: az() * 6.28, vx: 0, vz: 0, vy: 0, r: .3, vida: 100, est: 'fijo', gesto: 'quieto', t: 0, k: az() * 50, fase: az() * 6, paso: 1.15 + az() * .5, pose: new Float32Array(Q), des: new Float32Array(Q), bando: GRUPO[tipo] ? tipo : tipo === 'policia' ? 'policia' : 'civil', valor: az(), arma: null, enSuelo: true, cd: 0, ...o };
    if (o.y === undefined) p.y = j.piso(x, z); p.look ||= aspecto(tipo, az, nv); if (o.ropa) p.look = crearLook({ ...p.look.a, ...o.ropa }); p.vidaMax = p.vida; if (p.est === 'fijo') { p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; } this.lista.push(p); return p;
  }
  quitar(p) { const i = this.lista.indexOf(p); if (i >= 0) this.lista.splice(i, 1); p.fuera = true; if (p.puesto) p.puesto.libre = true; }
  chofer(id, t) { const nv = t ? this.j.nivelEn(t.P[0], t.P[2]) : 1, tipo = id === 'patrulla' ? 'policia' : id === 'micro' ? 'guardia' : id === 'camion' || id === 'furgon' ? 'obrero' : az() < .16 ? 'mayor' : nv >= 2 && az() < .35 ? 'oficina' : 'vecino', look = aspecto(tipo, az, nv); if (id === 'moto') look.datos[3] = 13; return { look, tipo, pose: new Float32Array(Q), des: new Float32Array(Q), k: az() * 50, valor: az() }; }

  llegar(c) { const l = [], O = c.obj; for (let i = 0; i < O.length; i += 6) { const t = O[i]; if (O[i + 5] < 0 || (t !== OBJ.PARADERO && t !== OBJ.BANCA && !VENDE[t])) continue; l.push({ t, x: O[i + 1] + c.x0, y: O[i + 2], z: O[i + 3] + c.z0, g: O[i + 4], libre: true, az: az(), i }); } if (l.length) this.puestos.set(c, l); }
  irse(c) { this.puestos.delete(c); }

  /** Desplazamiento de la vereda respecto del eje, a la derecha (lado 1) o izquierda (-1) del trazado. */
  vereda(t, lado) {
    if (t.cl === 8 || t.cl === 9) return 0; const k = lado > 0 ? 'vd' : 'vi'; if (t[k] !== undefined) return t[k]; const { red, ciudad } = this.j, n = 10, c = new Uint8Array(n); for (const u of [.2, .5, .8]) { red.punto(t, t.L * u, A); for (let i = 0; i < n; i++) { const o = (t.w / 2 + .5 + i * .5) * lado, q = ciudad.codigo(A.x - A.tz * o, A.z + A.tx * o); if (q === S.VEREDA || q === S.PEATONAL || q === S.PLAZA) c[i]++; } }
    let m = null; for (let i = 0; i < n; i++) if (c[i] >= 2) { m = t.w / 2 + .5 + (i + (c[i + 1] >= 2 ? 1 : 0)) * .5; break; } return (t[k] = m ?? (t.cl >= 5 ? t.w / 2 + .8 : null));
  }

  #tipoCalle(nv) { const r = az(), n = this.j.noche; if (nv === 3) return r < .3 && !n ? 'oficina' : r < .68 ? 'vecino' : r < .86 ? 'joven' : r < .97 ? 'mayor' : 'obrero'; if (nv === 2) return r < .24 && !n ? 'oficina' : r < .72 ? 'vecino' : r < .86 ? 'joven' : 'mayor'; return r < .5 ? 'vecino' : r < .74 ? 'joven' : r < .88 ? 'mayor' : r < .93 ? 'obrero' : r < .96 ? 'feriante' : 'hincha'; }

  #poblar() {
    const j = this.j, f = j.foco, T0 = j.red.tramos; if (j.sinGente || !T0.length || f.y - j.ciudad.terreno(f.x, f.z) > 90) return;
    const visto = (x, z, r) => { const dx = x - f.x, dz = z - f.z; return dx * j.mira.x + dz * j.mira.z > r * .3 && r < (j.apurado ? 0 : 62); };
    const lejos = (c) => Math.abs(c.x0 + 256 - f.x) > 380 || Math.abs(c.z0 + 256 - f.z) > 380, h = j.hora, dia = h < 6 ? .2 : h < 7.5 ? .55 : h < 21 ? 1 : h < 23 ? .6 : .32, nv = j.nivelEn(f.x, f.z), meta = this.meta * this.factor * dia * (nv === 3 ? 1.25 : nv === 4 ? .35 : 1) * (j.clima.lluvia > .3 ? .5 : 1); let n = 0; for (const p of this.lista) if (p.amb) n++;
    // Los kioscos y carritos atienden siempre de día
    if (h > 7 && h < 22) for (const [c, l] of this.puestos) { if (lejos(c)) continue; for (const q of l) { if (!VENDE[q.t] || !q.libre) continue; const r = Math.hypot(q.x - f.x, q.z - f.z); if (r > 100 || r < (j.apurado ? 3 : 20) || visto(q.x, q.z, r)) continue; this.#ocupar(q); return; } }
    if (n >= meta) return;
    // Puestos: paraderos, bancas y kioscos
    if (az() < .45) for (const [c, l] of this.puestos) { if (lejos(c)) continue; const q = de(l); if (!q.libre || VENDE[q.t] || q.az > (q.t === OBJ.PARADERO ? .85 : .4) * dia) continue; const r = Math.hypot(q.x - f.x, q.z - f.z); if (r > 105 || r < (j.apurado ? 3 : 24) || visto(q.x, q.z, r)) continue; this.#ocupar(q); return; }
    for (let i = 0; i < 14; i++) {
      const t = de(T0); if (t.cl < 2 || t.L < 9 || t.alto || az() > [0, 0, .45, .7, .9, 1, .55, .3, 1, 1][t.cl] * Math.min(1, t.L / 45)) continue; const s = 2 + az() * (t.L - 4), lado = az() < .5 ? 1 : -1, off = this.vereda(t, lado); if (off === null) continue; j.red.punto(t, s, A); const x = A.x - A.tz * off * lado, z = A.z + A.tx * off * lado, r = Math.hypot(x - f.x, z - f.z); if (r > 108 || r < (j.apurado ? 5 : 26) || visto(x, z, r)) continue; const nb = j.nivelEn(x, z), u = az();
      if (u < .7) { const d = az() < .5 ? 1 : -1, p = this.#caminante(t, d, d > 0 ? s : t.L - s, lado * d, nb); if (az() < .26) { const q = this.#caminante(t, d, d > 0 ? s : t.L - s, lado * d, nb); q.paso = p.paso; q.jit = p.jit > 0 ? p.jit - .75 : p.jit + .75; q.par = p; } }
      else { const n = u < .86 ? 2 + (az() < .35 ? 1 : 0) : 1, cx = A.x - A.tz * lado * (off + .35), cz = A.z + A.tx * lado * (off + .35), a0 = az() * 6.28; if (j.ciudad.codigo(cx, cz) === S.CALLE) continue; for (let k = 0; k < n; k++) { const a = a0 + (k / n) * 6.283, w = n > 1 ? .55 : 0; P.x = cx + Math.sin(a) * w; P.z = cz + Math.cos(a) * w; j.ciudad.chocar(P, .35, A.y, 1.7); this.crear({ amb: true, tipo: this.#tipoCalle(nb), nivel: nb, x: P.x, z: P.z, giro: n > 1 ? a + Math.PI : Math.atan2(A.tz * lado, -A.tx * lado), gesto: n > 1 ? 'hablar' : de(['celular', 'telefono', 'brazosCruzados', 'celular', 'quieto']), charla: n > 1 }); } } return;
    }
  }
  #caminante(t, d, s, lado, nb) { const p = this.crear({ amb: true, tipo: this.#tipoCalle(nb), nivel: nb, est: 'camina', jit: (az() - .5) * .7 }); if (p.tipo === 'mayor') p.paso *= .72; if (this.j.clima.lluvia > .3) p.paso *= 1.5; p.cam = { t, d, s, lado, des: 0 }; this.#riel(p); p.giro = Math.atan2(p.dx, p.dz); p.y = this.j.ciudad.suelo(p.x, p.z, A.y + 1, 1).y; return p; }
  #ocupar(q) {
    q.libre = false; const s = Math.sin(q.g), c = Math.cos(q.g), pon = (u, w, o) => this.crear({ amb: true, x: q.x + c * u + s * w, z: q.z - s * u + c * w, giro: q.g, puesto: q, ...o }); const nb = this.j.nivelEn(q.x, q.z);
    if (q.t === OBJ.KIOSCO) { const p = pon(-1.6, .85, { tipo: 'feriante', gesto: 'brazosCruzados', vende: 'kiosco' }); p.giro = q.g; } else if (q.t === OBJ.CARRITO) { const p = pon(.98, .02, { tipo: 'feriante', gesto: 'quieto', vende: 'sopaipillas', atento: true }); p.giro = q.g; } else if (q.t === OBJ.BANCA) { const n = az() < .4 ? 2 : 1; for (let k = 0; k < n; k++) { const p = pon(n > 1 ? k * .8 - .4 : (az() - .5) * .8, -.02, { tipo: this.#tipoCalle(nb), gesto: 'sentado' }); p.y = q.y; p.pegado = true; } } else { const n = 1 + Math.floor(az() * 3.4); for (let k = 0; k < n; k++) { const sen = k === 0 && az() < .5, p = pon(sen ? -.4 : -1.4 + k * .95 + (az() - .5) * .3, sen ? -.5 : .35 + az() * .4, { tipo: this.#tipoCalle(nb), gesto: sen ? 'sentado' : de(['quieto', 'celular', 'quieto', 'brazosCruzados', 'telefono']) }); p.giro += (az() - .5) * .8; if (sen) { p.giro = q.g; p.y = q.y + .02; p.pegado = true; } } }
  }

  // ------------------------------------------------------------ consultas y sucesos
  cercana(x, y, z, r, f) { let m = null, md = r; for (const p of this.lista) { if (Math.abs(p.y - y) > 2.2 || p.auto) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < md && (!f || f(p))) { md = d; m = p; } } return m; }
  enRuta(v, vis, ver) { for (const p of this.lista) if (!p.auto && p.d2 < 26000 && Math.abs(p.x - v.x) < vis + 2 && Math.abs(p.z - v.z) < vis + 2 && Math.abs(p.y - v.y) < 2) ver(p, .5, .5, p.vx, p.vz); const u = this.j.jug; if (!u.auto) ver(u, .5, .5, u.vx, u.vz); }
  decir(p, k, seg) { if (p.mudo > this.t) return; p.mudo = this.t + 4; this.j.ui?.globo(p, k.includes(' ') || k.includes('¡') ? k : frase(k), seg); }

  /** Algo asusta a la gente cercana. */
  asustar(x, z, r, grave = 1, autor = null) {
    let voz = 0, tel = false; for (const p of this.lista) { if (p.bando !== 'civil' || p.importante || p.auto || p.est === 'ko' || p.est === 'caido' || p.est === 'huye') continue; const d = Math.hypot(p.x - x, p.z - z); if (d > r) continue; if (!tel && grave > 1 && d > 9 && p.valor > .45) { tel = true; p.est = 'llama'; p.t = 0; p.pegado = false; p.por = autor; this.decir(p, 'llama', 3); continue; } if (d > 5 && p.valor > .93) { p.est = 'agacha'; p.t = 0; continue; } p.est = 'huye'; p.t = -az() * .3; p.dur = 5 + az() * 6; p.hx = x; p.hz = z; p.pegado = false; if (voz < 2 && az() < .4) { voz++; this.decir(p, 'miedo'); } }
  }

  /** Daño a una persona (o al jugador). dx,dz: dirección del golpe. */
  golpear(p, dano, dx, dz, o = {}) {
    const j = this.j; if (p === j.jug) { j.jug.golpear(dano, dx, dz, o); return; } if (p.est === 'ko' || p.inmune) return; p.vida -= dano; p.pegado = false; const a = o.autor; if (a === j.jug) { p.porJug = true; }
    if (p.vida <= 0 && p.noCae) p.vida = 1; const cae = p.vida <= 0 || o.tumba; p.vx = dx * (cae ? 2.6 : 1.4) * (o.fuerza || 1); p.vz = dz * (cae ? 2.6 : 1.4) * (o.fuerza || 1); if (cae) { p.est = p.vida <= 0 ? 'ko' : 'caido'; p.t = 0; p.dur = 2 + az() * 1.6; p.kc = Math.cos(p.giro) * dz + Math.sin(p.giro) * dx > 0 ? 1 : 0; if (o.fuerza > 1.6) p.vy = 2.2; p.enSuelo = !p.vy; if (p.vida <= 0) { p.arma0 = p.arma; p.arma = null; p.alCaer?.(p, a); j.alCaer?.(p, a); } }
    else { p.antes = p.est === 'golpeado' ? p.antes : p.est; p.est = 'golpeado'; p.t = 0; } if (az() < .5) this.decir(p, 'dolor', 1.5); if (!cae || p.vida > 0) p.reac = { a, t: this.t }; p.alGolpe?.(p, a);
  }
  /** Qué hace después de que lo golpean. */
  #reaccion(p) { const a = p.reac?.a; p.reac = null; if (p.sigue) { p.est = 'sigue'; if (a && a !== this.j.jug) this.pelear(p, a); return; } if (a && !a.fuera && (p.bando !== 'civil' || p.valor > .74 || p.bravo)) this.pelear(p, a); else { p.est = 'huye'; p.t = 0; p.dur = 9; p.hx = a?.x ?? p.x; p.hz = a?.z ?? p.z + 1; } }
  pelear(p, o) { if (p.est === 'ko' || p === o) return; const ya = p.est === 'pelea'; p.est = 'pelea'; p.obj = o; p.t = 0; p.pegado = false; p.golpe = 0; p.cd = .3 + az() * .5; if (!ya && az() < .6) this.decir(p, p.bando === 'civil' ? 'pelea' : p.bando === 'policia' ? 'policia' : 'bandaPelea'); }

  /** Disparo con impacto inmediato. Devuelve {d, p, v}. */
  disparar(autor, ox, oy, oz, dx, dy, dz, alcance = 90, dano = 34) {
    const j = this.j; let m = j.ciudad.rayo(ox, oy, oz, dx, dy, dz, alcance), pe = null, ve = null; const a2 = dx * dx + dz * dz || 1e-6; const prueba = (p) => { if (p === autor || p.auto || p.est === 'ko') return; const t = ((p.x - ox) * dx + (p.z - oz) * dz) / a2; if (t < .3 || t > m) return; const qx = ox + dx * t - p.x, qz = oz + dz * t - p.z, y = oy + dy * t; if (qx * qx + qz * qz < .1 && y > p.y && y < p.y + (p.est === 'caido' ? .5 : 1.8)) { m = t; pe = p; ve = null; } }; for (const p of this.lista) prueba(p); if (autor !== j.jug) prueba(j.jug);
    const caja = (v) => { if (v === autor.auto) return; const s = Math.sin(v.giro), c = Math.cos(v.giro), px = ox - v.x, pz = oz - v.z, u = px * c - pz * s, w = px * s + pz * c, du = dx * c - dz * s, dw = dx * s + dz * c; let a = 0, b = m; for (const [q, d, h] of [[u, du, v.t.w / 2], [w, dw, v.t.L / 2], [oy - v.y - v.t.h / 2, dy, v.t.h / 2]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(q) > h) return; } else { let e = (-h - q) / d, g = (h - q) / d; if (e > g) [e, g] = [g, e]; a = Math.max(a, e); b = Math.min(b, g); } } if (a < b && a > .1 && a < m) { m = a; ve = v; pe = null; } };
    for (const v of j.flota.lista) if (Math.abs(v.x - ox) < alcance && Math.abs(v.z - oz) < alcance) caja(v); let ap = null; j.flota.aparcados(ox + dx * m * .5, oz + dz * m * .5, m * .5 + 4, (q) => { const a = ve; caja(q); if (ve !== a) ap = q; }); if (ap && ve === ap) ve = j.flota.activar(ap);
    const x = ox + dx * m, y = oy + dy * m, z = oz + dz * m; j.efectos.traza([ox, oy, oz], [x, y, z]); j.audio?.disparo(ox, oy, oz); if (pe) { this.golpear(pe, dano * (.85 + az() * .3), dx, dz, { autor, bala: true, fuerza: 1 }); j.efectos.papel(x, y, z, [.35, .3, .28]); } else if (ve) { j.flota.danar(ve, ve === j.jug.auto ? .02 : .055); j.efectos.chispas(x, y, z, 6); if (ve.chofer && ve !== j.jug.auto) this.asustarChofer(ve, autor); j.audio?.metal?.(x, y, z); } else if (m < alcance - .1) j.efectos.polvo(x, y, z);
    return { d: m, p: pe, v: ve, x, y, z };
  }
  asustarChofer(v, autor) { if (v.modo === 'riel' && !v.importante) { v.nervioso = true; v.apuro = 1.5; } v.alAtacar?.(autor); }

  /** El chofer sale (o lo sacan) del vehículo y queda como peatón. */
  bajar(v, c = v.chofer, o = {}) {
    if (!c) return null; const s = Math.sin(v.giro), k = Math.cos(v.giro), d = (v.t.w / 2 + .5) * (o.lado || 1); P.x = v.x + k * d + s * (v.t.asiento?.[2] || 0); P.z = v.z - s * d + k * (v.t.asiento?.[2] || 0); this.j.ciudad.chocar(P, .35, v.y, 1.7); if (c === v.chofer) v.chofer = null; const q = v.pas.indexOf(c); if (q >= 0) v.pas.splice(q, 1);
    if (c.n) { c.auto = null; c.x = P.x; c.z = P.z; c.y = v.y; c.vx = c.vz = 0; Object.assign(c, o); return c; } return this.crear({ tipo: c.tipo, look: c.look, valor: c.valor, x: P.x, z: P.z, giro: v.giro + 1.57, amb: true, y: v.y, ...o });
  }
  subir(p, v, puesto = 'pas') { p.auto = v; p.est = 'auto'; if (puesto === 'chofer') v.chofer = p; else v.pas.push(p); }

  // ------------------------------------------------------------ movimiento
  /** Mueve con choques. Lo usa también el jugador. Devuelve el muro tocado o null. */
  mover(p, dt, o = {}) {
    const j = this.j, C = j.ciudad; const x0 = p.x, z0 = p.z; P.x = p.x + p.vx * dt; P.z = p.z + p.vz * dt; let muro = null; if (C.chocar(P, p.r, p.y, 1.65, SAL)) muro = { nx: SAL.nx, nz: SAL.nz, y1: SAL.y1, tipo: SAL.tipo }; if (j.obst.chocar(P, p.r, p.y, SAL)) muro ||= { nx: SAL.nx, nz: SAL.nz, y1: SAL.e.y + SAL.e.h, palo: true };
    this.#autos(p, P); let s = C.suelo(P.x, P.z, p.y, o.escalon ?? .55, SUE); if (s.y - p.y > .8 && p.enSuelo) { const y1 = s.y; P.x = p.x + p.vx * dt; P.z = z0; s = C.suelo(P.x, P.z, p.y, .55, SUE); if (s.y - p.y > .8) { P.x = x0; P.z = p.z + p.vz * dt; s = C.suelo(P.x, P.z, p.y, .55, SUE); if (s.y - p.y > .8) { P.x = x0; P.z = z0; s = C.suelo(x0, z0, p.y, .55, SUE); } } muro ||= { nx: -Math.sign(p.vx), nz: 0, y1, terreno: true }; }
    p.x = P.x; p.z = P.z; p.tipoSuelo = s.tipo; p.techo = s.techo; if (!p.enSuelo || p.vy > 0) { p.vy -= 13.5 * dt; p.y += p.vy * dt; if (p.y <= s.y && p.vy <= 0) { const v = -p.vy; p.y = s.y; p.vy = 0; p.enSuelo = true; o.alCaer?.(v); } } else if (s.y < p.y - .62) { p.enSuelo = false; p.vy = 0; } else p.y += (s.y - p.y) * Math.min(1, dt * (s.y > p.y ? 16 : 12)); return muro;
  }
  #autos(p, q) {
    const f = this.j.flota, uno = (v, din) => { if (v === p.auto || p.y > v.y + v.t.h * .9 || p.y < v.y - 1.8) return; const s = Math.sin(v.giro), c = Math.cos(v.giro), dx = q.x - v.x, dz = q.z - v.z, u = dx * c - dz * s, w = dx * s + dz * c, a = v.t.w / 2 + p.r, b = v.t.L / 2 + p.r; if (Math.abs(u) >= a || Math.abs(w) >= b) return; if (din) { const vv = Math.hypot(v.vx, v.vz); if (vv > 2.6 && (v.vx * dx + v.vz * dz) > 0) { this.#atropello(p, v, vv); if (p.est === 'ko' || p.est === 'caido') return; } } const eu = a - Math.abs(u), ew = b - Math.abs(w); let nu = u, nw = w; if (eu < ew) nu = Math.sign(u || 1) * a; else nw = Math.sign(w || 1) * b; q.x = v.x + nu * c + nw * s; q.z = v.z - nu * s + nw * c; };
    f.cercanos(p.x, p.z, 7, (v) => uno(v, true)); if (p === this.j.jug || p.d2 < 1600) f.aparcados(p.x, p.z, 7, (v) => uno(v, false));
  }
  #atropello(p, v, vv) {
    if (p.golpeAuto > this.t) return; p.golpeAuto = this.t + .8; const nx = v.vx / vv, nz = v.vz / vv, lado = Math.sign((p.x - v.x) * nz - (p.z - v.z) * nx) || 1; const autor = v.chofer === this.j.jug ? this.j.jug : v.chofer; this.golpear(p, vv * vv * .34 + vv * 1.2, nx + nz * lado * .35, nz - nx * lado * .35, { autor, tumba: true, fuerza: Math.min(4, vv * .28), auto: v }); if (vv > 6) p.vy = Math.min(5, vv * .22); this.j.audio?.golpe(p.x, p.y, p.z, vv * .6, true); if (autor === this.j.jug && p !== this.j.jug) { if (p.bando !== 'policia' || vv > 7) this.j.policia?.delito('atropello', p.x, p.z, p); this.asustar(p.x, p.z, 32, 2, autor); } if (v.modo !== 'riel') { v.vx *= .94; v.vz *= .94; }
  }

  /** Camina o corre hacia un punto, rodeando muros. Devuelve la distancia que falta. */
  dirigir(p, x, z, vel, dt, m = .5) {
    let dx = x - p.x, dz = z - p.z; const D = Math.hypot(dx, dz); if (D < m) { p.vx *= 1 - Math.min(1, dt * 10); p.vz *= 1 - Math.min(1, dt * 10); this.mover(p, dt); return D; } dx /= D; dz /= D;
    if (p.rodea > 0) { p.rodea -= dt; const c = Math.cos(p.ra), s = Math.sin(p.ra); [dx, dz] = [dx * c + dz * s, -dx * s + dz * c]; } this.j.obst.cerca(p.x + dx * .9, p.z + dz * .9, .7, (e) => { const ax = e.x - p.x, az2 = e.z - p.z, a = ax * dx + az2 * dz, b = ax * dz - az2 * dx; if (a > 0 && a < 1.5 && Math.abs(b) < e.r + .42) { const g = b > 0 ? -.7 : .7; [dx, dz] = [dx + dz * g, dz - dx * g]; const L = Math.hypot(dx, dz); dx /= L; dz /= L; } });
    const v = Math.min(vel, D * 3 + .4), a = Math.min(1, dt * 7); p.vx += (dx * v - p.vx) * a; p.vz += (dz * v - p.vz) * a; const g = Math.atan2(p.vx, p.vz); p.giro += dif(g, p.giro) * Math.min(1, dt * 9); const ax = p.x, bz = p.z, mu = this.mover(p, dt); if (mu && !(p.rodea > 0) && mu.nx * dx + mu.nz * dz < -.4) { const t = mu.nx * dz - mu.nz * dx; p.ra = (t > 0 ? 1 : -1) * 1.35 * (az() < .2 ? -1 : 1); p.rodea = .5 + az() * .7; }
    p.atasco = Math.hypot(p.x - ax, p.z - bz) < vel * dt * .2 ? (p.atasco || 0) + dt : 0; p.fase += Math.hypot(p.vx, p.vz) * dt * (6.283 / (.9 + .42 * Math.max(.3, Math.hypot(p.vx, p.vz)))); return D;
  }

  /** Va a un punto; si algo lo traba, busca por dónde rodearlo. Devuelve la distancia en línea recta. */
  hacia(p, x, z, vel, dt, m = .5) {
    const D = Math.hypot(x - p.x, z - p.z), v = p.via; if (v) {
      if (Math.hypot(v.x - x, v.z - z) > Math.max(2.5, D * .3)) p.via = null;
      else { const q = v.p, d = this.dirigir(p, q[v.k], q[v.k + 1], vel, dt, .3); if (d < .8) { v.k += 2; if (v.k >= q.length) p.via = null; } if (p.atasco > 1.4) { p.via = null; p.sinVia = this.t + 1; } return D; }
    }
    const a = (p.av ||= { x, z, d: 1e9, t: 0 }); if (Math.hypot(a.x - x, a.z - z) > 2.5) { a.x = x; a.z = z; a.d = D; a.t = 0; } else if (D < a.d - .4 || D < 1.5) { a.d = D; a.t = 0; } else a.t += dt;
    this.dirigir(p, x, z, vel, dt, m); if ((a.t > 1.2 || p.atasco > .7) && D > 1.5 && this.t > (p.sinVia || 0)) { p.sinVia = this.t + 2.5; a.t = 0; a.d = 1e9; if (Math.abs(p.y - this.j.ciudad.terreno(p.x, p.z)) < 2) { const q = caminoPie(this.j, p.x, p.z, x, z, { max: 130 }); if (q?.length) { p.via = { x, z, p: q, k: 0 }; p.atasco = 0; p.rodea = 0; } } } return D;
  }

  /** Avance por la vereda. Calcula x,z y la dirección. */
  #riel(p) { const c = p.cam, t = c.t, off = (this.vereda(t, c.lado * c.d) ?? t.w / 2 + 1) * c.lado + (t.cl === 8 || t.cl === 9 ? lim(p.jit * 3, -t.w * .38, t.w * .38) : p.jit * .8) + c.des; this.j.red.punto(t, c.d > 0 ? c.s : t.L - c.s, A); p.dx = A.tx * c.d; p.dz = A.tz * c.d; p.x = A.x - p.dz * off; p.z = A.z + p.dx * off; }
  #esquina(p) { // elige el siguiente tramo y prepara el cruce
    const c = p.cam, { t, d, lado } = c, red = this.j.red, nd = d > 0 ? t.b : t.a, l = []; let sum = 0; for (const e of nd.l) { if (e.t === t || e.t.cl < 2 || e.t.L < 4) continue; let a = red.rumboIni(e.t, e.d) - red.rumboFin(t, d); a = dif(a, 0); const recto = Math.abs(a) < .5, mismo = lado > 0 ? a < -.4 : a > .4; const w = (mismo ? 2 : recto ? 2.4 : .7) * ([0, 0, .6, .9, 1, 1, .6, .3, 1.4, 1.4][e.t.cl] || .2); sum += w; l.push([e, a, w]); } if (!l.length) return null; let u = az() * sum; let el = l[0]; for (const q of l) if ((u -= q[2]) <= 0) { el = q; break; }
    const [e, a] = el, cruzaPropia = lado > 0 ? a > .5 : a < -.5, nl = Math.abs(a) < .5 ? lado : a > 0 ? (cruzaPropia ? -1 : -1) : 1, of = this.vereda(e.t, nl * e.d); if (of === null) return null; const ini = Math.min(e.t.L * .45, t.w / 2 + 1.6); red.punto(e.t, e.d > 0 ? ini : e.t.L - ini, B); const tx = B.tx * e.d, tz = B.tz * e.d, o2 = of * nl; return { t: e.t, d: e.d, lado: nl, s: ini, x: B.x - tz * o2, z: B.z + tx * o2, luz: red.luz(t, d, 0) >= 0, recto: !cruzaPropia };
  }
  #camina(p, dt, d2) {
    const j = this.j, c = p.cam; if (c.t.muerto) { this.#perdido(p); return; } if (p.par && !p.par.fuera && p.par.est === 'camina') { const q = p.par; if (q.cam.t === c.t && !c.x && !q.cam.x) c.s = q.cam.s; }
    const cerca = d2 < 2500; let vel = p.paso, x0 = p.x, z0 = p.z; if (c.x === undefined) {
      const m = Math.min(c.t.L * .45, ((c.d > 0 ? c.t.b : c.t.a).hw || 0) + 1.4); if (c.s >= c.t.L - m) { const e = this.#esquina(p); if (!e) { c.d *= -1; c.lado *= -1; c.s = Math.max(m + .2, .5); c.des = 0; if (c.t.L < 14) { this.#perdido(p); return; } } else { Object.assign(c, { x: e.x, z: e.z, e, esp: 0 }); } }
      else { if (cerca) { // esquiva postes, árboles y gente
          let g = 0; j.obst.cerca(p.x + p.dx * 1.1, p.z + p.dz * 1.1, .8, (o) => { const ax = o.x - p.x, bz = o.z - p.z, a = ax * p.dx + bz * p.dz, b = bz * p.dx - ax * p.dz; if (a > 0 && a < 2 && Math.abs(b) < o.r + .42) g += b > 0 ? -1 : 1; }); const ju = j.jug; for (const o of [ju, ...(d2 < 900 ? this.lista : [])]) { if (o === p || o === p.par || o.par === p || o.auto) continue; const ax = o.x - p.x, bz = o.z - p.z; if (Math.abs(ax) > 1.8 || Math.abs(bz) > 1.8) continue; const a = ax * p.dx + bz * p.dz, b = bz * p.dx - ax * p.dz; if (a > 0 && a < 1.5 && Math.abs(b) < .55) { g += (b > 0 ? -1 : 1) * .9; if (a < .55) vel = 0; } } c.des = lim(c.des + (g ? g * 1.3 : -c.des * .8) * dt, -.9, .9); } c.s += vel * dt; this.#riel(p); }
    } else { // cruza la calle
      const dx = c.x - p.x, dz = c.z - p.z, D = Math.hypot(dx, dz); if (D < .25) { const e = c.e; Object.assign(c, { t: e.t, d: e.d, lado: e.lado, s: e.s, x: undefined, des: 0 }); this.#elegido(p); return; } p.dx = dx / D; p.dz = dz / D; vel *= 1.12;
      if (!c.va && D > 3) { const calle = j.ciudad.codigo(p.x + p.dx * 1.6, p.z + p.dz * 1.6) === S.CALLE; if (calle) { c.esp += dt; let ok; const lz = j.red.luz(c.t, c.d, j.tiempo); if (lz >= 0) { ok = c.e.recto ? lz === 2 : lz === 0; if (ok && lz === 2 && j.red.luz(c.t, c.d, j.tiempo + D / vel - 1.5) !== 2) ok = false; } else { ok = c.esp > 7; if (!ok) { ok = c.esp > .5; j.flota.cercanos(p.x + dx * .5, p.z + dz * .5, 20, (v) => { const vv = Math.hypot(v.vx, v.vz); if (vv > 2 && ((p.x + dx * .5 - v.x) * v.vx + (p.z + dz * .5 - v.z) * v.vz) / vv > -2) ok = false; }); } } if (ok) c.va = true; else vel = 0; } }
      p.x += p.dx * vel * dt; p.z += p.dz * vel * dt;
    }
    p.vx = (p.x - x0) / dt; p.vz = (p.z - z0) / dt; if (Math.abs(p.vx) + Math.abs(p.vz) > 9) p.vx = p.vz = 0; p.vm = vel; if (vel > .1) { p.giro += dif(Math.atan2(p.dx, p.dz), p.giro) * Math.min(1, dt * 7); } p.fase += vel * dt * (6.283 / (.9 + .42 * Math.max(.3, vel))); if (cerca || ((p.n + this.cuadro) & 7) === 0) { const s = j.ciudad.suelo(p.x, p.z, p.y + .4, .6, SUE); p.y = Math.abs(s.y - p.y) > 2 ? s.y : p.y + (s.y - p.y) * Math.min(1, dt * (cerca ? 11 : 60)); if (d2 < 900) { P.x = p.x; P.z = p.z; const fu = p.est; this.#autos(p, P); if (p.est === fu && (P.x !== p.x || P.z !== p.z)) { c.des = lim(c.des + ((P.x - p.x) * -p.dz + (P.z - p.z) * p.dx), -1.6, 1.6); p.x = P.x; p.z = P.z; } } }
  }
  #elegido(p) { p.cam.va = false; p.cam.e = null; }
  /** Se quedó sin camino: busca la vereda más cercana o desaparece. */
  #perdido(p) { const j = this.j; if (!p.amb && !p.vuelve) { p.est = 'fijo'; p.gesto = 'quieto'; p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; return; } const c = j.red.cercano(p.x, p.z, 28, (t) => t.cl >= 2 && !t.alto); if (!c) { if (p.d2 > 1200) this.quitar(p); else { p.est = 'fijo'; p.gesto = 'celular'; p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; } return; } j.red.punto(c.t, c.s, A); const sg = (p.z - A.z) * A.tx - (p.x - A.x) * A.tz > 0 ? 1 : -1, d = az() < .5 ? 1 : -1, off = this.vereda(c.t, sg); if (off === null) { p.est = 'fijo'; p.gesto = 'quieto'; p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; return; } p.cam = { t: c.t, d, s: d > 0 ? c.s : c.t.L - c.s, lado: sg * d, des: 0 }; p.jit ??= 0; const x = p.x, z = p.z; this.#riel(p); const X = p.x, Z = p.z; p.x = x; p.z = z; if (Math.hypot(X - x, Z - z) > 1) { p.est = 'ir'; p.meta = { x: X, z: Z, vel: p.paso, fin: () => { p.est = 'camina'; } }; } else p.est = 'camina'; }
  caminar(p) { p.vuelve = true; p.cam = null; this.#perdido(p); }
  /** Orden de ir a un punto. Devuelve una promesa que se cumple al llegar. */
  ir(p, x, z, o = {}) { return new Promise((fin) => { p.pegado = false; p.est = 'ir'; p.t = 0; p.av = null; p.via = o.via?.length ? { x, z, p: o.via, k: 0 } : null; p.meta = { x, z, lim: 12 + (Math.hypot(x - p.x, z - p.z) / (o.vel ?? 1.6)) * 2.2, vel: o.vel ?? 1.6, m: o.m ?? .5, fin: () => { p.est = 'fijo'; p.gesto = o.gesto || 'quieto'; p.x0 = p.x; p.z0 = p.z; p.g0 = o.giro ?? p.giro; fin(true); } }; }); }
  seguir(p, o, dist = 2.2) { p.est = 'sigue'; p.sigue = o; p.dist = dist; p.pegado = false; }

  // ------------------------------------------------------------ cuadro
  actualizar(dt) {
    const j = this.j, f = j.foco; this.t += dt; this.cuadro = (this.cuadro || 0) + 1; this.prox -= dt; if (this.prox < 0) { this.prox = .16; const n = j.apurado ? 12 : 1; for (let i = 0; i < n; i++) this.#poblar(); }
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const p = this.lista[i]; if (!p) continue; const dx = p.x - f.x, dz = p.z - f.z, d2 = (p.d2 = dx * dx + dz * dz); if (p.amb && !p.importante && (d2 > 20000 || (p.est === 'ko' && p.t > 24 && (d2 > 1600 || dx * j.mira.x + dz * j.mira.z < 0)))) { this.quitar(p); continue; } if (p.auto) { p.x = p.auto.x; p.y = p.auto.y; p.z = p.auto.z; continue; } p.t += dt; p.cd -= dt; if (d2 > 62500 && !p.lejos) continue; if (!j.ciudad.celda(p.x, p.z)?.occ && !p.lejos) { if (p.amb) this.quitar(p); continue; } this.#paso(p, dt, d2);
    }
  }
  #paso(p, dt, d2) {
    const j = this.j, u = j.jug; switch (p.est) {
      case 'camina': if (p.cam) this.#camina(p, dt, d2); else this.#perdido(p); if (d2 < 16 && p.valor > .5 && !(p.mudo > this.t) && az() < dt * .06 && !u.auto) this.decir(p, j.clima.lluvia > .3 ? 'lluvia' : j.noche ? 'noche' : 'saludo'); break;
      case 'fijo': { if (p.pegado) { p.vx = p.vz = 0; } else { const D = Math.hypot(p.x0 - p.x, p.z0 - p.z); if (D > .5 && !p.suelto) this.hacia(p, p.x0, p.z0, 1.4, dt, .25); else { p.vx *= 1 - Math.min(1, dt * 9); p.vz *= 1 - Math.min(1, dt * 9); if (d2 < 900) this.mover(p, dt); } } let g = p.g0; if (p.atento && d2 < 49 && !p.pegado) g = Math.atan2(u.x - p.x, u.z - p.z); if (Math.hypot(p.vx, p.vz) < .3) p.giro += dif(g, p.giro) * Math.min(1, dt * 5); if (p.charla && d2 < 400 && az() < dt * .05) this.decir(p, 'charla', 3); if ((p.vende === 'feria' || p.vende === 'sopaipillas') && d2 < 300 && az() < dt * .08) this.decir(p, p.vende, 2.5); break; }
      case 'ir': { const m = p.meta, D = this.hacia(p, m.x, m.z, m.vel, dt, m.m || .5), lim = m.lim || 90; if (D < (m.m || .5) + .05) { p.via = null; m.fin(); } else if (p.atasco > 2.5 || p.t > lim) { if (d2 > 1600 || p.t > lim * 1.6 || p.atasco > 9) { p.via = null; p.x = m.x; p.z = m.z; p.y = j.ciudad.suelo(p.x, p.z, p.y + 2, 1).y; m.fin(); } } break; }
      case 'sigue': { const o = p.sigue; if (o.auto && o.auto.pas && !p.auto) { const v = o.auto, D = Math.hypot(v.x - p.x, v.z - p.z); if (Math.hypot(v.vx, v.vz) < 3 && v.pas.length < (v.t.asi || 5) - 1) { if (D < v.t.L / 2 + 1.1 || p.t > 14) this.subir(p, v); else this.hacia(p, v.x, v.z, 5.4, dt, 1); break; } if (D > 60) { p.t = 0; break; } } const D = Math.hypot(o.x - p.x, o.z - p.z); if (D > 70 || p.atasco > 4) { p.via = null; const g = Math.atan2(j.mira.x, j.mira.z); P.x = o.x - Math.sin(g) * 6; P.z = o.z - Math.cos(g) * 6; j.ciudad.chocar(P, .4, o.y, 1.7); p.x = P.x; p.z = P.z; p.y = j.ciudad.suelo(p.x, p.z, o.y + 1, 1).y; p.atasco = 0; } if (D > p.dist + (p.movia ? 0 : 1)) { p.movia = true; this.hacia(p, o.x, o.z, D > 9 ? 6.2 : D > 4 ? 4.2 : 1.9, dt, p.dist * .8); } else { p.movia = false; this.dirigir(p, p.x, p.z, 0, dt, 9); p.giro += dif(Math.atan2(o.x - p.x, o.z - p.z), p.giro) * Math.min(1, dt * 3); } break; }
      case 'huye': { if (p.t < 0) break; const dx = p.x - p.hx, dz = p.z - p.hz, D = Math.hypot(dx, dz) || 1; p.ang ??= (az() - .5) * .9; const c = Math.cos(p.ang), s = Math.sin(p.ang); this.dirigir(p, p.x + ((dx * c + dz * s) / D) * 9, p.z + ((-dx * s + dz * c) / D) * 9, p.tipo === 'mayor' ? 3 : 4.6 + p.valor, dt); if (p.atasco > .5) { p.ang += 1.5; p.atasco = 0; } if (p.t > p.dur) { p.ang = undefined; if (p.sigue) p.est = 'sigue'; else if (p.puesto || !p.amb) { p.est = p.amb ? 'camina' : 'fijo'; p.cam = null; if (p.amb) this.#perdido(p); } else this.#perdido(p); } break; }
      case 'agacha': p.vx = p.vz = 0; if (p.t > 7) this.#perdido(p); break;
      case 'llama': p.vx = p.vz = 0; if (p.t > 5.5) { j.policia?.reporte(p.x, p.z); this.#perdido(p); } break;
      case 'golpeado': p.vx *= 1 - Math.min(1, dt * 5); p.vz *= 1 - Math.min(1, dt * 5); this.mover(p, dt); if (p.t > .42) { if (p.reac) this.#reaccion(p); else p.est = p.antes || 'fijo'; } break;
      case 'caido': case 'ko': if (p.enSuelo) { p.vx *= 1 - Math.min(1, dt * 3.5); p.vz *= 1 - Math.min(1, dt * 3.5); } if (p.t < 6 || !p.enSuelo) this.mover(p, dt); if (p.est === 'caido' && p.t > p.dur) { p.est = 'levanta'; p.t = 0; } break;
      case 'levanta': p.vx = p.vz = 0; if (p.t > .8) this.#reaccion(p); break;
      case 'pelea': this.#pelea(p, dt); break;
      case 'manos': p.vx = p.vz = 0; if (p.enSuelo) this.mover(p, dt); break;
      case 'libre': p.ia?.(p, dt); break;
    }
  }

  #pelea(p, dt) {
    const j = this.j, o = p.obj; if (!o || o.fuera || o.est === 'ko' || (o === j.jug && !j.jug.vivo)) { p.obj = null; p.est = 'fijo'; p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; if (p.amb) this.#perdido(p); else if (p.sigue) p.est = 'sigue'; p.alGanar?.(p); return; }
    const dx = o.x - p.x, dz = o.z - p.z, D = Math.hypot(dx, dz), ang = Math.atan2(dx, dz), au = o.auto; if (p.golpe > 0) { // golpe en curso
      const a0 = 1 - p.golpe / p.dg; p.golpe -= dt; const a = 1 - p.golpe / p.dg; p.vx *= 1 - Math.min(1, dt * 8); p.vz *= 1 - Math.min(1, dt * 8); this.mover(p, dt); p.giro += dif(ang, p.giro) * Math.min(1, dt * 6); if (a0 < .45 && a >= .45 && D < (p.arma === 'bate' ? 1.9 : 1.45) && !au && Math.abs(o.y - p.y) < 1) { this.golpear(o, (p.arma === 'bate' ? 17 : 9) * (p.fuerza || 1), dx / D, dz / D, { autor: p, tumba: p.arma === 'bate' && az() < .3 }); j.audio?.golpe(o.x, o.y, o.z, 4, true); } return;
    }
    if (p.arma === 'pistola') { p.ver = (p.ver || 0) - dt; if (p.ver < 0) { p.ver = .3 + az() * .2; const y = o.y + 1.2 - (p.y + 1.4), L = Math.hypot(dx, y, dz) || 1; p.ve = D < 42 && j.ciudad.rayo(p.x, p.y + 1.4, p.z, dx / L, y / L, dz / L, L) > L - .8; }
      if (p.ve && D < 34) { p.apunta = Math.min(1, (p.apunta || 0) + dt * 3); p.giro += dif(ang, p.giro) * Math.min(1, dt * 8); if (D < 6) { p.vx = (-dx / D) * 1.6; p.vz = (-dz / D) * 1.6; } else if (D > 20) { p.vx = (dx / D) * 2.2; p.vz = (dz / D) * 2.2; } else { p.vx *= .9; p.vz *= .9; } this.mover(p, dt); if (p.cd < 0 && p.apunta >= 1 && !(o === j.jug && j.jug.rendido)) { p.cd = .85 + az() * 1.1; const vo = au ? Math.hypot(au.vx, au.vz) : Math.hypot(o.vx, o.vz), pr = lim(.82 - D * .017 - vo * .03, .12, .8) * (p.punteria || 1), yo = p.y + 1.42, yt = o.y + (au ? .9 : 1.15) - yo; let ax = dx, bz = dz, cy = yt; if (az() > pr) { const e = .08 + az() * .07, sg = az() < .5 ? 1 : -1; ax += dz * e * sg; bz -= dx * e * sg; cy += (az() - .4) * 1.2; } const L = Math.hypot(ax, cy, bz); this.disparar(p, p.x + (dx / D) * .5, yo, p.z + (dz / D) * .5, ax / L, cy / L, bz / L, 60, p.dano || 8); } return; } p.apunta = 0; }
    if (D > 70 && !p.terco) { p.obj = null; p.est = 'fijo'; p.x0 = p.x; p.z0 = p.z; p.g0 = p.giro; if (p.amb) this.#perdido(p); p.alPerder?.(p); return; }
    if (o === j.jug && !au && p.bando !== 'policia' && D < 6) { // pelean por turnos: los demás rodean
      if (!(p.turno > this.t)) {
        if (p.turno) { p.turno = 0; p.espera = this.t + 1.2 + az() * 1.6; } let n = 0; for (const q of this.lista) if (q !== p && q.turno > this.t && q.est === 'pelea' && q.obj === o) n++;
        if (n < (j.dureza > 1.2 ? 3 : j.dureza < .8 ? 1 : 2) && this.t > (p.espera || 0)) p.turno = this.t + 2.8 + az() * 2.2;
        else { p.gira ||= az() < .5 ? -1 : 1; const a = ang + Math.PI + p.gira * .5, R = 3.3; this.dirigir(p, o.x + Math.sin(a) * R, o.z + Math.cos(a) * R, D < 2.4 ? 3 : 1.5, dt, .3); if (p.atasco > .6) { p.gira *= -1; p.atasco = 0; } p.giro += dif(ang, p.giro) * Math.min(1, dt * 14); return; }
      }
    }
    const al = au ? au.t.w / 2 + 1 : p.arma === 'bate' ? 1.5 : 1.15; if (D > al) { this.hacia(p, o.x, o.z, au ? 5.6 : Math.min(5.5, 3.2 + D * .5), dt, al * .8); if (p.bando === 'policia') j.policia?.cerca(p, o, D); return; }
    p.vx *= 1 - Math.min(1, dt * 9); p.vz *= 1 - Math.min(1, dt * 9); this.mover(p, dt); p.giro += dif(ang, p.giro) * Math.min(1, dt * 9); if (p.bando === 'policia' && j.policia?.cerca(p, o, D)) return; if (p.cd < 0 && o.est !== 'caido' && !(o === j.jug && j.jug.caido > 0)) { p.dg = p.golpe = p.arma === 'bate' ? .62 : .46; p.kg = p.arma === 'bate' ? 3 : az() < .2 ? 2 : az() < .5 ? 1 : 0; p.cd = .75 + az() * 1.1; }
  }

  // ------------------------------------------------------------ dibujo
  #pose(p, dt) {
    const d = p.des, t = this.t, v = p.est === 'camina' ? p.vm : Math.hypot(p.vx, p.vz), e = { t: t + p.k, k: p.k, fase: p.fase, v, a: 0 }; let q = 12, f = null; switch (p.est) {
      case 'fijo': f = v > .4 ? 'andar' : p.gesto; break; case 'agacha': f = 'agachado'; break; case 'llama': f = 'telefono'; break; case 'manos': f = 'manosArriba'; break; case 'golpeado': f = 'herido'; e.a = p.t / .42; q = 25; break; case 'caido': case 'ko': f = p.enSuelo ? 'caido' : 'aire'; e.k = p.kc; q = 9; break; case 'levanta': f = 'levantar'; e.a = p.t / .8; break;
      case 'pelea': if (p.golpe > 0) { f = p.kg === 3 ? 'batazo' : 'golpe'; e.a = 1 - p.golpe / p.dg; e.k = p.kg; q = 30; } else if (p.apunta > 0) { f = 'apuntar'; const o = p.obj; e.a = o ? Math.atan2(o.y - p.y, 6) * .5 : 0; } else f = v > .4 ? 'andar' : 'golpe'; break; case 'libre': f = p.gesto && v < .4 ? p.gesto : v > .3 ? 'andar' : 'quieto'; break; default: f = v > .25 ? 'andar' : p.charlaPose || 'quieto'; }
    if (p.hablando > t) f = 'hablar'; else if (f === 'hablar' && p.charla && Math.sin(t * .35 + p.k) < -.1) f = 'quieto'; (POSES[f] || POSES.quieto)(d, e); if (f === 'andar' && p.est === 'pelea' && p.arma === 'pistola') { d[21] = -.9; d[24] = -.6; } mezclar(p.pose, d, 1 - Math.exp(-dt * q)); return f;
  }
  dibujar(cam, dt) {
    const j = this.j, L = this.lote, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, z2 = (62 / cam.fov) ** 2; L.abrir(cx, cy, cz); const no = {}; const uno = (p, x, y, z, g, f, det, inc = 0) => { const i = L.poner({ x, y, z, giro: g, pose: p.pose, look: p.look, inclina: inc }, !det); const o = f === 'telefono' || f === 'celular' ? 'celular' : p.lleva || (p.arma && (p.est === 'pelea' || p.mostrar || p === j.jug) ? p.arma : null); if (o && i >= 0 && det) { const m = this.obj[o], k = (no[o] = no[o] || 0); if (k < 28) { L.matriz(i, H.MANO_D, _m); const [, q, recto] = OBJETOS[o]; _o.makeTranslation(q[0], q[1], q[2]); if (recto) { _o.makeRotationX(Math.PI / 2); _o.setPosition(q[0], q[1], q[2]); } else if (o === 'bate') { _o.makeRotationX(.5); _o.setPosition(q[0], q[1], q[2]); } m.setMatrixAt(k, _m.multiply(_o)); no[o]++; } } return i; };
    const ju = j.jug; if (ju.visible !== false) { const f = ju.posar(dt), w = ju.donde(); ju.fila = uno(ju, w.x, w.y, w.z, w.giro, f, true, w.inclina || 0); }
    const l = this.lista; for (const p of l) { if (p.auto) continue; const dx = p.x - cx, dz = p.z - cz, d2 = (dx * dx + dz * dz + (p.y - cy) ** 2) / z2; p.dc = d2; if (d2 > 14400 || dx * fx + dz * fz < -2.5) { p.vista = false; continue; } p.vista = true; const f = this.#pose(p, dt); uno(p, p.x, p.y, p.z, p.giro, f, d2 < this.detalle ** 2 || p.importante); }
    const R = j.mundo.cal.nombre === 'baja' ? 18 : 34; for (const v of j.flota.lista) { const oc = v.pas.length || (v.chofer && v.chofer !== ju); if (!oc) continue; const dx = v.x - cx, dz = v.z - cz; if (dx * dx + dz * dz > R * R * z2 || dx * fx + dz * fz < -4) continue; const [sx, sy, sz] = v.t.asiento, s = Math.sin(v.giro), c = Math.cos(v.giro), y = v.y + sy - .48, po = (p, a, b, f, h = 0) => { if (!p) return; POSES[f](p.des ||= new Float32Array(Q), { t: this.t, k: p.k || 0, a: lim((v.dir || 0) * 2, -1, 1) }); mezclar(p.pose ||= new Float32Array(Q), p.des, 1 - Math.exp(-dt * 10)); uno(p, v.x + c * a + s * b, y + h - Math.sin(v.cab) * b, v.z - s * a + c * b, v.giro, f, dx * dx + dz * dz < 240, v.t.dosRuedas ? -(v.lad + v.bcv) : 0); };
      if (v.chofer && v.chofer !== ju) po(v.chofer, sx, sz, v.t.dosRuedas ? 'moto' : 'manejar'); v.pas.forEach((p, i) => po(p, v.t.dosRuedas ? 0 : i === 0 ? -sx : i === 1 ? -sx : sx, v.t.dosRuedas ? sz - .45 : i === 0 ? sz : sz - .95, v.t.dosRuedas ? 'moto' : 'copiloto')); }
    L.cerrar(); for (const k in this.obj) { const n = no[k] || 0, m = this.obj[k]; m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
  }
}
