// La ciudad: carga celdas alrededor del jugador, arma sus mallas y responde
// preguntas del juego (qué piso hay, con qué se choca, qué se ve).
import * as T from 'three';
import { CELDA, PAQ, NX, NZ, X0, Z0, altura, F } from './formato.js';
import { U, materialEdificios, geometriaEdificio, materialSuelo, materialCalle, materialVereda, materialEstructura, materialCerco, materialCables, materialArbol, materialArbolLejos, geometriaArbol, geometriaArbolLejos, materialPiezas } from './materiales.js';
import { S, OBJ } from './obrero.js';
import { modelos } from './mobiliario.js';

const clave = (cx, cz) => cz * 100 + cx;
const HV = 32; // malla de búsqueda de pisos elevados

/** Ciclo de los semáforos: 0 rojo, 1 amarillo, 2 verde. grupo 0 = calles norte-sur, 1 = oriente-poniente. */
export const CICLO = 44;
export function luzSemaforo(t, grupo) { const f = (t + (grupo ? CICLO / 2 : 0)) % CICLO; return f < 16 ? 2 : f < 19 ? 1 : 0; }
export const grupoSemaforo = (giro) => (Math.abs(Math.sin(giro)) > .7071 ? 1 : 0);

export class Ciudad {
  constructor({ escena, cielo, meta, rel, sat, calidad, base, msaa }) {
    Object.assign(this, { escena, cielo, meta, rel, calidad, base }); this.sat = { value: sat };
    this.celdas = new Map(); this.pend = new Map(); this.llegadas = []; this.pisos = new Map(); this.extras = new Map(); this.version = 0; this.listas = 0; this.sinRecolectar = true; this.foco = new T.Vector3(1e9, 0, 0); this.errores = [];
    this.mat = { ed: materialEdificios(true), pol: materialEdificios(false), via: materialCalle(), ver: materialVereda(), est: materialEstructura(), cer: materialCerco(msaa), cab: materialCables(), arl: materialArbolLejos(), arb: materialArbol(msaa, calidad.cartas < 24 ? '.74' : calidad.cartas < 50 ? '.56' : '.47') };
    this.gEd = geometriaEdificio(); this.gArl = geometriaArbolLejos(); this.indices = {};
    U.uCerca.value = calidad.radioArbol;
    // Árboles cercanos: un solo lote que se rearma al moverse
    const ga = geometriaArbol(calidad.cartas); this.capArb = calidad.maxArboles; ga.setAttribute('iA', new T.InstancedBufferAttribute(new Float32Array(this.capArb * 4), 4).setUsage(T.DynamicDrawUsage)); ga.setAttribute('iB', new T.InstancedBufferAttribute(new Uint8Array(this.capArb * 4), 4).setUsage(T.DynamicDrawUsage)); ga.instanceCount = 0;
    this.arboles = new T.Mesh(ga, this.mat.arb); this.arboles.customDepthMaterial = this.mat.arb.sombra; this.arboles.frustumCulled = false; this.arboles.castShadow = calidad.sombras > 0; this.arboles.receiveShadow = true; escena.add(this.arboles);
    // Mobiliario urbano instanciado por tipo
    const mp = materialPiezas(), ms = materialPiezas({ clave: 'sem', vp: 'attribute float aF; flat varying float vF;', v: 'vF=aF;', fp: 'flat varying float vF;', f: `if(k>.87&&k<.95){ float f=mod(uT+vF*${(CICLO / 2).toFixed(1)},${CICLO.toFixed(1)}); int e=f<16.?2:f<19.?1:0; int l=c.r>.4?(c.g<.2?0:1):2; bool on=e==l; c=on?c*1.6:c*.1; k=on?1.:0.; }` });
    this.obj = {}; for (const [k, g] of Object.entries(modelos())) { const cap = k == OBJ.POSTE || k == OBJ.FAROL ? 700 : k == OBJ.BANCA ? 400 : 160, m = new T.InstancedMesh(k == OBJ.SEMAFORO ? g : g, k == OBJ.SEMAFORO ? ms : mp, cap); if (k == OBJ.SEMAFORO) g.setAttribute('aF', new T.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(T.DynamicDrawUsage)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = calidad.sombras > 0; m.receiveShadow = true; m.cap = cap; this.obj[k] = m; escena.add(m); }
    // Luz de faroles: 256x256 que cubre 512 m alrededor del jugador
    this.dFaros = new Uint8Array(256 * 256 * 2); this.tFaros = new T.DataTexture(this.dFaros, 256, 256, T.RGFormat); this.tFaros.magFilter = this.tFaros.minFilter = T.LinearFilter; this.tFaros.unpackAlignment = 1; U.uFaros.value = this.tFaros; this.brocha = new Float32Array(25 * 25); for (let j = 0; j < 25; j++) for (let i = 0; i < 25; i++) this.brocha[j * 25 + i] = Math.max(0, 1 - ((i - 12) ** 2 + (j - 12) ** 2) / 156) ** 1.45;
    // Obreros
    this.obreros = Array.from({ length: calidad.obreros }, () => { const w = new Worker(new URL('./obrero.js', import.meta.url), { type: 'module' }); w.carga = 0; w.onmessage = (e) => { w.carga--; this.#llega(e.data); }; w.onerror = (e) => { this.errores.push(e.message || 'obrero'); console.error('obrero', e.message); }; w.postMessage({ t: 'ini', meta, rel: { h: rel.h, w: rel.w, alto: rel.alto, comuna: rel.comuna }, conf: { paquetes: calidad.paquetes, texCerca: calidad.texCerca, texLejos: calidad.texLejos }, base }); return w; });
    this.id = 0;
  }

  // ------------------------------------------------------------ carga
  #llega(d) {
    const k = clave(d.cx, d.cz), p = this.pend.get(k); if (!p || p.id !== d.id) { d.tex?.close?.(); return; }
    if (d.error) { this.pend.delete(k); console.error('celda', d.cx, d.cz, d.error); this.errores.push(d.error); this.celdas.set(k, this.celdas.get(k) || { cx: d.cx, cz: d.cz, nivel: d.nivel, vacia: true, grupo: new T.Group(), x0: X0 + d.cx * CELDA, z0: Z0 + d.cz * CELDA }); return; }
    p.lista = true; this.llegadas.push(d);
  }

  /** Decide qué celdas pedir y cuáles botar. Llamar en cada cuadro con la posición del jugador. */
  actualizar(x, y, z, vx = 0, vz = 0) {
    const ahora = performance.now(), cal = this.calidad; if (!this.ult || ahora - this.ult > 160) {
      this.ult = ahora; const alto = y - altura(this.rel, x, z), rc = alto > 420 ? 0 : cal.cerca * (alto > 90 ? .55 : 1), rm = cal.medio * (1 + Math.min(.45, Math.max(0, alto - 60) / 900)); x += vx * 2.2; z += vz * 2.2;
      const c0 = Math.max(0, Math.floor((x - rm - X0) / CELDA)), c1 = Math.min(NX - 1, Math.floor((x + rm - X0) / CELDA)), f0 = Math.max(0, Math.floor((z - rm - Z0) / CELDA)), f1 = Math.min(NZ - 1, Math.floor((z + rm - Z0) / CELDA)), q = [];
      const dist = (cx, cz) => { const a = X0 + cx * CELDA, b = Z0 + cz * CELDA, dx = Math.max(a - x, 0, x - a - CELDA), dz = Math.max(b - z, 0, z - b - CELDA); return Math.hypot(dx, dz); };
      for (let cz = f0; cz <= f1; cz++) for (let cx = c0; cx <= c1; cx++) {
        const d = dist(cx, cz); if (d > rm) continue; const k = clave(cx, cz), c = this.celdas.get(k), p = this.pend.get(k), nivel = d < rc || (c?.nivel === 0 && d < rc + 170 && rc > 0) ? 0 : 1;
        if (p) { if (p.nivel !== nivel && !p.enviada) p.nivel = nivel; p.d = d; continue; } if (c && c.nivel === nivel) continue;
        q.push({ cx, cz, nivel, d: d - (nivel === 0 && d < rc ? 2500 : 0) + (c ? 400 : 0) });
      }
      for (const [k, c] of this.celdas) if (dist(c.cx, c.cz) > rm + 520) { this.#botar(c); this.celdas.delete(k); this.cielo.marcar(c.cx, c.cz, 0); this.version++; }
      for (const [k, p] of this.pend) if (dist(p.cx, p.cz) > rm + 700) this.pend.delete(k);
      q.sort((a, b) => a.d - b.d); this.faltan = q.length + this.pend.size; this.faltanCerca = q.filter((e) => e.nivel === 0).length + [...this.pend.values()].filter((e) => e.nivel === 0).length;
      for (const e of q) { const px = Math.floor(e.cx / PAQ), pz = Math.floor(e.cz / PAQ), w = this.obreros[(px + pz) % this.obreros.length]; if (w.carga >= 3) continue; const id = ++this.id; this.pend.set(clave(e.cx, e.cz), { id, ...e, enviada: true }); w.carga++; w.postMessage({ id, cx: e.cx, cz: e.cz, nivel: e.nivel }); }
    }
    let n = 0; const t0 = performance.now(); this.llegadas.sort((a, b) => a.nivel - b.nivel); while (this.llegadas.length && (n === 0 || performance.now() - t0 < (this.apuro ? 40 : 3.5))) { this.#armar(this.llegadas.shift()); n++; }
  }

  #malla(m, mat, x0, z0, o = {}) {
    if (!m) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.P, 3)); g.setIndex(new T.BufferAttribute(m.I, 1));
    if (m.A) g.setAttribute('aW', new T.BufferAttribute(m.A, 4)); if (m.N) g.setAttribute('normal', new T.BufferAttribute(m.N, 4, true)); if (m.T) g.setAttribute('aT', new T.BufferAttribute(m.T, 4)); if (m.C) g.setAttribute('aC', new T.BufferAttribute(m.C, 4, !!o.colorN)); g.computeBoundingSphere();
    const q = new T.Mesh(g, mat); q.renderOrder = o.orden || 0; q.castShadow = !!o.sombra && this.calidad.sombras > 0; q.receiveShadow = true; if (o.prof) q.customDepthMaterial = o.prof; q.matrixAutoUpdate = false; q.updateMatrix(); return q;
  }

  #indice(n) {
    if (this.indices[n]) return this.indices[n]; const k = n + 1, I = [], b = k * k, a = (i, j) => j * k + i;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) I.push(a(i, j), a(i + 1, j + 1), a(i + 1, j), a(i, j), a(i, j + 1), a(i + 1, j + 1));
    for (let i = 0; i < n; i++) { let t = a(i, 0), u = a(i + 1, 0), p = b + i; I.push(t, u, p, p, u, p + 1); t = a(i, n); u = a(i + 1, n); p = b + k + i; I.push(t, p, u, p, p + 1, u); t = a(0, i); u = a(0, i + 1); p = b + 2 * k + i; I.push(t, p, u, p, p + 1, u); t = a(n, i); u = a(n, i + 1); p = b + 3 * k + i; I.push(t, u, p, p, u, p + 1); }
    return (this.indices[n] = new T.BufferAttribute(new Uint16Array(I), 1));
  }

