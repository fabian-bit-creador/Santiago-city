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
  detras() { this.yaw = this.j.jug.giro; this.pitch = .16; }

  actualizar(dt) {
    const j = this.j, e = j.entrada, u = j.jug, v = u.auto, k = .0021 * e.sens * (this.fov / 62), mov = Math.abs(e.lx) + Math.abs(e.ly) > .5 && !j.ui?.modal; if (mov && !this.esc) { this.yaw -= e.lx * k; this.pitch += e.ly * k * (e.invertir ? -1 : 1); this.libre = 0; } else this.libre += dt; if (e.nuevo('vista')) { this.vista = (this.vista + 1) % 3; }
    let tx, ty, tz, di, fov = 62, hom = 0, lado = 0; const atras = e.hay('mirarAtras') ? Math.PI : 0; if (v) {
      const vv = Math.hypot(v.vx, v.vz), aire = v.t.aire, L = v.t.L; let g = v.giro; if (!aire && v.vl > 4) g = Math.atan2(v.vx, v.vz) * 1, g = v.giro + lim(dif(g, v.giro), -.6, .6) * .55; if (!aire && v.vl < -2.5 && this.libre > .3) g = v.giro + Math.PI; if (this.libre > (e.tactil ? .7 : 1.5) && (vv > 1.5 || this.libre > 8)) { this.yaw += dif(g, this.yaw) * Math.min(1, dt * (aire ? 2.6 : 2.2 + vv * .06)); this.pitch += ((aire ? lim(.12 + v.cab * .55, -.5, .8) : .15 + (v.cab || 0) * .5) - this.pitch) * Math.min(1, dt * 2); }
      tx = v.x; tz = v.z; ty = v.y + (aire ? 1.9 : v.t.h * .72 + .55); di = (aire === 'ala' ? 11 : aire ? 12 : L * .5 + 3.5) * (this.vista === 1 ? 1.65 : 1); fov = 62 + lim((vv - 9) * .42, 0, 14); if (this.vista === 2 && !aire) { di = 0; const s = Math.sin(v.giro), c = Math.cos(v.giro); tx = v.x + s * v.t.L * .16; tz = v.z + c * v.t.L * .16; ty = v.y + v.t.h * .93; } this.incl += ((aire ? -v.lad * .28 : 0) - this.incl) * Math.min(1, dt * 4);
    } else { const ap = u.apunta, f = u.arma === 'camara' ? 34 : 47; di = (u.para ? 9 : [3.1, 4.8, 2.2][this.vista]) * (1 - ap) + 1.45 * ap; hom = u.caido > 0 ? .6 : u.est === 'entra' ? 1.35 : 1.52; tx = u.x; tz = u.z; ty = u.y + hom; lado = -(.32 + .22 * ap); fov = 62 + (f - 62) * ap + (Math.hypot(u.vx, u.vz) > 5.5 ? 4 : 0); this.incl *= 1 - Math.min(1, dt * 5); if (e.tactil && this.libre > 1.4 && ap < .1 && Math.hypot(u.vx, u.vz) > 1.5) this.yaw += dif(u.giro, this.yaw) * Math.min(1, dt * .9); }
    this.pitch = lim(this.pitch, -1.15, v?.t.aire ? 1.3 : 1.2); this.yaw = dif(this.yaw, 0); const sx = this.sx = this.sx === undefined || Math.hypot(tx - this.sx, tz - this.sz) > 12 ? tx : tx, sy = (this.sy = this.sy === undefined || Math.abs(ty - this.sy) > 3 || v ? ty : this.sy + (ty - this.sy) * Math.min(1, dt * 14)), szz = (this.sz = tz);
    const g = this.yaw + atras, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), fx = Math.sin(g) * cp, fy = -sp, fz = Math.cos(g) * cp, rx = Math.cos(g), rz = -Math.sin(g); let ax = sx + rx * lado, az = szz + rz * lado, ay = sy; if (lado) { const r = j.ciudad.rayo(sx, sy, szz, rx * Math.sign(lado), 0, rz * Math.sign(lado), Math.abs(lado) + .25); if (r < Math.abs(lado) + .24) { const q = Math.max(0, r - .25) * Math.sign(lado); ax = sx + rx * q; az = szz + rz * q; } }
    let d = di; if (di > 0) { const r = j.ciudad.rayo(ax, ay, az, -fx, -fy, -fz, di + .35) - .3; d = lim(r, .35, di); } this.d = d < this.d ? this.d + (d - this.d) * Math.min(1, dt * 22) : this.d + (d - this.d) * Math.min(1, dt * 5); let cx = ax - fx * this.d, cy = ay - fy * this.d, cz = az - fz * this.d; const su = j.ciudad.suelo(cx, cz, cy + .5, .5, SAL); if (cy < su.y + .28) cy = su.y + .28; u.visible = v ? !(this.vista === 2 && !v.t.aire) : this.d > .55;
    this.fov += (fov - this.fov) * Math.min(1, dt * 7); let ry = g + Math.PI, rxx = -this.pitch, f = this.fov, rz2 = this.incl;
    this.mez = lim(this.mez + (this.esc ? dt * 1.6 : -dt * 1.8), 0, 1); if (this.esc) this.ue = this.esc; if (this.mez > 0 && this.ue) { const q = this.ue, w = this.mez * this.mez * (3 - 2 * this.mez), dx = q.mx - q.x, dy = q.my - q.y, dz = q.mz - q.z, yy = Math.atan2(dx, dz) + Math.PI, pp = Math.atan2(dy, Math.hypot(dx, dz)); cx += (q.x - cx) * w; cy += (q.y - cy) * w; cz += (q.z - cz) * w; ry += dif(yy, ry) * w; rxx += (pp - rxx) * w; f += ((q.fov || 45) - f) * w; rz2 *= 1 - w; }
    const s = j.efectos.sacudida; if (s > .01 && !j.sinSacudida) { const t = j.tiempo * 47; ry += Math.sin(t) * s * .013; rxx += Math.sin(t * 1.3 + 1) * s * .013; rz2 += Math.sin(t * .9 + 2) * s * .01; }
    const c = j.mundo.cam; c.position.set(cx, cy, cz); c.rotation.set(rxx, ry, rz2, 'YXZ'); const al = cy - j.ciudad.terreno(cx, cz), near = this.vista === 2 && v ? .12 : al > 40 ? Math.min(4, .3 + (al - 40) * .02) : this.d < .8 && !v ? .12 : .3; if (Math.abs(c.fov - f) > .02 || Math.abs(c.near - near) > c.near * .15) { c.fov = f; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld(); U.uJug.value.set(sx, sy - .2, szz); this.x = cx; this.y = cy; this.z = cz; const e2 = c.matrixWorld.elements, L = Math.hypot(e2[8], e2[10]) || 1; j.mira.x = -e2[8] / L; j.mira.z = -e2[10] / L;
  }
}
