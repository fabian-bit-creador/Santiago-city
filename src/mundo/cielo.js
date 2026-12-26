// Cielo, sol y luna, cordillera, terreno lejano y silueta de los edificios altos.
import * as T from 'three';
import { SunLight } from '../../vendor/three/SunLight.js';
import { CELDA, NX, NZ, X0, Z0, X1, Z1, altura, altoEdificio, azar } from './formato.js';
import { NIVEL, colorPared, colorTecho } from './paleta.js';
import { U, COMUN, materialLejos, materialCordillera, materialEdificios, geometriaEdificio } from './materiales.js';

const LAT = -33.44 * Math.PI / 180;
// altura del sol en grados -> cenit, horizonte, color del sol, fuerza del sol, fuerza del ambiente
const CLAVES = [
  [-18, [.006, .011, .032], [.055, .042, .046], [.42, .55, .95], .55, 1.5],
  [-9, [.009, .019, .065], [.1, .068, .08], [.42, .55, .95], .5, 1.5],
  [-4, [.022, .048, .17], [.46, .2, .16], [1, .4, .2], .15, 1.25],
  [0, [.045, .11, .32], [1.05, .43, .2], [1, .4, .16], 1.4, 1.05],
  [5, [.08, .18, .48], [1, .6, .34], [1, .58, .28], 3.3, 1.02],
  [14, [.085, .22, .6], [.78, .7, .6], [1, .79, .55], 4.4, 1.05],
  [32, [.075, .225, .66], [.58, .7, .82], [1, .92, .8], 5, 1.1],
  [90, [.066, .21, .68], [.55, .7, .84], [1, .96, .89], 5.3, 1.12],
];
const mezcla = (a, b, t) => a + (b - a) * t;

