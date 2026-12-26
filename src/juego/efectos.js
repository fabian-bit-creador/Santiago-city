// Humo, chispas, polvo, huellas de neumáticos, luces de noche, disparos y marcadores de misión.
import * as T from 'three';
import { U } from '../mundo/materiales.js';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';
/** Puntos redondos con mezcla premultiplicada: alfa 0 suma luz, alfa 1 tapa. */
function puntos(cap, escena, orden, extra = '') {
  const g = new T.BufferGeometry(); for (const [k, n] of [['position', 3], ['aC', 4], ['aS', 2]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(cap * n), n).setUsage(T.DynamicDrawUsage)); g.setDrawRange(0, 0); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uRuido: U.uRuido, uAlto: { value: 800 } }, vertexShader: 'attribute vec4 aC; attribute vec2 aS; uniform float uAlto; varying vec4 vC; varying float vR; void main(){ vC=aC; vR=aS.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(aS.x*uAlto*projectionMatrix[1][1]*.5/max(.1,-p.z),1.,900.); }', fragmentShader: `uniform sampler2D uRuido; varying vec4 vC; varying float vR; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; ${extra || 'float a=smoothstep(1.,.15,d); float n=texture2D(uRuido,q*.55+vR).r; a*=.45+.9*n;'} if(a<.004) discard; gl_FragColor=vec4(vC.rgb*a,vC.a*a); ${FIN}\n}` });
  const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = orden; p.visible = false; escena.add(p); return p;
}

/** Lluvia: un volumen de gotas que siempre rodea a la cámara, y los anillos que dejan en el suelo. */
class Lluvia {
  constructor(escena, cal) {
    const N = (this.N = { baja: 420, media: 1200 }[cal] || 2200), P = new Float32Array(N * 12), E = new Float32Array(N * 12), I = new Uint16Array(N * 6); for (let i = 0; i < N; i++) { const a = Math.random(), b = Math.random(), c = Math.random(), v = Math.random(); for (let k = 0; k < 4; k++) { P.set([a, b, c], (i * 4 + k) * 3); E.set([k & 1 ? 1 : -1, k >> 1, v], (i * 4 + k) * 3); } I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aE', new T.BufferAttribute(E, 3)); g.setIndex(new T.BufferAttribute(I, 1)); this.uC = { value: new T.Vector3() }; const luz = { uT: U.uT, uHoriz: U.uHoriz, uNoche: U.uNoche };
    this.g = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...luz, uC: this.uC }, vertexShader: `attribute vec3 aE; uniform float uT; uniform vec3 uC; varying float vA; varying float vY; const vec3 B=vec3(24.,14.,24.);
void main(){ float v=10.+aE.z*4.; vec3 p=position*B+vec3(uT*1.4,-uT*v,uT*.6); vec3 q=mod(p-uC+B*.5,B)-B*.5; vec3 d=normalize(vec3(1.4,-v,.6)); vec3 w=uC+q-d*aE.y*(.42+.3*aE.z); vec4 m=viewMatrix*vec4(w,1.); vec3 dv=mat3(viewMatrix)*d; vec3 s=normalize(cross(dv,normalize(m.xyz))); m.xyz+=s*aE.x*(.0035-m.z*.0007); vY=aE.y; vA=smoothstep(12.,6.5,length(q.xz))*smoothstep(.5,1.8,-m.z); gl_Position=projectionMatrix*m; }`, fragmentShader: `uniform vec3 uHoriz; uniform float uNoche; varying float vA; varying float vY; void main(){ float a=vA*(1.-vY*.85)*.42; vec3 c=uHoriz*1.15+vec3(.1,.11,.12)+vec3(.12,.1,.07)*uNoche; gl_FragColor=vec4(c*a,a*.75); ${FIN}\n}` }));
    const R = (this.R = cal === 'baja' ? 36 : 90), ga = new T.PlaneGeometry(1, 1); ga.rotateX(-Math.PI / 2); this.aV = new T.InstancedBufferAttribute(new Float32Array(R), 1).setUsage(T.DynamicDrawUsage); ga.setAttribute('aV', this.aV); this.an = Array.from({ length: R }, () => ({ t: Math.random() * .5, x: 0, y: -99, z: 0 }));
    this.a = new T.InstancedMesh(ga, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: luz, vertexShader: 'attribute float aV; varying vec2 vU; varying float vV; void main(){ vU=uv*2.-1.; vV=aV; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: `uniform vec3 uHoriz; varying vec2 vU; varying float vV; void main(){ float d=length(vU); float a=smoothstep(.22,.0,abs(d-vV*.8))*(1.-vV)*.5; if(a<.01) discard; gl_FragColor=vec4((uHoriz+.12)*a,a*.6); ${FIN}\n}` }), R);
    for (const [m, o] of [[this.g, 8], [this.a, 4]]) { m.frustumCulled = false; m.renderOrder = o; m.visible = false; escena.add(m); }
  }
  actualizar(dt, k, cam, mira, ciudad) {
    const si = k > .04 && cam.y - ciudad.terreno(cam.x, cam.z) < 140; this.g.visible = this.a.visible = si; if (!si) return; this.uC.value.copy(cam); this.g.geometry.setDrawRange(0, Math.floor(this.N * Math.min(1, .25 + k * .75)) * 6); const M = this.M ||= new T.Matrix4(), n = Math.ceil(this.R * k);
    for (let i = 0; i < n; i++) { const e = this.an[i]; e.t += dt; if (e.t > .42) { e.t = Math.random() * .06; const a = Math.random() * 6.283, r = 1 + Math.sqrt(Math.random()) * 11; e.x = cam.x + Math.sin(a) * r + mira.x * 7; e.z = cam.z + Math.cos(a) * r + mira.z * 7; e.y = ciudad.suelo(e.x, e.z, cam.y + 1, 2).y + .025; e.s = .12 + Math.random() * .2; } this.aV.array[i] = e.t / .42; this.a.setMatrixAt(i, M.makeScale(e.s || .1, 1, e.s || .1).setPosition(e.x, e.y, e.z)); }
    this.a.count = n; this.aV.needsUpdate = true; this.a.instanceMatrix.needsUpdate = true;
  }
}

