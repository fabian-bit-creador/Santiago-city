import { Mundo } from './mundo/mundo.js';
import { U } from './mundo/materiales.js';
const q = new URLSearchParams(location.search), m = new Mundo(document.getElementById('lienzo'), q.get('c') || 'media');
window.m = m; window.U = U;
await m.cargar();
window.ver = (x, y, z, rumbo, caida, hora) => { if (hora !== undefined) { m.cielo.hora = hora; m.cielo.actualizar(); } const g = m.ciudad.terreno(x, z); m.cam.position.set(x, g + y, z); m.cam.rotation.set((caida * Math.PI) / 180, (-rumbo * Math.PI) / 180, 0, 'YXZ'); m.cam.updateMatrixWorld(); };
window.cuadro = () => { const p = m.cam.position; m.ciudad.apuro = true; m.ciudad.actualizar(p.x, p.y, p.z); m.ciudad.recolectar(p.x, p.y, p.z); m.dibujar(); };
window.listo = true;
