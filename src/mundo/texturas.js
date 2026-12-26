// Texturas pintadas por código: ruido, letreros de barrio, rayados, hojas y murales.
import * as T from 'three';
import { azar } from './formato.js';

export function texRuido(n = 256) {
  const d = new Uint8Array(n * n * 4);
  const red = (k, s) => { const g = new Float32Array(k * k); for (let i = 0; i < k * k; i++) g[i] = azar(i, k, s); return (x, y) => { const u = x * k, v = y * k, a = Math.floor(u), b = Math.floor(v); let f = u - a, h = v - b; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const q = (i, j) => g[((j % k) + k) % k * k + ((i % k) + k) % k]; return (q(a, b) * (1 - f) + q(a + 1, b) * f) * (1 - h) + (q(a, b + 1) * (1 - f) + q(a + 1, b + 1) * f) * h; }; };
  const canales = [[[4, 1], [8, .6], [16, .38], [32, .24], [64, .14]], [[48, 1], [96, .8], [128, .7]], [[8, 1], [16, .5], [32, .28], [64, .16]], [[8, 1], [16, .7], [32, .45], [64, .3]]];
  canales.forEach((oct, c) => {
    const f = oct.map(([k, p], i) => [red(k, c * 10 + i), p]), v = new Float32Array(n * n); let m = 0, s = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let q = 0; for (const [g, p] of f) q += g(x / n, y / n) * p; v[y * n + x] = q; m += q; }
    m /= n * n; for (const q of v) s += (q - m) ** 2; s = Math.sqrt(s / (n * n));
    for (let i = 0; i < n * n; i++) d[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + ((v[i] - m) / s) * 46));
  });
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const textura = (c, aniso = 8) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t; };

