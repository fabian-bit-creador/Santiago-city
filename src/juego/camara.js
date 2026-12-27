// Cámara en tercera persona, de auto, de vuelo y de escena.
import { dif } from './gentio.js';
import { U } from '../mundo/materiales.js';
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), SAL = {};

export class Camara {
  constructor(j) { this.j = j; this.yaw = 0; this.pitch = .16; this.dist = 3.2; this.zoom = 1; this.libre = 9; this.fov = 62; this.x = this.y = this.z = 0; this.d = 3; this.vista = 0; this.esc = null; this.mez = 0; this.incl = 0; }
  alSubir() { this.libre = 9; }
  /** Encuadre fijo para diálogos y escenas: {x,y,z,mx,my,mz,fov}. */
  fijar(e, corte = false) { this.esc = e; if (corte) this.mez = 1; }
  soltar(corte = false) { this.esc = null; if (corte) this.mez = 0; }
  /** Toma por sobre el hombro de b mirando a a. Descarta las que quedan tapadas por un muro o por alguien. */
  hombro(a, b) {
    const { j } = this, dx = a.x - b.x, dz = a.z - b.z, D = Math.hypot(dx, dz) || 1, fx = dx / D, fz = dz / D; let mej = null, mv = -1e9;
    const otros = [...j.gente.lista.filter((p) => p !== a && p !== b && !p.v && Math.hypot(p.x - a.x, p.z - a.z) < 9), ...(a !== j.jug && b !== j.jug ? [j.jug] : [])];
    for (const s of [1, -1]) for (const [at, la, al] of [[1.05, .62, 1.66], [.5, .85, 1.66], [-.35, 1.15, 1.62], [1.5, 1.1, 1.9], [-D * .5, 1.9, 1.7], [2.2, .3, 2.5]]) {
      const x = b.x - fx * at - fz * la * s, z = b.z - fz * at + fx * la * s, y = b.y + al, ex = a.x - x, ey = a.y + 1.5 - y, ez = a.z - z, R = Math.hypot(ex, ey, ez), l = Math.min(R, j.ciudad.rayo(x, y, z, ex / R, ey / R, ez / R, R)), r = Math.hypot(x - b.x, z - b.z) || 1, r0 = j.ciudad.rayo(b.x, b.y + 1.5, b.z, (x - b.x) / r, 0, (z - b.z) / r, r + .4);
      let v = (l > R - .3 ? 2 : 0) + (r0 > r + .2 ? 2 : 0) + (at > 1 ? .5 : at > 0 ? .3 : 0) - (al > 1.8 ? .3 : 0) + (s === 1 ? .2 : 0); if (R < 1.1) v -= 4; if (r < .78) v -= 3;
      for (const p of otros) { const px = p.x - x, pz = p.z - z, t = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(px - ex * t, pz - ez * t); if (Math.hypot(px, pz) < .85) v -= 4; else if (d < .42 && t < .9) v -= 2.5; }
      if (v > mv) { mv = v; mej = { x, y, z, mx: a.x, my: a.y + 1.5, mz: a.z, fov: 40, R }; }
    } return mej;
  }
  /** Se pone detrás del personaje, o donde haya más espacio si hay un muro. */
  detras() { const u = this.j.jug, C = this.j.ciudad; let m = u.giro, mv = -1; for (let i = 0; i < 12; i++) { const g = u.giro + (i & 1 ? -1 : 1) * Math.ceil(i / 2) * .524, r = Math.min(3.4, C.rayo(u.x, u.y + 1.5, u.z, -Math.sin(g), .16, -Math.cos(g), 3.6)), v = r - Math.ceil(i / 2) * .16; if (v > mv) { mv = v; m = g; } } this.yaw = u.auto ? u.auto.giro : m; this.pitch = .16; this.alza = 0; }