export class Cielo {
  constructor({ lejos, cerca, meta, rel, sat, cordillera, calidad }) {
    this.lejos = lejos; this.cerca = cerca; this.meta = meta; this.rel = rel; this.hora = 9; this.clima = { nubes: .25, smog: .22, lluvia: 0 };
    // Máscara de celdas cargadas
    this.masc = new Uint8Array(NX * NZ); this.texMasc = new T.DataTexture(this.masc, NX, NZ, T.RedFormat); this.texMasc.needsUpdate = true;
    // Cúpula: triángulo que cubre la pantalla
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3));
    this.uInv = { value: new T.Matrix4() }; this.uClima = { value: new T.Vector3(.3, 0, 0) }; this.uLuna = { value: new T.Vector3(-.4, .6, .5).normalize() };
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, uInv: this.uInv, uClima: this.uClima, uLuna: this.uLuna }, vertexShader: 'uniform mat4 uInv; varying vec3 vD; void main(){ vec4 p=uInv*vec4(position.xy,1.,1.); vD=p.xyz/p.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: /* glsl */`varying vec3 vD; uniform vec3 uClima,uLuna; ${COMUN}
      void main(){ vec3 d=normalize(vD); vec3 c=colorCielo(d); float dia=1.-uNoche;
        if(uNoche>.02&&d.y>0.){ vec3 q=d*170.; vec3 g=floor(q); float h=h2(g.xy+g.z*31.7); vec3 o=fract(q)-.5; float br=step(.9965,h)*smoothstep(.32,.0,length(o)); c+=br*(.35+.65*h2(g.yz))*vec3(.85,.92,1.)*uNoche*smoothstep(.02,.35,d.y)*(1.-uClima.x*.8); float l=dot(d,uLuna); c+=(smoothstep(.99985,.9999,l)*vec3(.95,.93,.85)*(.7+.4*texture2D(uRuido,d.xy*9.).r)+.05*pow(max(l,0.),400.)*vec3(.6,.7,1.))*uNoche; }
        float s=dot(d,uSolDir); c+=uSolCol*(smoothstep(.99988,.99994,s)*14.+.35*pow(max(s,0.),1400.))*dia*step(-.02,uSolDir.y);
        if(d.y>.005){ vec2 p=d.xz/(d.y+.16); vec2 w=vec2(uT*.0016,uT*.0007); float a=texture2D(uRuido,p*.075+w).r*.62+texture2D(uRuido,p*.21+w*1.7).b*.28+texture2D(uRuido,p*.63+w*2.3).a*.14; float lim=mix(.72,.36,uClima.x); float n=smoothstep(lim,lim+.26,a); float sol=pow(max(s,0.),5.); vec3 cn=mix(uHoriz*.95+uSolCol*.1*dia,uCenit*.35+uHoriz*.5,smoothstep(.45,.95,a)*.75); cn+=uSolCol*sol*.35*dia; cn=mix(cn,uHoriz*.62,uClima.z); c=mix(c,cn,n*smoothstep(.005,.16,d.y)*(.35+.6*uClima.x)); }
        if(uClima.z>.01) c=mix(c,uHoriz*.8,uClima.z*.6);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.cupula = new T.Mesh(g, m); this.cupula.frustumCulled = false; this.cupula.renderOrder = -10; lejos.add(this.cupula);
    this.cupula.onBeforeRender = (r, e, cam) => { this.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); };
    // Luces: la escena cercana lleva sombras en cascada, la lejana una luz simple
    this.sol = new SunLight(0xffffff, 3); this.sol.castShadow = calidad.sombras > 0; if (calidad.sombras) { this.sol.shadow.mapSize.set(calidad.sombras, calidad.sombras); this.sol.shadow.camera.far = calidad.distSombra; this.sol.shadow.camera.near = 1; this.sol.shadow.bias = -.0004; this.sol.shadow.normalBias = .06; this.sol.shadow.radius = 1.6; }
    this.amb = new T.HemisphereLight(0xffffff, 0x888888, 1); cerca.add(this.sol, this.amb); this.solL = new T.DirectionalLight(0xffffff, 3); this.ambL = new T.HemisphereLight(0xffffff, 0x888888, 1); lejos.add(this.solL, this.solL.target, this.ambL);
    this.#terreno(sat, calidad); this.#cordillera(cordillera, calidad); this.#silueta(calidad); this.actualizar();
  }

  /** Terreno de toda la ciudad con la imagen satelital, en bloques. */
  #terreno(sat, cal) {
    const { h, w: W } = this.rel, p = cal.terreno, n = 72 / 4, m = materialLejos({ value: sat }, this.texMasc), paso = 32 * p; // celdas por bloque
    const BX = 4, BZ = 5, cx = (NX * CELDA) / paso / BX, cz = (NZ * CELDA) / paso / BZ;
    for (let bz = 0; bz < BZ; bz++) for (let bx = 0; bx < BX; bx++) {
      const kx = cx + 1, kz = cz + 1, P = new Float32Array(kx * kz * 3), N = new Int8Array(kx * kz * 4), I = new Uint32Array(cx * cz * 6), x0 = X0 + bx * cx * paso, z0 = Z0 + bz * cz * paso; let o = 0;
      const H = (i, j) => h[Math.max(0, Math.min(this.rel.alto - 1, j)) * W + Math.max(0, Math.min(W - 1, i))];
      for (let j = 0; j < kz; j++) for (let i = 0; i < kx; i++, o++) { const a = (bx * cx + i) * p, b = (bz * cz + j) * p; P[o * 3] = i * paso; P[o * 3 + 1] = H(a, b); P[o * 3 + 2] = j * paso; const nx = (H(a - p, b) - H(a + p, b)) / (2 * paso), nz = (H(a, b - p) - H(a, b + p)) / (2 * paso), l = Math.hypot(nx, 1, nz); N[o * 4] = (nx / l) * 127; N[o * 4 + 1] = 127 / l; N[o * 4 + 2] = (nz / l) * 127; }
      let k = 0; for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) { const a = j * kx + i, b = a + 1, c = a + kx, d = c + 1; I[k++] = a; I[k++] = d; I[k++] = b; I[k++] = a; I[k++] = c; I[k++] = d; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setIndex(new T.BufferAttribute(I, 1)); const q = new T.Mesh(g, m); q.position.set(x0, 0, z0); q.matrixAutoUpdate = false; q.updateMatrix(); this.lejos.add(q);
    }
  }

  #cordillera(img, cal) {
    const e = this.meta.lejos, d = this.rel.lejos, y0 = this.meta.relieve.y0, p = cal.cordillera, m = materialCordillera({ value: img }), B = 5, nx = (e.w - 1) / p / B, nz = (e.h - 1) / p / B, paso = e.paso * p;
    const H = (i, j) => d[Math.max(0, Math.min(e.h - 1, j)) * e.w + Math.max(0, Math.min(e.w - 1, i))] - y0;
    for (let bz = 0; bz < B; bz++) for (let bx = 0; bx < B; bx++) {
      const x0 = e.x0 + bx * nx * paso, z0 = e.z0 + bz * nz * paso; if (x0 > X0 + 500 && x0 + nx * paso < X1 - 500 && z0 > Z0 + 500 && z0 + nz * paso < Z1 - 500) continue;
      const kx = nx + 1, P = new Float32Array(kx * (nz + 1) * 3), N = new Int8Array(kx * (nz + 1) * 4), I = []; let o = 0;
      for (let j = 0; j <= nz; j++) for (let i = 0; i < kx; i++, o++) { const a = (bx * nx + i) * p, b = (bz * nz + j) * p; P[o * 3] = i * paso; P[o * 3 + 1] = H(a, b); P[o * 3 + 2] = j * paso; const u = (H(a - 1, b) - H(a + 1, b)) / 600, v = (H(a, b - 1) - H(a, b + 1)) / 600, l = Math.hypot(u, 1, v); N[o * 4] = (u / l) * 127; N[o * 4 + 1] = 127 / l; N[o * 4 + 2] = (v / l) * 127; }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * kx + i, c = a + kx, X = x0 + (i + .5) * paso, Z = z0 + (j + .5) * paso; if (X > X0 + 900 && X < X1 - 900 && Z > Z0 + 900 && Z < Z1 - 900) continue; I.push(a, c + 1, a + 1, a, c, c + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setIndex(I); const q = new T.Mesh(g, m); q.position.set(x0, 0, z0); q.matrixAutoUpdate = false; q.updateMatrix(); this.lejos.add(q);
    }
  }

  #silueta(cal) {
    const s = this.rel.silueta, c = this.meta.comunas, idx = []; for (let i = 0; i < s.n; i++) if (altoEdificio(s.h[i]) >= cal.silueta) idx.push(i);
    const n = idx.length, P = new Float32Array(n * 4), D = new Float32Array(n * 4), Tt = new Uint8Array(n * 4), C = new Uint8Array(n * 4);
    idx.forEach((i, k) => { const x = X0 + (s.x[i] / 65535) * (X1 - X0), z = Z0 + (s.z[i] / 65535) * (Z1 - Z0), a = (s.a[i] / 256) * Math.PI, t = s.t[i] & 15, nv = NIVEL[c.nombres[this.rel.comuna[Math.floor((z - Z0) / c.paso) * c.w + Math.floor((x - X0) / c.paso)] - 1]] ?? 0, r = azar(i, 1), r2 = azar(i, 2); let w = s.w[i] / 2, d = s.d[i] / 2, an = a; if (d > w) { [w, d] = [d, w]; an += Math.PI / 2; }
      P.set([x, altura(this.rel, x, z), z, altoEdificio(s.h[i])], k * 4); D.set([w, d, Math.cos(an), Math.sin(an)], k * 4); Tt.set([t, 0, 5, Math.floor(r * 255)], k * 4); C.set([colorPared(t, nv, r * .999), colorTecho(t, nv, r2), nv, 0], k * 4); });
    const g = geometriaEdificio(); for (const [k, a] of [['iP', P], ['iD', D], ['iT', Tt], ['iC', C]]) g.setAttribute(k, new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const q = new T.Mesh(g, materialEdificios(true, this.texMasc)); q.frustumCulled = false; this.lejos.add(q);
  }

  marcar(cx, cz, v) { this.masc[cz * NX + cx] = v ? 255 : 0; this.texMasc.needsUpdate = true; }

  /** Recalcula luz y colores según la hora (0-24) y el clima. */
  actualizar() {
    const H = ((this.hora - 13) / 12) * Math.PI, dec = -.2, sa = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), e = -Math.cos(dec) * Math.sin(H), n = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(H), alt = (Math.asin(sa) * 180) / Math.PI;
    let i = 0; while (i < CLAVES.length - 2 && CLAVES[i + 1][0] < alt) i++; const a = CLAVES[i], b = CLAVES[i + 1]; let t = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))); const v = (k, j) => mezcla(a[k][j], b[k][j], t), { nubes, smog, lluvia } = this.clima, gris = Math.min(1, lluvia + Math.max(0, nubes - .55) * 1.4), noche = Math.max(0, Math.min(1, (3 - alt) / 8));
    const cen = [0, 1, 2].map((j) => v(1, j)), hor = [0, 1, 2].map((j) => v(2, j)), lum = (c) => c[0] * .3 + c[1] * .55 + c[2] * .15, lc = lum(cen), lh = lum(hor);
    U.uCenit.value.setRGB(...cen.map((c) => mezcla(c, mezcla(lc, lh, .45), gris * .85))); U.uHoriz.value.setRGB(...hor.map((c, j) => mezcla(c * mezcla(1, [1.04, .97, .86][j], smog), lh * .72, gris * .8)));
    const luna = alt < -3, dir = luna ? this.uLuna.value : U.uSolDir.value.set(e, sa, -n).normalize(); if (luna) U.uSolDir.value.set(e, sa, -n).normalize();
    const sc = [0, 1, 2].map((j) => v(3, j)), f = mezcla(a[4], b[4], t) * (1 - gris * .82), am = mezcla(a[5], b[5], t);
    U.uSolCol.value.setRGB(...sc).multiplyScalar(Math.min(1, f / 3.2)); U.uNoche.value = noche; U.uMojado.value = lluvia; U.uArrebol.value = Math.max(0, 1 - Math.abs(alt - 2) / 7) * (this.hora > 12 ? 1.1 : 0) * (1 - gris);
    U.uNieb.value.set(mezcla(.45e-4, 1.75e-4, smog) * (1 + lluvia * 2.2), 1 / mezcla(1100, 620, smog), 0, 1); this.uClima.value.set(nubes, smog, gris);
    for (const s of [this.sol, this.solL]) { s.color.setRGB(...sc); s.intensity = f; s.position.copy(dir); if (s.position.y < .06) s.position.y = .06; s.position.normalize(); }
    this.solL.position.multiplyScalar(1000);
    const c1 = U.uCenit.value, c2 = U.uHoriz.value; for (const l of [this.amb, this.ambL]) { const ar = mezcla(c1.r, c2.r, .55), ag = mezcla(c1.g, c2.g, .55), ab = mezcla(c1.b, c2.b, .55), am2 = ar * .3 + ag * .5 + ab * .2, gd = .42 * (1 - noche); l.color.setRGB(mezcla(ar, am2, gd), mezcla(ag, am2, gd), mezcla(ab, am2, gd)).multiplyScalar(1.9); l.groundColor.setRGB(sc[0] * .23, sc[1] * .2, sc[2] * .17).multiplyScalar(.25 + f * .17).add(new T.Color(.02, .019, .024)); l.intensity = am * mezcla(2.15, 1.2, noche); }
    this.alt = alt; this.noche = noche;
  }
}