// Filas = rubro (ver SHOP en pipeline/edificios.py). Nombres inventados.
const LETREROS = [
  ['NOTARÍA', 'CONTADOR', 'SE ARRIENDA', 'ABOGADOS', 'CORREDORA', 'IMPRENTA', 'SEGUROS', 'SE VENDE'],
  ['COMPLETOS', 'EMPANADAS', 'SÁNGUCHES', 'POLLO ASADO', 'LA PICÁ', 'PIZZA', 'SUSHI KAMI', 'CHURRASCOS'],
  ['ALMACÉN ROSITA', 'MINIMARKET', 'BOTILLERÍA', 'VERDULERÍA', 'AMASANDERÍA', 'CARNICERÍA', 'ABARROTES', 'PANADERÍA'],
  ['FARMACIA', 'FARMACIA VIDA', 'BOTICA', 'FARMACIA', 'FARMA BARRIO', 'FARMACIA', 'HOMEOPATÍA', 'FARMACIA'],
  ['FERRETERÍA', 'PINTURAS', 'MATERIALES', 'FERRETERÍA', 'CERRAJERÍA', 'VIDRIERÍA', 'ELECTRICIDAD', 'GASFITERÍA'],
  ['BAZAR', 'ROPA AMERICANA', 'CALZADOS', 'PAQUETERÍA', 'TODO A LUCA', 'TELAS', 'UNIFORMES', 'BAZAR LILY'],
  ['PELUQUERÍA', 'BARBERÍA', 'UÑAS & SPA', 'SALÓN MARY', 'BARBER FLOW', 'PELUQUERÍA', 'DEPILACIÓN', 'ESTÉTICA'],
  ['VULCANIZACIÓN', 'TALLER', 'REPUESTOS', 'DESABOLLADURA', 'LUBRICENTRO', 'LAVADO', 'FRENOS', 'TORNERÍA'],
  ['FUENTE DE SODA', 'SCHOPERÍA', 'CAFÉ', 'CABRITAS', 'EL TERREMOTO', 'CLANDESTINO', 'CAFETERÍA', 'HELADOS'],
  ['DENTISTA', 'ÓPTICA', 'CENTRO MÉDICO', 'KINESIÓLOGO', 'LABORATORIO', 'PODOLOGÍA', 'ÓPTICA LUZ', 'CONSULTORIO'],
  ['VETERINARIA', 'MASCOTAS', 'PELUQ. CANINA', 'ACUARIO', 'VETERINARIA', 'ALIMENTOS', 'MASCOTAS', 'VETERINARIA'],
  ['BANCO', 'CAJA AMIGA', 'CASA DE CAMBIO', 'BANCO DEL VALLE', 'COOPERATIVA', 'PAGOS', 'BANCO ANDINO', 'CRÉDITOS'],
  ['JARDÍN INFANTIL', 'ESCUELA', 'PREUNIVERSITARIO', 'SALA CUNA', 'ACADEMIA', 'INSTITUTO', 'DANZA', 'KARATE'],
  ['BENCINA', 'SERVICIO', 'PETRÓLEO', 'BENCINA', 'GAS', 'PARAFINA', 'BENCINA', 'SERVICENTRO'],
  ['LIBRERÍA', 'CELULARES', 'FOTOCOPIAS', 'SERV. TÉCNICO', 'COMPUTACIÓN', 'LIBROS USADOS', 'CIBER', 'AUDIO'],
  ['LOS WILSON', 'pericotes', 'DOGOS', 'te amo Cote', 'AGUANTE', 'Matilde', 'no + AFP', 'FLAITES?'],
];
export function texLetreros() {
  const W = 256, H = 64, [c, g] = lienzo(W * 8, H * 16);
  const comb = [['#c8102e', '#fff'], ['#f4c20d', '#1b1b1b'], ['#0b4ea2', '#fff'], ['#fff', '#c8102e'], ['#0c7a3e', '#fff'], ['#fff', '#0b3f8a'], ['#111', '#f4c20d'], ['#f06a1c', '#fff'], ['#fff6da', '#7a1f12'], ['#6a2383', '#fff'], ['#18a0a6', '#fff'], ['#fff', '#0c7a3e']];
  const fu = ['"Bowlby One",Impact,sans-serif', '"Anton",Impact,sans-serif', '"Lobster",cursive', '"Bowlby One",Impact,sans-serif', '"Anton",Impact,sans-serif'];
  LETREROS.forEach((f, j) => f.forEach((t, i) => {
    const x = i * W, y = j * H, r = azar(i, j, 3); g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (j === 15) { g.translate(x + W / 2, y + H / 2); g.rotate((r - .5) * .1); g.lineJoin = 'round'; let s = 46; do { g.font = `italic 900 ${s}px "Permanent Marker","Lobster",cursive`; s -= 2; } while (g.measureText(t).width > W - 34); g.lineWidth = 9; g.strokeStyle = ['#111', '#0b3f8a', '#5a0f3c', '#111'][i % 4]; g.strokeText(t, 0, 0); g.fillStyle = ['#e8e3d6', '#7fd1e0', '#f2c230', '#e85b8a'][(i * 3) % 4]; g.fillText(t, 0, 0); }
    else {
      const [a, b] = j === 3 ? [['#fff', '#0c8a43'], ['#0c8a43', '#fff']][i % 2] : comb[Math.floor(r * comb.length)]; g.fillStyle = a; g.fillRect(x, y, W, H); g.fillStyle = b; g.globalAlpha = .9; if (r > .5) { g.fillRect(x, y, W, 5); g.fillRect(x, y + H - 5, W, 5); } g.globalAlpha = 1;
      let s = 44; do { g.font = `${s}px ${fu[Math.floor(azar(i, j, 9) * fu.length)]}`; s -= 2; } while (g.measureText(t).width > W - 26); g.fillText(t, x + W / 2, y + H / 2 + 2); g.globalAlpha = .1; g.fillStyle = '#3a2a18'; for (let k = 0; k < 16; k++) g.fillRect(x + azar(k, i, j) * W, y, 1 + azar(k, j) * 3, H * azar(k, i));
    } g.restore();
  }));
  return textura(c, 16);
}