export class Efectos {
  constructor(mundo) {
    this.mundo = mundo; const e = (this.escena = mundo.cerca); this.cap = mundo.cal.nombre === 'baja' ? 160 : 420; this.pts = puntos(this.cap, e, 8); this.l = []; this.cd = 260; this.des = puntos(this.cd, e, 9, 'float a=pow(max(0.,1.-d),2.6)+.5*smoothstep(.22,.05,d);'); this.nd = 0; this.sacudida = 0;
    // Huellas
    const N = (this.nh = 700), g = new T.BufferGeometry(); this.hp = new Float32Array(N * 12); this.ha = new Float32Array(N * 4); g.setAttribute('position', new T.BufferAttribute(this.hp, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aA', new T.BufferAttribute(this.ha, 1).setUsage(T.DynamicDrawUsage)); const I = []; for (let i = 0; i < N; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(I); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9); this.kh = 0;
    this.hu = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: T.DoubleSide, vertexShader: 'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(.012,.011,.01,vA); }' })); this.hu.frustumCulled = false; this.hu.renderOrder = 3; e.add(this.hu);
    // Conos de luz de los focos sobre la calle
    const gc = new T.PlaneGeometry(1, 1, 1, 6); gc.rotateX(-Math.PI / 2); gc.translate(0, 0, .5); this.cc = 40; this.conos = new T.InstancedMesh(gc, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uF: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU=vec2(uv.x*2.-1.,position.z); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: `uniform float uF; varying vec2 vU; void main(){ float w=.32+.62*vU.y; float a=smoothstep(w,w*.25,abs(vU.x))*smoothstep(1.,.25,vU.y)*smoothstep(0.,.12,vU.y); gl_FragColor=vec4(vec3(1.,.9,.7)*a*uF,1.); ${FIN}\n}` }), this.cc); this.conos.frustumCulled = false; this.conos.renderOrder = 4; this.conos.count = 0; e.add(this.conos); this.nc = 0;
    // Trazas de disparos
    const gt = new T.BufferGeometry(); gt.setAttribute('position', new T.BufferAttribute(new Float32Array(24 * 6), 3).setUsage(T.DynamicDrawUsage)); gt.boundingSphere = new T.Sphere(new T.Vector3(), 1e9); this.tr = new T.LineSegments(gt, new T.LineBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: .7 })); this.tr.frustumCulled = false; e.add(this.tr); this.trazas = [];
    this.agua = new Lluvia(e, mundo.cal.nombre); this.balizas = new Set(); this.gCil = new T.CylinderGeometry(1, 1, 1, 28, 1, true); this.gCil.translate(0, .5, 0); this.gVol = volantin();
  }
  #p(x, y, z, vx, vy, vz, vida, t0, t1, c, a, o = {}) { if (this.l.length >= this.cap) this.l.shift(); this.l.push({ x, y, z, vx, vy, vz, t: 0, vida, t0, t1, c, a, r: Math.random(), g: o.g || 0, f: o.f || 0 }); }
  humo(x, y, z, f = .5, fuego = false) { const r = () => Math.random() - .5; if (fuego) this.#p(x + r() * .9, y, z + r() * .9, r() * .5, 1.8 + Math.random(), r() * .5, .7, .9, .25, [3.2, 1.1, .18], 0); this.#p(x + r() * .4, y + (fuego ? .7 : 0), z + r() * .4, r() * .4, 1.1 + f, r() * .4, 1.8 + f * 1.5, .5, 2.2 + f * 2, fuego ? [.03, .03, .03] : [.42, .42, .43], .3 + f * .35, { f: .3 }); }
  polvo(x, y, z) { const r = () => Math.random() - .5; this.#p(x, y, z, r() * 1.4, .7, r() * 1.4, 1.5, .6, 2.6, [.34, .28, .2], .28, { f: 1 }); }
  derrape(x, y, z) { const r = () => Math.random() - .5; this.#p(x, y, z, r(), .6, r(), 1.1, .4, 2, [.55, .55, .55], .22, { f: 1 }); }
  chispas(x, y, z, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 5; this.#p(x, y, z, Math.cos(a) * v, 1.5 + Math.random() * 3.5, Math.sin(a) * v, .3 + Math.random() * .35, .08, .03, [4, 2.2, .7], 0, { g: 12 }); } }
  vidrios(x, y, z) { for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 2.5; this.#p(x, y, z, Math.cos(a) * v, 1 + Math.random() * 2, Math.sin(a) * v, .7, .06, .05, [.6, .7, .72], .8, { g: 10 }); } }
  salpica(x, y, z) { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 2; this.#p(x, y, z, Math.cos(a) * v, 2 + Math.random() * 3, Math.sin(a) * v, .8, .25, .5, [.4, .37, .32], .4, { g: 10 }); } }
  explosion(x, y, z) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = Math.random() * 7; this.#p(x, y, z, Math.cos(a) * v, 2 + Math.random() * 7, Math.sin(a) * v, .5 + Math.random() * .5, 2.6, .8, [4.5, 1.7, .35], 0, { f: 1.4 }); } for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, v = Math.random() * 4; this.#p(x, y + 1, z, Math.cos(a) * v, 2 + Math.random() * 4, Math.sin(a) * v, 3 + Math.random() * 2, 1.6, 5.5, [.03, .03, .03], .6, { f: .7 }); } this.chispas(x, y, z, 20); this.sacudir(x, y, z, 1.4); }
  papel(x, y, z, c = [.7, .6, .2]) { for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 2.5; this.#p(x, y, z, Math.cos(a) * v, 2.5 + Math.random() * 3, Math.sin(a) * v, 1.3, .12, .1, i % 3 ? c : [.8, .8, .8], .9, { g: 6, f: 1 }); } }
  sacudir(x, y, z, f) { const c = this.mundo.cam.position, d = Math.hypot(c.x - x, c.y - y, c.z - z); this.sacudida = Math.max(this.sacudida, f * Math.max(0, 1 - d / 60)); }
  traza(a, b) { this.trazas.push({ a, b, t: .07 }); if (this.trazas.length > 24) this.trazas.shift(); }

  huella(v, s, k, blando) {
    const t = v.t, e = t.ejes[1]; v.hu ||= [null, null]; for (let i = 0; i < 2; i++) { const o = t.dosRuedas ? 0 : i ? t.trocha : -t.trocha, x = v.x + s * e + k * o, z = v.z + k * e - s * o, y = v.y + .03, u = v.hu[i]; if (u && Math.hypot(u.x - x, u.z - z) < 2.4 && this.t - u.t < .25) { if (Math.hypot(u.x - x, u.z - z) < .35) continue; const w = t.rueda === 'micro' ? .15 : .09, dx = x - u.x, dz = z - u.z, L = Math.hypot(dx, dz), nx = (-dz / L) * w, nz = (dx / L) * w, q = (this.kh = (this.kh + 1) % this.nh) * 12; this.hp.set([u.x + nx, u.y, u.z + nz, x + nx, y, z + nz, x - nx, y, z - nz, u.x - nx, u.y, u.z - nz], q); const a = Math.min(.55, v.derr * .07 + .1) * (blando ? .5 : 1); this.ha.set([u.a, a, a, u.a], (q / 12) * 4); v.hu[i] = { x, y, z, t: this.t, a }; this.hSucio = true; if (!blando && Math.random() < .25) this.derrape(x, y, z); } else v.hu[i] = { x, y, z, t: this.t, a: 0 }; if (t.dosRuedas) break; }
  }

  /** Marcador de misión: anillo de luz con un volantín girando arriba. */
  baliza(x, y, z, color = '#d8412f', r = 1.6, o = {}) {
    const g = new T.Group(), c = new T.Color(color), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: U.uT, uC: { value: c } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vU; void main(){ float a=pow(1.-vU.y,2.2)*(.75+.25*sin(vU.x*50.26+uT*2.)); a+=smoothstep(.04,.0,vU.y)*.8; gl_FragColor=vec4(uC*a*.9,1.); ${FIN}\n}` });
    const cil = new T.Mesh(this.gCil, m); cil.scale.set(r, o.alto || Math.max(1.4, r * .9), r); cil.renderOrder = 7; g.add(cil); if (!o.sinVolantin) { const v = new T.Mesh(this.gVol, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, color: c.clone().lerp(new T.Color('#fff'), .25) })); v.position.y = 3; g.add(v); g.userData.v = v; } g.position.set(x, y, z); this.escena.add(g); const b = { g, x, y, z, r, quitar: () => { this.escena.remove(g); m.dispose(); this.balizas.delete(b); }, mover: (a, h, d) => { b.x = a; b.y = h; b.z = d; g.position.set(a, h, d); } }; this.balizas.add(b); return b;
  }
  /** Brillo de una luz durante este cuadro. */
  brillo(x, y, z, r, g, b, tam) { if (this.nd >= this.cd) return; const i = this.nd++, a = this.des.geometry.attributes; a.position.array.set([x, y, z], i * 3); a.aC.array.set([r, g, b, 0], i * 4); a.aS.array.set([tam, 0], i * 2); }
  cono(m) { if (this.nc < this.cc) this.conos.setMatrixAt(this.nc++, m); }

  actualizar(dt) {
    this.t = (this.t || 0) + dt; const l = this.l, a = this.pts.geometry.attributes, H = this.mundo.r.domElement.height; let n = 0; for (let i = l.length - 1; i >= 0; i--) { const p = l[i]; p.t += dt; if (p.t >= p.vida) { l.splice(i, 1); continue; } p.vy -= p.g * dt; const f = 1 - p.f * dt; p.vx *= f; p.vy *= p.g ? 1 : f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (const p of l) { const u = p.t / p.vida, e = Math.min(1, p.t * 8) * (1 - u) ** .8, c = p.a === 0 ? e : e, luz = p.a === 0 ? 1 : .25 + .75 * (1 - U.uNoche.value); a.position.array.set([p.x, p.y, p.z], n * 3); a.aC.array.set([p.c[0] * c * luz * (p.a || 1), p.c[1] * c * luz * (p.a || 1), p.c[2] * c * luz * (p.a || 1), p.a * c], n * 4); a.aS.array.set([p.t0 + (p.t1 - p.t0) * Math.sqrt(u), p.r], n * 2); n++; }
    this.#sube(this.pts, n, H); this.sacudida *= Math.exp(-dt * 5); for (const b of this.balizas) if (b.g.userData.v) { b.g.userData.v.rotation.y = this.t * 1.6; b.g.userData.v.position.y = 3.1 + Math.sin(this.t * 2.2) * .16; }
    const q = this.tr.geometry.attributes.position.array; let k = 0; this.trazas = this.trazas.filter((t) => (t.t -= dt) > 0); for (const t of this.trazas) { q.set([...t.a, ...t.b], k); k += 6; } this.tr.geometry.setDrawRange(0, k / 3); this.tr.visible = k > 0; if (k) this.tr.geometry.attributes.position.needsUpdate = true;
    if (this.hSucio) { this.hSucio = false; this.hu.geometry.attributes.position.needsUpdate = this.hu.geometry.attributes.aA.needsUpdate = true; }
  }
  /** Al final del cuadro: sube los brillos y conos juntados. */
  cerrar() { this.#sube(this.des, this.nd, this.mundo.r.domElement.height); this.nd = 0; this.conos.count = this.nc; this.conos.visible = this.nc > 0; if (this.nc) this.conos.instanceMatrix.needsUpdate = true; this.conos.material.uniforms.uF.value = .16 * U.uNoche.value; this.nc = 0; }
  #sube(p, n, H) { p.visible = n > 0; p.geometry.setDrawRange(0, n); p.material.uniforms.uAlto.value = H; if (n) for (const k of ['position', 'aC', 'aS']) { const b = p.geometry.attributes[k]; b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } }
}

/** Volantín chileno: rombo de dos colores con cola. */
function volantin() {
  const g = new T.BufferGeometry(), P = [], C = [], t = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }, s = .62, bl = [1, 1, 1], os = [.55, .55, .55]; t([0, s, 0], [-s, 0, 0], [0, 0, .06], bl); t([0, s, 0], [0, 0, .06], [s, 0, 0], os); t([-s, 0, 0], [0, -s, 0], [0, 0, .06], os); t([s, 0, 0], [0, 0, .06], [0, -s, 0], bl); for (let i = 0; i < 4; i++) { const y = -s - i * .17, x = Math.sin(i * 1.3) * .06; t([x - .07, y, 0], [x + .07, y, 0], [x, y - .15, .02], i % 2 ? os : bl); }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return g;
}
