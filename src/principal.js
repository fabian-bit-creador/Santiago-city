import { Mundo } from './mundo/mundo.js';
import { U } from './mundo/materiales.js';
import { Juego } from './juego/juego.js';
import { Entrada } from './juego/entrada.js';
const q = new URLSearchParams(location.search), l = document.getElementById('lienzo'), m = new Mundo(l, q.get('c') || 'media');
window.m = m; window.U = U; await m.cargar(); const j = (window.j = new Juego(m, new Entrada(l))); await j.gps.cargar();
window.ver = (x, y, z, rumbo, caida, hora) => { if (hora !== undefined) { m.cielo.hora = j.hora = hora; m.cielo.actualizar(); } const g = m.ciudad.terreno(x, z); m.cam.position.set(x, g + y, z); m.cam.rotation.set((caida * Math.PI) / 180, (-rumbo * Math.PI) / 180, 0, 'YXZ'); m.cam.updateMatrixWorld(); };
window.listo = true;