export function texHojas() {
  const S = 256, [c, g] = lienzo(S * 2, S * 2);
  const hoja = (x, y, r, a, k, f) => { g.save(); g.translate(x, y); g.rotate(a); const v = Math.round(95 + 160 * k); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); if (f === 0) { for (let i = 0; i < 10; i++) { const q = (i / 10) * 6.283, l = r * (i % 2 ? .66 : 1); g[i ? 'lineTo' : 'moveTo'](Math.cos(q) * l, Math.sin(q) * l); } } else g.ellipse(0, 0, r, r * .42, 0, 0, 7); g.fill(); g.restore(); };
  for (const [f, n, r0] of [[0, 330, 10.5], [1, 520, 8]]) { const ox = f * S, oy = S; for (let i = 0; i < n; i++) { const a = azar(i, f, 1) * 6.283, d = Math.pow(azar(i, f, 2), .62) * S * .44, x = ox + S / 2 + Math.cos(a) * d, y = oy + S / 2 + Math.sin(a) * d; hoja(x, y, r0 * (.7 + .6 * azar(i, f, 3)), azar(i, f, 4) * 6.283, (i / n) * .6 + .4 * azar(i, f, 6), f); } }
  g.lineCap = 'round'; for (let i = 0; i < 420; i++) { const a = azar(i, 2, 1) * 6.283, d = Math.sqrt(azar(i, 2, 2)) * S * .33, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, v = 140 + Math.round((110 * i) / 420), b = a + (azar(i, 2, 5) - .5) * 1.4; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 24, y + Math.sin(b) * 24); g.stroke(); }
  // Fronda de palma: nervio vertical y folíolos
  for (let i = 0; i < 46; i++) { const y = S - 8 - i * 5.2, l = 118 * Math.sin(Math.min(1, .25 + i / 26) * 1.57) * (i > 34 ? 1 - (i - 34) / 14 : 1); for (const s of [-1, 1]) { const v = 165 + Math.round(80 * azar(i, s + 2)); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 4.2; g.beginPath(); g.moveTo(S + S / 2, y); g.quadraticCurveTo(S + S / 2 + s * l * .6, y - 14, S + S / 2 + s * l, y + 6); g.stroke(); } }
  g.strokeStyle = '#ddd'; g.lineWidth = 7; g.beginPath(); g.moveTo(S * 1.5, S - 2); g.lineTo(S * 1.5, 14); g.stroke();
  const t = textura(c, 4); t.colorSpace = T.NoColorSpace; return t;
}