  #armar(d) {
    const k = clave(d.cx, d.cz); this.pend.delete(k); const x0 = X0 + d.cx * CELDA, z0 = Z0 + d.cz * CELDA, g = new T.Group(), c = { cx: d.cx, cz: d.cz, nivel: d.nivel, x0, z0, grupo: g, arb: d.arb, obj: d.obj, aut: d.aut, occ: d.occ, col: d.col, red: d.red }, cerca = d.nivel === 0, M = this.mat;
    g.position.set(x0, 0, z0); g.matrixAutoUpdate = false; g.updateMatrix();
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < d.ter.P.length; i += 3) { y0 = Math.min(y0, d.ter.P[i]); y1 = Math.max(y1, d.ter.P[i]); } let alto = 12;
    // Suelo
    const tx = new T.Texture(d.tex); tx.flipY = false; tx.premultiplyAlpha = false; tx.colorSpace = T.NoColorSpace; tx.wrapS = tx.wrapT = T.ClampToEdgeWrapping; tx.anisotropy = cerca ? 8 : 2; tx.generateMipmaps = true; tx.minFilter = T.LinearMipmapLinearFilter; tx.needsUpdate = true; tx.onUpdate = () => { d.tex.close?.(); tx.onUpdate = null; }; c.tex = tx;
    const gt = new T.BufferGeometry(); gt.setAttribute('position', new T.BufferAttribute(d.ter.P, 3)); gt.setAttribute('normal', new T.BufferAttribute(d.ter.N, 4, true)); gt.boundingSphere = new T.Sphere(new T.Vector3(256, (y0 + y1) / 2, 256), Math.hypot(362, (y1 - y0) / 2 + 9)); c.gt = gt; gt.setIndex(this.#indice(d.ter.n));
    c.ms = materialSuelo(tx, this.sat, cerca); const mt = new T.Mesh(gt, c.ms); mt.receiveShadow = true; mt.matrixAutoUpdate = false; g.add(mt);
    // Edificios
    const add = (m) => { if (m) g.add(m); return m; };
    if (d.ed.n) {
      const ge = new T.InstancedBufferGeometry(); for (const a of ['position', 'aP', 'normal']) ge.setAttribute(a, this.gEd.attributes[a]); ge.setIndex(this.gEd.index); for (const [a, b] of [['iP', 'P'], ['iD', 'D'], ['iT', 'T'], ['iC', 'C']]) ge.setAttribute(a, new T.InstancedBufferAttribute(d.ed[b], 4)); ge.instanceCount = d.ed.n;
      for (let i = 3; i < d.ed.P.length; i += 4) alto = Math.max(alto, d.ed.P[i]); ge.boundingSphere = new T.Sphere(new T.Vector3(256, (y0 + y1 + alto) / 2, 256), Math.hypot(390, (y1 - y0 + alto) / 2 + 4)); c.ge = ge;
      const m = new T.Mesh(ge, M.ed); m.castShadow = this.calidad.sombras > 0; m.receiveShadow = true; m.customDepthMaterial = M.ed.sombra; m.renderOrder = -1; m.matrixAutoUpdate = false; g.add(m);
    }
    add(this.#malla(d.pol, M.pol, x0, z0, { sombra: true, orden: -1 })); add(this.#malla(d.est, M.est, x0, z0, { sombra: true, colorN: true }));
    if (cerca) { add(this.#malla(d.via, M.via, x0, z0, { orden: 1 })); add(this.#malla(d.ver, M.ver, x0, z0, { orden: 2 })); add(this.#malla(d.cer, M.cer, x0, z0, { sombra: false })); const cb = add(this.#malla(d.cab, M.cab, x0, z0, { orden: 5 })); if (cb) cb.receiveShadow = false; }
    if (d.arb.n) { const ga = new T.InstancedBufferGeometry(); ga.setAttribute('position', this.gArl.attributes.position); ga.setAttribute('normal', this.gArl.attributes.normal); ga.setIndex(this.gArl.index); ga.setAttribute('iA', new T.InstancedBufferAttribute(d.arb.P, 4)); ga.setAttribute('iB', new T.InstancedBufferAttribute(d.arb.T, 4)); ga.instanceCount = d.arb.n; ga.boundingSphere = new T.Sphere(new T.Vector3(256, (y0 + y1) / 2 + 8, 256), Math.hypot(375, (y1 - y0) / 2 + 12)); c.ga = ga; const m = new T.Mesh(ga, M.arl); m.receiveShadow = false; m.matrixAutoUpdate = false; g.add(m); }
    const vieja = this.celdas.get(k); if (vieja) this.#botar(vieja); this.celdas.set(k, c); this.escena.add(g); this.cielo.marcar(d.cx, d.cz, 1); this.version++; this.sinRecolectar = true; this.listas++;
    if (c.red) { this.#indexarPisos(c); this.alLlegar?.(c); }
  }

  #botar(c) {
    if (c.vacia) return; this.escena.remove(c.grupo); this.alIrse?.(c);
    for (const m of c.grupo.children) { const g = m.geometry; if (g === c.ge) { for (const a of ['position', 'aP', 'normal']) g.deleteAttribute(a); g.setIndex(null); } if (g === c.ga) { g.deleteAttribute('position'); g.deleteAttribute('normal'); g.setIndex(null); } if (g === c.gt) g.setIndex(null); g.dispose(); }
    c.ms.dispose(); c.tex.dispose(); if (c.red) for (const [k, l] of this.pisos) { const q = l.filter((s) => s.c !== c); if (q.length) { if (q.length !== l.length) this.pisos.set(k, q); } else this.pisos.delete(k); }
    this.sinRecolectar = true;
  }

  /** Pasos elevados: tramos con altura propia, en una malla de 32 m. */
  #indexarPisos(c) {
    const { R, P } = c.red; for (let r = 0; r < R.length; r += 5) {
      if (!(R[r + 1] & F.ALTO)) continue; const metro = R[r] === 14, w = metro ? 4 : R[r + 2] / 2 + .3, a = R[r + 3], n = R[r + 4];
      for (let i = a + 1; i < a + n; i++) { const s = { c, x: P[i * 3 - 3] + c.x0, y: P[i * 3 - 2], z: P[i * 3 - 1] + c.z0, x1: P[i * 3] + c.x0, y1: P[i * 3 + 1], z1: P[i * 3 + 2] + c.z0, w }; const m = w + 2; for (let b = Math.floor((Math.min(s.z, s.z1) - m) / HV); b <= Math.floor((Math.max(s.z, s.z1) + m) / HV); b++) for (let q = Math.floor((Math.min(s.x, s.x1) - m) / HV); q <= Math.floor((Math.max(s.x, s.x1) + m) / HV); q++) { const k = b * 10000 + q; let l = this.pisos.get(k); if (!l) this.pisos.set(k, (l = [])); l.push(s); } }
    }
  }

  // ------------------------------------------------------------ lotes dinámicos
  /** Rearma árboles y mobiliario cercanos cuando el jugador se mueve. */
  recolectar(x, y, z) {
    const cal = this.calidad; if (!this.sinRecolectar && Math.hypot(x - this.foco.x, z - this.foco.z) < 14) return; this.sinRecolectar = false; const ax = Math.round(x), az = Math.round(z); this.foco.set(ax, y, az); U.uFoco.value.set(ax, y, az);
    const g = this.arboles.geometry, A = g.attributes.iA.array, B = g.attributes.iB.array, R = cal.radioArbol, R2 = R * R; let n = 0; this.arboles.position.set(ax, 0, az); this.arboles.updateMatrix(); const cont = {}; for (const k in this.obj) { cont[k] = 0; this.obj[k].position.set(ax, 0, az); this.obj[k].updateMatrix(); }
    const Ro = cal.radioObj, dF = this.dFaros, br = this.brocha; for (let i = 0; i < 65536; i++) { dF[i * 2] = 0; dF[i * 2 + 1] = 128; }
    for (const c of this.celdas.values()) {
      if (c.nivel !== 0 || !c.arb) continue; const dx = c.x0 - ax, dz = c.z0 - az; if (dx > 700 || dz > 700 || dx < -1212 || dz < -1212) continue;
      const P = c.arb.P, Tt = c.arb.T; for (let i = 0; i < c.arb.n && n < this.capArb; i++) { const px = P[i * 4] + dx, pz = P[i * 4 + 2] + dz; if (px * px + pz * pz >= R2) continue; A[n * 4] = px; A[n * 4 + 1] = P[i * 4 + 1]; A[n * 4 + 2] = pz; A[n * 4 + 3] = P[i * 4 + 3]; B[n * 4] = Tt[i * 4]; B[n * 4 + 1] = Tt[i * 4 + 1]; n++; }
      const O = c.obj; for (let i = 0; i < O.length; i += 6) { const t = O[i], m = this.obj[t]; if (!m || O[i + 5] < 0) continue; const px = O[i + 1] + dx, pz = O[i + 3] + dz;
        if ((t === OBJ.FAROL || t === OBJ.POSTE || t === OBJ.PARADERO) && Math.abs(px) < 262 && Math.abs(pz) < 262) { const fu = t === OBJ.FAROL ? 235 : t === OBJ.POSTE ? 190 : 120, br0 = t === OBJ.PARADERO ? 0 : 2, a = Math.round((px + Math.sin(O[i + 4]) * br0) / 2 + 128) - 12, b = Math.round((pz + Math.cos(O[i + 4]) * br0) / 2 + 128) - 12, hy = Math.max(0, Math.min(255, Math.round((O[i + 2] - y + 63.75) * 2))); for (let v = Math.max(0, -b); v < 25 && b + v < 256; v++) for (let u = Math.max(0, -a); u < 25 && a + u < 256; u++) { const f = br[v * 25 + u] * fu; if (f <= 0) continue; const o = ((b + v) * 256 + a + u) * 2, w = dF[o]; dF[o] = Math.min(255, Math.sqrt(w * w + f * f)); if (f > w) dF[o + 1] = hy; } }
        const lim = t === OBJ.TORRE_ALTA || t === OBJ.ANTENA ? 900 : t === OBJ.FAROL || t === OBJ.POSTE ? Ro * 1.5 : Ro; if (Math.abs(px) > lim || Math.abs(pz) > lim || cont[t] >= m.cap) continue; const q = cont[t]++, M = m.instanceMatrix.array, s = Math.sin(O[i + 4]), k = Math.cos(O[i + 4]); M.set([k, 0, -s, 0, 0, 1, 0, 0, s, 0, k, 0, px, O[i + 2], pz, 1], q * 16); if (t === OBJ.SEMAFORO) m.geometry.attributes.aF.array[q] = grupoSemaforo(O[i + 4]); }
    }
    g.instanceCount = n; g.attributes.iA.needsUpdate = g.attributes.iB.needsUpdate = true; g.attributes.iA.clearUpdateRanges(); g.attributes.iA.addUpdateRange(0, n * 4); g.attributes.iB.clearUpdateRanges(); g.attributes.iB.addUpdateRange(0, n * 4);
    for (const k in this.obj) { const m = this.obj[k]; m.count = cont[k]; m.visible = cont[k] > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, cont[k] * 16); m.instanceMatrix.needsUpdate = true; if (k == OBJ.SEMAFORO) m.geometry.attributes.aF.needsUpdate = true; }
    this.nArb = n; this.tFaros.needsUpdate = true;
  }

  // ------------------------------------------------------------ consultas
  celda(x, z) { return this.celdas.get(clave(Math.floor((x - X0) / CELDA), Math.floor((z - Z0) / CELDA))); }
  /** Qué hay en el suelo (códigos S). */
  codigo(x, z) { const c = this.celda(x, z); if (!c?.occ) return S.LIBRE; return c.occ[Math.min(511, (z - c.z0) | 0) * 512 + Math.min(511, (x - c.x0) | 0)]; }
  terreno(x, z) { return altura(this.rel, x, z); }

  /** Piso transitable más alto que no supere y + escalon. */
  suelo(x, z, y = 1e9, escalon = .7, sal = {}) {
    let b = altura(this.rel, x, z); const cd = this.codigo(x, z); if (cd === S.VEREDA) b += .19; else if (cd === S.CALLE || cd === S.PEATONAL) b += .05; else if (cd === S.RIO) b -= 5.1; else if (cd === S.CANAL) b -= 2.5; sal.y = b; sal.tipo = cd; sal.puente = sal.techo = false;
    const l = this.pisos.get(Math.floor(z / HV) * 10000 + Math.floor(x / HV)); if (l) for (const s of l) { const dx = s.x1 - s.x, dz = s.z1 - s.z, L2 = dx * dx + dz * dz || 1, t = ((x - s.x) * dx + (z - s.z) * dz) / L2; if (t < -.02 || t > 1.02) continue; const d = Math.abs((x - s.x) * dz - (z - s.z) * dx) / Math.sqrt(L2); if (d > s.w) continue; const h = s.y + (s.y1 - s.y) * t + .03; if (h > sal.y && h <= y + escalon) { sal.y = h; sal.tipo = S.CALLE; sal.puente = true; } }
    if (cd === S.EDIFICIO || this.extras.size) this.#porForma(x, z, .01, (f) => { if (f.y1 > sal.y && f.y1 <= y + escalon && f.dentro(x, z)) { sal.y = f.y1; sal.tipo = S.EDIFICIO; sal.techo = true; } });
    return sal;
  }

  /** Recorre las formas sólidas que podrían tocar un círculo. */
  #porForma(x, z, r, fn) {
    const f = FORMA; for (let zz = Math.floor((z - r) / 16); zz <= Math.floor((z + r) / 16); zz++) for (let xx = Math.floor((x - r) / 16); xx <= Math.floor((x + r) / 16); xx++) {
      const c = this.celda(xx * 16 + 8, zz * 16 + 8); if (c?.col) { const { R, V, O, Q, S: sg, gi, gl, m } = c.col, i = xx - Math.floor(c.x0 / 16), j = zz - Math.floor(c.z0 / 16), a = gi[j * 32 + i], b = gi[j * 32 + i + 1]; for (let k = a; k < b; k++) { const id = gl[k]; f.c = c; if (id < m[0]) f.recto(R, id * 8, c.x0, c.z0); else if (id < m[1]) f.poligono(V, O[id - m[0]], O[id - m[0] + 1], Q[(id - m[0]) * 2], Q[(id - m[0]) * 2 + 1], c.x0, c.z0); else f.tramo(sg, (id - m[1]) * 6, c.x0, c.z0); fn(f); } }
      const e = this.extras.get(zz * 10000 + xx); if (e) for (const q of e) { f.caja(q); fn(f); }
    }
  }
  /** Sólidos agregados por los hitos y las misiones: {x,z,hw,hd,ca,sa,y0,y1}. */
  agregarSolido(q) { if (q.V) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < q.V.length; i += 2) { a0 = Math.min(a0, q.V[i]); a1 = Math.max(a1, q.V[i]); b0 = Math.min(b0, q.V[i + 1]); b1 = Math.max(b1, q.V[i + 1]); } for (let b = Math.floor(b0 / 16); b <= Math.floor(b1 / 16); b++) for (let a = Math.floor(a0 / 16); a <= Math.floor(a1 / 16); a++) { const k = b * 10000 + a; if (!this.extras.has(k)) this.extras.set(k, []); this.extras.get(k).push(q); } return q; } const ex = Math.abs(q.hw * q.ca) + Math.abs(q.hd * q.sa), ez = Math.abs(q.hw * q.sa) + Math.abs(q.hd * q.ca); for (let b = Math.floor((q.z - ez) / 16); b <= Math.floor((q.z + ez) / 16); b++) for (let a = Math.floor((q.x - ex) / 16); a <= Math.floor((q.x + ex) / 16); a++) { const k = b * 10000 + a; if (!this.extras.has(k)) this.extras.set(k, []); this.extras.get(k).push(q); } return q; }

  /** Saca un círculo de los muros. p={x,z}; devuelve true si tocó algo. */
  chocar(p, r, y, alto, sal = null) {
    let toca = false; for (let it = 0; it < 2; it++) { let algo = false; this.#porForma(p.x, p.z, r, (f) => { if (y + .45 >= f.y1 || y + alto <= f.y0) return; if (f.empujar(p, r)) { algo = toca = true; if (sal) { sal.nx = f.nx; sal.nz = f.nz; sal.y1 = f.y1; sal.tipo = f.t; } } }); if (!algo) break; }
    return toca;
  }

  /** Distancia hasta el primer muro o el suelo a lo largo de un rayo (dirección unitaria). */
  rayo(ox, oy, oz, dx, dy, dz, max) {
    let m = max; const paso = 8, n = Math.ceil(max / paso); let ult = null; for (let i = 0; i <= n; i++) { const t = Math.min(max, i * paso); if (t > m + paso) break; this.#porForma(ox + dx * t, oz + dz * t, paso * .6, (f) => { const d = f.cortar(ox, oy, oz, dx, dy, dz, m); if (d < m) { m = d; ult = f.t; } }); }
    const k = Math.max(2, Math.ceil(m / 6)); for (let i = 1; i <= k; i++) { const t = (m * i) / k; if (oy + dy * t < altura(this.rel, ox + dx * t, oz + dz * t) - (this.codigo(ox + dx * t, oz + dz * t) === S.RIO ? 5 : 0)) { m = Math.max(0, (m * (i - .6)) / k); ult = 'suelo'; break; } }
    this.golpe = ult; return m;
  }
}

/** Forma sólida reutilizable (evita crear objetos en cada consulta). */
const FORMA = {
  t: 0, y0: 0, y1: 0, nx: 0, nz: 0,
  recto(R, o, x0, z0) { this.t = 0; this.x = R[o] + x0; this.z = R[o + 1] + z0; this.hw = R[o + 2]; this.hd = R[o + 3]; this.ca = R[o + 4]; this.sa = R[o + 5]; this.y0 = R[o + 6] - 3; this.y1 = R[o + 6] + R[o + 7]; },
  caja(q) { if (q.V) { this.t = 1; this.V = q.V; this.a = 0; this.b = q.V.length / 2; this.x = this.z = 0; this.y0 = q.y0; this.y1 = q.y1; return; } this.t = 0; this.x = q.x; this.z = q.z; this.hw = q.hw; this.hd = q.hd; this.ca = q.ca; this.sa = q.sa; this.y0 = q.y0; this.y1 = q.y1; },
  poligono(V, a, b, y, h, x0, z0) { this.t = 1; this.V = V; this.a = a; this.b = b; this.x = x0; this.z = z0; this.y0 = y - 3; this.y1 = y + h; },
  tramo(s, o, x0, z0) { this.t = 2; this.x = s[o] + x0; this.z = s[o + 1] + z0; this.x1 = s[o + 2] + x0; this.z1 = s[o + 3] + z0; this.y0 = s[o + 4] - .5; this.y1 = s[o + 4] + s[o + 5]; },
  dentro(x, z) {
    if (this.t === 0) { const dx = x - this.x, dz = z - this.z; return Math.abs(dx * this.ca + dz * this.sa) <= this.hw && Math.abs(-dx * this.sa + dz * this.ca) <= this.hd; }
    if (this.t === 2) return false; x -= this.x; z -= this.z; let d = false; const { V, a, b } = this; for (let i = a, j = b - 1; i < b; j = i++) { const zi = V[i * 2 + 1], zj = V[j * 2 + 1]; if (zi > z !== zj > z && x < ((V[j * 2] - V[i * 2]) * (z - zi)) / (zj - zi) + V[i * 2]) d = !d; } return d;
  },
  empujar(p, r) {
    if (this.t === 0) {
      const dx = p.x - this.x, dz = p.z - this.z, u = dx * this.ca + dz * this.sa, v = -dx * this.sa + dz * this.ca, cu = Math.max(-this.hw, Math.min(this.hw, u)), cv = Math.max(-this.hd, Math.min(this.hd, v)); let nu = u - cu, nv = v - cv, d = Math.hypot(nu, nv);
      if (d > r) return false; let e; if (d > 1e-4) { nu /= d; nv /= d; e = r - d; } else { const a = this.hw - Math.abs(u), b = this.hd - Math.abs(v); if (a < b) { nu = Math.sign(u) || 1; nv = 0; e = a + r; } else { nu = 0; nv = Math.sign(v) || 1; e = b + r; } }
      this.nx = nu * this.ca - nv * this.sa; this.nz = nu * this.sa + nv * this.ca; p.x += this.nx * e; p.z += this.nz * e; return true;
    }
    let bd = 1e9, bx = 0, bz = 0; const cerca = (ax, az, cx, cz) => { const ex = cx - ax, ez = cz - az, t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * t, qz = az + ez * t, d = (p.x - qx) ** 2 + (p.z - qz) ** 2; if (d < bd) { bd = d; bx = qx; bz = qz; } };
    let den = false; if (this.t === 2) { cerca(this.x, this.z, this.x1, this.z1); r += .06; } else { const { V, a, b, x, z } = this; for (let i = a, j = b - 1; i < b; j = i++) cerca(V[j * 2] + x, V[j * 2 + 1] + z, V[i * 2] + x, V[i * 2 + 1] + z); den = this.dentro(p.x, p.z); }
    let d = Math.sqrt(bd); if (!den && d > r) return false; if (d < 1e-4) { this.nx = 1; this.nz = 0; } else { this.nx = (p.x - bx) / d; this.nz = (p.z - bz) / d; } if (den) { this.nx = -this.nx; this.nz = -this.nz; d = -d; } p.x += this.nx * (r - d); p.z += this.nz * (r - d); return true;
  },
  cortar(ox, oy, oz, dx, dy, dz, max) {
    let t = max; const en = (q) => { if (q > 0 && q < t) { const y = oy + dy * q; if (y > this.y0 && y < this.y1) t = q; } };
    if (this.t === 0) { const px = ox - this.x, pz = oz - this.z, u = px * this.ca + pz * this.sa, v = -px * this.sa + pz * this.ca, du = dx * this.ca + dz * this.sa, dv = -dx * this.sa + dz * this.ca; let a = -1e9, b = 1e9; for (const [p, d, h] of [[u, du, this.hw], [v, dv, this.hd]]) { if (Math.abs(d) < 1e-7) { if (Math.abs(p) > h) return max; } else { let q = (-h - p) / d, w = (h - p) / d; if (q > w) [q, w] = [w, q]; a = Math.max(a, q); b = Math.min(b, w); } } if (a > b || b < 0) return max; if (a <= 0) { const y = oy; if (y > this.y0 && y < this.y1) return 0; } en(a); if (dy < 0) { const q = (this.y1 - oy) / dy; if (q > Math.max(a, 0) && q < b && q < t) t = q; } return t; }
    const lado = (ax, az, cx, cz) => { const ex = cx - ax, ez = cz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return; const q = ((ax - ox) * ez - (az - oz) * ex) / den, s = ((ax - ox) * dz - (az - oz) * dx) / den; if (s >= 0 && s <= 1) en(q); };
    if (this.t === 2) lado(this.x, this.z, this.x1, this.z1); else { const { V, a, b, x, z } = this; for (let i = a, j = b - 1; i < b; j = i++) lado(V[j * 2] + x, V[j * 2 + 1] + z, V[i * 2] + x, V[i * 2 + 1] + z); if (dy < 0) { const q = (this.y1 - oy) / dy; if (q > 0 && q < t && this.dentro(ox + dx * q, oz + dz * q)) t = q; } }
    return t;
  },
};
