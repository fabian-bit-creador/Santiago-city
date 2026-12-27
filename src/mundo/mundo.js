// Junta cielo, ciudad y renderizador. Dibuja en dos pasadas: lo lejano y lo cercano.
import * as T from 'three';
import { abrir, leerRelieve, altura } from './formato.js';
import { U } from './materiales.js';
import { texRuido, texLetreros, texHojas, texMurales } from './texturas.js';
import { Cielo } from './cielo.js';
import { Ciudad } from './ciudad.js';
import { Hitos } from './hitos.js';
import { Aeropuertos } from './aeropuertos.js';

export const CALIDADES = {
  baja: { cerca: 150, medio: 1100, texCerca: 512, texLejos: 128, obreros: 1, paquetes: 8, sombras: 0, distSombra: 160, cartas: 16, radioArbol: 80, maxArboles: 500, radioObj: 110, terreno: 8, cordillera: 4, silueta: 45, dpr: 1, sat: 'ciudad_s.jpg', msaa: false },
  media: { cerca: 230, medio: 1900, texCerca: 1024, texLejos: 256, obreros: 2, paquetes: 9, sombras: 1024, distSombra: 240, cartas: 40, radioArbol: 120, maxArboles: 1100, radioObj: 170, terreno: 8, cordillera: 2, silueta: 30, dpr: 1.5, sat: 'ciudad_s.jpg', msaa: true },
  alta: { cerca: 330, medio: 2900, texCerca: 1024, texLejos: 256, obreros: 2, paquetes: 12, sombras: 2048, distSombra: 420, cartas: 64, radioArbol: 165, maxArboles: 2600, radioObj: 230, terreno: 4, cordillera: 1, silueta: 0, dpr: 2, sat: 'ciudad.jpg', msaa: true },
};

const imagen = (url, err) => new Promise((ok, mal) => { const i = new Image(); i.onload = async () => { try { await i.decode(); } catch { /* el navegador decodifica al dibujar */ } ok(i); }; i.onerror = () => mal(new Error('No se pudo cargar ' + url)); i.src = url; });

export class Mundo {
  constructor(lienzo, calidad, base = new URL('data/', document.baseURI).href) {
    this.cal = typeof calidad === 'string' ? { ...CALIDADES[calidad], nombre: calidad } : calidad; this.base = base; const c = this.cal;
    const r = (this.r = new T.WebGLRenderer({ canvas: lienzo, antialias: c.msaa, stencil: true, powerPreference: 'high-performance', alpha: false })); r.autoClear = false; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .7; r.shadowMap.enabled = c.sombras > 0; r.shadowMap.type = T.PCFShadowMap; r.setClearColor(0x8899aa, 1); r.info.autoReset = false;
    this.lejos = new T.Scene(); this.cerca = new T.Scene(); this.cam = new T.PerspectiveCamera(62, 1, .3, 6500); this.camL = new T.PerspectiveCamera(62, 1, 90, 160000); this.lejos.matrixWorldAutoUpdate = true; this.escala = 1; this.ajustar();
  }
  async cargar(avance = () => {}) {
    const b = this.base; let hechas = 0; const paso = (p) => p.then((v) => { avance(++hechas / 5); return v; });
    if (document.fonts) await Promise.race([Promise.all(['44px "Bowlby One"', '44px "Anton"', '44px "Lobster"', '44px "Permanent Marker"'].map((f) => document.fonts.load(f, 'ÁÑabc').catch(() => 0))), new Promise((k) => setTimeout(k, 2500))]);
    const [meta, sat, cor] = await Promise.all([paso(fetch(b + 'mundo.json').then((r) => { if (!r.ok) throw new Error('No se pudo cargar el mapa'); return r.json(); })), paso(imagen(b + this.cal.sat)), paso(imagen(b + 'cordillera.jpg'))]);
    this.meta = meta; const rel = (this.rel = leerRelieve(await paso(abrir(b + 'relieve.json')), meta));
    const tx = (i, an) => { const t = new T.Texture(i); t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; };
    U.uRuido.value = texRuido(); U.uLetras.value = texLetreros(); U.uHojas.value = texHojas(); U.uMural.value = texMurales();
    this.sat = tx(sat, 8); this.cielo = new Cielo({ lejos: this.lejos, cerca: this.cerca, meta, rel, sat: this.sat, cordillera: tx(cor, 8), calidad: this.cal }); this.ciudad = new Ciudad({ escena: this.cerca, cielo: this.cielo, meta, rel, sat: this.sat, calidad: this.cal, base: b, msaa: this.cal.msaa }); this.hitos = new Hitos({ cerca: this.cerca, lejos: this.lejos, meta, rel, ciudad: this.ciudad }); this.aeropuertos = new Aeropuertos({ cerca: this.cerca, rel, ciudad: this.ciudad, material: this.hitos.mp }); avance(1);
  }
  /** Acorta las distancias de dibujo un escalón, sin bajar de las de calidad baja. Devuelve si quedaba algo que acortar. */
  aliviar() { const c = this.cal, b = CALIDADES.baja; let hay = false; for (const k of ['cerca', 'medio', 'radioArbol', 'radioObj']) if (c[k] > b[k]) { c[k] = Math.max(b[k], Math.round(c[k] * .8)); hay = true; } return hay; }
  ajustar() { const w = innerWidth, h = innerHeight; this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.cal.dpr) * this.escala); this.r.setSize(w, h, false); for (const c of [this.cam, this.camL]) { c.aspect = w / h; c.updateProjectionMatrix(); } }
  dibujar() {
    const c = this.cam, l = this.camL, r = this.r; l.position.copy(c.position); l.quaternion.copy(c.quaternion); if (l.fov !== c.fov) { l.fov = c.fov; l.updateProjectionMatrix(); } U.uAncho.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / (this.h * r.getPixelRatio());
    this.hitos.actualizar(c.position.x, c.position.y, c.position.z); this.aeropuertos.actualizar(c.position.x, c.position.z); r.info.reset(); r.clear(); r.render(this.lejos, l); r.clearDepth(); r.render(this.cerca, c);
  }
}
export { altura };