export function texMurales() {
  const S = 512, [c, g] = lienzo(S * 2, S * 2), en = (i, f) => { g.save(); g.translate((i % 2) * S, (i >> 1) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); f(); g.restore(); };
  const flor = (x, y, r, col, cen) => { for (let i = 0; i < 6; i++) { g.fillStyle = col; g.beginPath(); g.ellipse(x + Math.cos(i * 1.047) * r * .6, y + Math.sin(i * 1.047) * r * .6, r * .55, r * .3, i * 1.047, 0, 7); g.fill(); } g.fillStyle = cen; g.beginPath(); g.arc(x, y, r * .28, 0, 7); g.fill(); };
  const copihue = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#c51f3c'; g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-26, 60, -34, 92); g.quadraticCurveTo(-12, 84, 0, 104); g.quadraticCurveTo(12, 84, 34, 92); g.quadraticCurveTo(26, 60, 14, 0); g.fill(); g.fillStyle = '#ec5a6e'; g.beginPath(); g.ellipse(-6, 46, 7, 36, .1, 0, 7); g.fill(); g.strokeStyle = '#2f6b35'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10, -40, 60, -60); g.stroke(); g.restore(); };
  en(0, () => { // cordillera, sol y casas
    const d = g.createLinearGradient(0, 0, 0, S); d.addColorStop(0, '#1f3f7a'); d.addColorStop(.5, '#f08a4b'); d.addColorStop(1, '#f6c65b'); g.fillStyle = d; g.fillRect(0, 0, S, S); g.fillStyle = '#ffd95e'; g.beginPath(); g.arc(330, 190, 70, 0, 7); g.fill();
    for (const [y, col, k] of [[230, '#5b4a7d', 1], [290, '#3b3a68', 2]]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 64) g.lineTo(x, y - 110 * azar(x, k) + (x % 128 ? 40 : 0)); g.lineTo(S, S); g.fill(); }
    for (let i = 0; i < 9; i++) { const x = i * 60 - 10, h = 90 + 60 * azar(i, 8); g.fillStyle = ['#e2574c', '#3fa796', '#f2b134', '#4a7fb5', '#d96c9f'][i % 5]; g.fillRect(x, S - h, 56, h); g.fillStyle = '#7a3b2a'; g.beginPath(); g.moveTo(x - 6, S - h); g.lineTo(x + 28, S - h - 34); g.lineTo(x + 62, S - h); g.fill(); g.fillStyle = '#fff3c4'; g.fillRect(x + 16, S - h + 22, 20, 24); } });
  en(1, () => { // rostro con flores
    g.fillStyle = '#117a7a'; g.fillRect(0, 0, S, S); for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? '#0c5c62' : '#1c9a94'; g.lineWidth = 10; g.beginPath(); g.arc(256, 280, 60 + i * 17, 0, 7); g.stroke(); }
    g.fillStyle = '#1d1420'; g.beginPath(); g.ellipse(256, 270, 150, 190, 0, 0, 7); g.fill(); g.fillRect(110, 270, 292, 242); g.fillStyle = '#b9714d'; g.beginPath(); g.ellipse(256, 285, 98, 132, 0, 0, 7); g.fill(); g.fillRect(214, 390, 84, 122); g.fillStyle = '#d18c62'; g.beginPath(); g.ellipse(228, 285, 62, 118, .05, 0, 7); g.fill();
    g.fillStyle = '#1d1420'; for (const x of [214, 298]) { g.beginPath(); g.ellipse(x, 268, 21, 9, 0, 0, 7); g.fill(); g.fillRect(x - 25, 240, 50, 7); } g.fillStyle = '#a02c3c'; g.beginPath(); g.ellipse(256, 354, 30, 11, 0, 0, 7); g.fill(); g.strokeStyle = '#8c5035'; g.lineWidth = 6; g.beginPath(); g.moveTo(258, 270); g.lineTo(246, 322); g.lineTo(264, 326); g.stroke();
    [[150, 130, 52, '#e63b5a'], [220, 92, 46, '#f4c430'], [300, 90, 50, '#f07f2e'], [370, 140, 54, '#e63b5a'], [110, 200, 36, '#fff'], [410, 214, 38, '#fff']].forEach(([x, y, r, k]) => flor(x, y, r, k, '#5a2414')); });
  en(2, () => { // copihues y cóndor
    g.fillStyle = '#e9d8a6'; g.fillRect(0, 0, S, S); g.fillStyle = '#ca6702'; g.beginPath(); g.arc(256, 210, 150, 0, 7); g.fill(); g.fillStyle = '#1b1b1f'; g.beginPath(); g.moveTo(256, 250); g.quadraticCurveTo(150, 130, 20, 150); g.quadraticCurveTo(70, 180, 60, 205); g.quadraticCurveTo(110, 205, 120, 232); g.quadraticCurveTo(190, 235, 256, 300); g.quadraticCurveTo(322, 235, 392, 232); g.quadraticCurveTo(402, 205, 452, 205); g.quadraticCurveTo(442, 180, 492, 150); g.quadraticCurveTo(362, 130, 256, 250); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(256, 238, 24, 12, 0, 0, 7); g.fill(); g.fillStyle = '#a4243b'; g.beginPath(); g.arc(256, 218, 14, 0, 7); g.fill(); [[90, 340, 1.1], [200, 380, .9], [310, 350, 1.15], [420, 370, 1]].forEach((q) => copihue(...q)); });
  en(3, () => { // textil andino
    const k = ['#7a1423', '#f2b134', '#111', '#e8e0cc', '#c8472b']; for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { const a = Math.abs(((x / 32) % 8) - 4) + Math.abs(((y / 32) % 8) - 4); g.fillStyle = k[Math.floor(a) % 5]; g.fillRect(x, y, 32, 32); } g.fillStyle = '#e8e0cc'; g.beginPath(); g.arc(256, 256, 130, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 9; g.stroke(); g.beginPath(); g.moveTo(256, 126); g.lineTo(256, 386); g.moveTo(126, 256); g.lineTo(386, 256); g.stroke(); for (const [x, y] of [[206, 206], [306, 206], [206, 306], [306, 306]]) { g.fillStyle = '#c8472b'; g.beginPath(); g.arc(x, y, 20, 0, 7); g.fill(); } });
  const t = textura(c, 4); return t;
}
