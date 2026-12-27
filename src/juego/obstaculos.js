// Troncos, postes y mobiliario con los que se choca. Se indexan por celda en cuadros de 16 m.
import * as T from 'three';
import { OBJ } from '../mundo/obrero.js';
import { ORDEN_MOVIL } from '../mundo/materiales.js';

// radio, alto, se rompe
const FIJO = { [OBJ.PARADERO]: [.55, 2.4, 1], [OBJ.SEMAFORO]: [.13, 5, 1], [OBJ.FAROL]: [.13, 8, 1], [OBJ.POSTE]: [.2, 9, 0], [OBJ.TORRE_ALTA]: [1.6, 30, 0], [OBJ.FUENTE]: [2.2, 1.2, 0], [OBJ.ESCULTURA]: [.9, 3, 0], [OBJ.BANCA]: [.5, .5, 1], [OBJ.ANTENA]: [.8, 30, 0], [OBJ.KIOSCO]: [1.35, 2.6, 0], [OBJ.CARRITO]: [.55, 1.3, 1], [OBJ.BASURERO]: [.28, 1, 1], [OBJ.CONTENEDOR]: [.85, 1.3, 1] };

export class Obstaculos {
  constructor(ciudad, escena) { this.ciudad = ciudad; this.escena = escena; this.indice = new WeakMap(); this.sueltos = []; }
  #celda(c) {
    let g = this.indice.get(c); if (g) return g; g = new Map(); const pon = (x, z, e) => { const k = (z >> 4) * 32 + (x >> 4); let l = g.get(k); if (!l) g.set(k, (l = [])); l.push(e); };
    const P = c.arb.P, Tt = c.arb.T; for (let i = 0; i < c.arb.n; i++) { const t = Tt[i * 4]; if (t === 9 || t === 10) continue; const h = P[i * 4 + 3]; pon(P[i * 4], P[i * 4 + 2], { x: P[i * 4] + c.x0, y: P[i * 4 + 1], z: P[i * 4 + 2] + c.z0, r: .1 + h * .014, h: h * .6, rompe: 0 }); }
    const O = c.obj; for (let i = 0; i < O.length; i += 6) { const f = FIJO[O[i]]; if (!f || O[i + 5] < 0) continue; pon(O[i + 1], O[i + 3], { x: O[i + 1] + c.x0, y: O[i + 2], z: O[i + 3] + c.z0, r: f[0], h: f[1], rompe: f[2], t: O[i], g: O[i + 4], c, i }); }
    this.indice.set(c, g); return g;
  }
  /** Recorre los obstáculos a menos de r metros (aprox.). */
  cerca(x, z, r, fn) {
    for (let b = Math.floor((z - r) / 16); b <= Math.floor((z + r) / 16); b++) for (let a = Math.floor((x - r) / 16); a <= Math.floor((x + r) / 16); a++) {
      const c = this.ciudad.celda(a * 16 + 8, b * 16 + 8); if (!c?.occ || !c.arb) continue; const l = this.#celda(c).get((((b * 16 - c.z0) | 0) >> 4) * 32 + (((a * 16 - c.x0) | 0) >> 4)); if (l) for (const e of l) if (!e.fuera) fn(e);
    }
  }
  /** Saca un círculo de los obstáculos. */
  chocar(p, r, y, sal) { let toca = false; this.cerca(p.x, p.z, r + 2.3, (e) => { const dx = p.x - e.x, dz = p.z - e.z, m = r + e.r, d2 = dx * dx + dz * dz; if (d2 > m * m || y > e.y + e.h) return; const d = Math.sqrt(d2) || .001; p.x = e.x + (dx / d) * m; p.z = e.z + (dz / d) * m; toca = true; if (sal) { sal.nx = dx / d; sal.nz = dz / d; sal.e = e; } }); return toca; }
  /** Bota un poste o basurero: lo saca del lote y lo deja volar. */
  botar(e, vx, vz) {
    if (!e.rompe || e.fuera) return; e.fuera = true; e.c.obj[e.i + 5] = -1; this.ciudad.sinRecolectar = true; const o = this.ciudad.obj[e.t]; if (!o) return;
    const m = new T.InstancedMesh(o.geometry.clone(), o.material, 1); if (m.geometry.attributes.aF) m.geometry.setAttribute('aF', new T.InstancedBufferAttribute(new Float32Array(1), 1)); m.setMatrixAt(0, new T.Matrix4()); m.frustumCulled = false; m.castShadow = o.castShadow; m.position.set(e.x, e.y, e.z); m.rotation.y = e.g; m.renderOrder = ORDEN_MOVIL; this.escena.add(m); const v = Math.hypot(vx, vz) || 1;
    this.sueltos.push({ m, t: 0, ang: 0, w: Math.min(5, 1.2 + v * .16), eje: new T.Vector3(vz / v, 0, -vx / v), q0: m.quaternion.clone(), vx: vx * (e.h > 3 ? .12 : .7), vz: vz * (e.h > 3 ? .12 : .7), vy: e.h > 3 ? 0 : 2.5 + v * .12, y0: e.y, alto: e.h }); if (this.sueltos.length > 14) this.#sacar(this.sueltos[0]);
  }
  #sacar(s) { this.escena.remove(s.m); s.m.geometry.dispose(); this.sueltos.splice(this.sueltos.indexOf(s), 1); }
  actualizar(dt) {
    for (const s of [...this.sueltos]) { s.t += dt; if (s.t > 40) { this.#sacar(s); continue; } if (s.fin) continue; s.ang = Math.min(1.53, s.ang + s.w * dt); s.w += dt * 3.2 * Math.sin(s.ang + .1); s.m.quaternion.setFromAxisAngle(s.eje, s.ang).multiply(s.q0); s.m.position.x += s.vx * dt; s.m.position.z += s.vz * dt; s.vx *= 1 - dt * 1.4; s.vz *= 1 - dt * 1.4; s.vy -= 9.8 * dt; s.m.position.y = Math.max(s.y0 + .08 * s.ang, s.m.position.y + s.vy * dt); if (s.ang > 1.52 && Math.hypot(s.vx, s.vz) < .3) s.fin = true; }
  }
}