  /** Si la cámara quedaría dentro de otro vehículo, la acerca hasta quedar delante. */
  #sinAutos(mio, ax, ay, az, fx, fy, fz, d) {
    const px = ax - fx * d, py = ay - fy * d, pz = az - fz * d; let m = d; const ver = (o) => { if (o === mio || (mio && o.t.aire)) return; const s = Math.sin(o.giro), c = Math.cos(o.giro), X = o.t.w / 2 + .3, Z = o.t.L / 2 + .35, qx = px - o.x, qz = pz - o.z, lx = qx * c - qz * s, lz = qx * s + qz * c; if (Math.abs(lx) > X || Math.abs(lz) > Z || py < o.y - .2 || py > o.y + o.t.h + .25) return; const ox = ax - o.x, oz = az - o.z, x0 = ox * c - oz * s, z0 = ox * s + oz * c; if (Math.abs(x0) < X && Math.abs(z0) < Z) return; let t = 0; for (const [a, b, e] of [[x0, lx, X], [z0, lz, Z]]) if (Math.abs(a) > e) t = Math.max(t, (Math.abs(a) - e) / Math.max(.001, Math.abs(a - b))); m = Math.min(m, d * t - .12); };
    this.j.flota.cercanos(px, pz, 9, ver); this.j.flota.aparcados(px, pz, 9, ver); return Math.max(mio ? mio.t.L * .5 + .6 : .6, m);
  }

  actualizar(dt) {
    const j = this.j, e = j.entrada, u = j.jug, v = u.auto, k = .0021 * e.sens * (this.fov / 62), mov = Math.abs(e.lx) + Math.abs(e.ly) > .5 && !j.ui?.modal; if (mov && !this.esc) { this.yaw -= e.lx * k; this.pitch += e.ly * k * (e.invertir ? -1 : 1); this.libre = 0; } else this.libre += dt; if (e.nuevo('vista')) { this.vista = (this.vista + 1) % 3; }
    let tx, ty, tz, di, fov = 62, hom = 0, lado = 0; const atras = e.hay('mirarAtras') ? Math.PI : 0; if (v) {
      const vv = Math.hypot(v.vx, v.vz), aire = v.t.aire, L = v.t.L; let g = v.giro; if (!aire && v.vl > 4) g = Math.atan2(v.vx, v.vz) * 1, g = v.giro + lim(dif(g, v.giro), -.6, .6) * .55; if (!aire && v.vl < -2.5 && this.libre > .3) g = v.giro + Math.PI; if (this.libre > (e.tactil ? .7 : 1.5) && (vv > 1.5 || this.libre > 8)) { this.yaw += dif(g, this.yaw) * Math.min(1, dt * (aire ? 2.6 : 2.2 + vv * .06)); this.pitch += ((aire ? lim(.12 + v.cab * .55, -.5, .8) : .15 + (v.cab || 0) * .5) - this.pitch) * Math.min(1, dt * 2); }
      tx = v.x; tz = v.z; ty = v.y + (aire ? 1.9 : v.t.h * .72 + .55); di = (aire === 'ala' ? 11 : aire ? 12 : L * .5 + 3.5) * (this.vista === 1 ? 1.65 : 1); fov = 62 + lim((vv - 9) * .42, 0, 14); if (this.vista === 2 && !aire) { di = 0; const s = Math.sin(v.giro), c = Math.cos(v.giro); tx = v.x + s * v.t.L * .16; tz = v.z + c * v.t.L * .16; ty = v.y + v.t.h * .93; } this.incl += ((aire ? -v.lad * .28 : 0) - this.incl) * Math.min(1, dt * 4);
    } else { const ap = u.apunta, f = u.arma === 'camara' ? 34 : 47; const fo = u.arma === 'camara' ? ap : 0; di = (u.para ? 9 : [3.1, 4.8, 2.2][this.vista]) * (1 - ap) + 1.45 * ap * (1 - fo) + .02 * fo; hom = u.caido > 0 ? .6 : u.est === 'entra' ? 1.35 : 1.52; tx = u.x; tz = u.z; ty = u.y + hom; lado = -(.32 + .22 * ap) * (1 - fo); fov = 62 + (f - 62) * ap + (Math.hypot(u.vx, u.vz) > 5.5 ? 4 : 0); this.incl *= 1 - Math.min(1, dt * 5); if (e.tactil && this.libre > 1.4 && ap < .1 && Math.hypot(u.vx, u.vz) > 1.5) this.yaw += dif(u.giro, this.yaw) * Math.min(1, dt * .9); }
    this.pitch = lim(this.pitch, -1.15, v?.t.aire ? 1.3 : 1.2); this.yaw = dif(this.yaw, 0); const sx = this.sx = this.sx === undefined || Math.hypot(tx - this.sx, tz - this.sz) > 12 ? tx : tx, sy = (this.sy = this.sy === undefined || Math.abs(ty - this.sy) > 3 || v ? ty : this.sy + (ty - this.sy) * Math.min(1, dt * 14)), szz = (this.sz = tz);
    let ex = 0; if (!v && di > 1.8) { const li = (q) => { const p = this.pitch + q, c = Math.cos(p), y = this.yaw + atras; return j.ciudad.rayo(sx, sy, szz, -Math.sin(y) * c, Math.sin(p), -Math.cos(y) * c, di + .3) - .3; }; let b = li(0); if (b < 1.7) for (const q of [.3, .6, .85]) { if (this.pitch + q > 1.2) break; const r = li(q); if (r > b + .12) { b = r; ex = q; } if (b > 1.7) break; } } this.alza = (this.alza || 0) + (ex - (this.alza || 0)) * Math.min(1, dt * (ex > (this.alza || 0) ? 6 : 2.5)); const pit = this.pitch + this.alza;
    const g = this.yaw + atras, cp = Math.cos(pit), sp = Math.sin(pit), fx = Math.sin(g) * cp, fy = -sp, fz = Math.cos(g) * cp, rx = Math.cos(g), rz = -Math.sin(g); let ax = sx + rx * lado, az = szz + rz * lado, ay = sy; if (lado) { const r = j.ciudad.rayo(sx, sy, szz, rx * Math.sign(lado), 0, rz * Math.sign(lado), Math.abs(lado) + .25); if (r < Math.abs(lado) + .24) { const q = Math.max(0, r - .25) * Math.sign(lado); ax = sx + rx * q; az = szz + rz * q; } }
    let d = di; if (di > 0) { const r = j.ciudad.rayo(ax, ay, az, -fx, -fy, -fz, di + .35) - .3; d = lim(r, Math.min(.35, di), di); if (di > 1.8) d = this.#sinAutos(v, ax, ay, az, fx, fy, fz, d); } this.d = d < this.d ? this.d + (d - this.d) * Math.min(1, dt * 22) : this.d + (d - this.d) * Math.min(1, dt * 5); let cx = ax - fx * this.d, cy = ay - fy * this.d, cz = az - fz * this.d; const su = j.ciudad.suelo(cx, cz, cy + .5, .5, SAL); if (cy < su.y + .28) cy = su.y + .28; const qs = v || di < 1.8 ? 0 : lim((1.35 - this.d) / .9, 0, 1); this.sube = (this.sube || 0) + (qs - (this.sube || 0)) * Math.min(1, dt * 7); cy += this.sube * .85; u.visible = v ? !(this.vista === 2 && !v.t.aire) : this.d > .55 || this.sube > .5;
    this.fov += (fov - this.fov) * Math.min(1, dt * 7); let ry = g + Math.PI, rxx = -Math.min(1.45, pit + (this.sube || 0) * .22), f = this.fov, rz2 = this.incl;
    this.mez = lim(this.mez + (this.esc ? dt * 1.6 : -dt * 1.8), 0, 1); if (this.esc) this.ue = this.esc; if (this.mez > 0 && this.ue) { const q = this.ue, w = this.mez * this.mez * (3 - 2 * this.mez), dx = q.mx - q.x, dy = q.my - q.y, dz = q.mz - q.z, yy = Math.atan2(dx, dz) + Math.PI, pp = Math.atan2(dy, Math.hypot(dx, dz)); cx += (q.x - cx) * w; cy += (q.y - cy) * w; cz += (q.z - cz) * w; ry += dif(yy, ry) * w; rxx += (pp - rxx) * w; f += ((q.fov || 45) - f) * w; rz2 *= 1 - w; }
    const es = !!this.esc && !j.ui?.modal; if (es !== this.ues) { this.ues = es; j.ui?.r.classList.toggle('escena', es); }
    const s = j.efectos.sacudida; if (s > .01 && !j.sinSacudida) { const t = j.tiempo * 47; ry += Math.sin(t) * s * .013; rxx += Math.sin(t * 1.3 + 1) * s * .013; rz2 += Math.sin(t * .9 + 2) * s * .01; }
    const c = j.mundo.cam; if (c.aspect < 1) f = Math.min(86, f * (1 + (1 - c.aspect) * .42)); c.position.set(cx, cy, cz); c.rotation.set(rxx, ry, rz2, 'YXZ'); const al = cy - j.ciudad.terreno(cx, cz), near = this.vista === 2 && v ? .12 : this.d < .8 && !v ? .12 : al > 40 ? Math.min(4, .3 + (al - 40) * .02, this.mez > 0 ? .3 : Math.max(.3, this.d * .3)) : .3; if (Math.abs(c.fov - f) > .02 || Math.abs(c.near - near) > c.near * .15) { c.fov = f; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld(); if (this.mez > .5 && this.ue) U.uJug.value.set(this.ue.mx, this.ue.my, this.ue.mz); else U.uJug.value.set(sx, sy - .2, szz); this.x = cx; this.y = cy; this.z = cz; const e2 = c.matrixWorld.elements, L = Math.hypot(e2[8], e2[10]) || 1; j.mira.x = -e2[8] / L; j.mira.z = -e2[10] / L;
  }
}
