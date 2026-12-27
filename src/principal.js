// Arranque: carga, portada, ajustes, bucle principal y resolución adaptable.
import { Mundo } from './mundo/mundo.js';
import { U } from './mundo/materiales.js';
import { Juego } from './juego/juego.js';
import { Entrada } from './juego/entrada.js';
import { Interfaz, h } from './juego/interfaz.js';
import { Historia } from './historia/motor.js';
import { leer, escribir } from './juego/guardado.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), prueba = q.has('prueba'), lienzo = $('lienzo'), ui = $('ui'), portada = $('portada'), menu = $('menu');
const movil = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches, memoria = navigator.deviceMemory || (movil ? 4 : 8);
/** Calidad inicial según la tarjeta gráfica. */
function porEquipo() {
  let r = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); r = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* se queda con lo que diga la memoria */ }
  if (/swiftshader|llvmpipe|softpipe|basic render/i.test(r)) return 'baja'; if (movil) return memoria >= 8 && /Adreno \(TM\) (7[3-9]|8)\d|Immortalis|Xclipse/i.test(r) ? 'media' : 'baja';
  if (/Intel|Radeon(\(TM\))? (Vega )?\d* ?Graphics|Mali|Adreno/i.test(r) && !/\bArc\b/i.test(r)) return memoria >= 8 ? 'media' : 'baja'; return memoria >= 8 ? 'alta' : 'media';
}
const ajustes = { calidad: porEquipo(), resolucion: 'auto', volumen: .8, musica: .55, efectos: .9, sens: 1, invertir: false, temblor: true, voces: false, dureza: 1, ...(leer('ajustes') || {}) };
const avance = (p, t) => { const l = $('cargaL'); if (!l) return; l.style.setProperty('--p', p); [...l.children].forEach((e, i) => e.classList.toggle('si', p >= i / (l.children.length - 1) - .01)); if (t) $('cargaP').textContent = t; };
const falla = (t, d) => { menu.replaceChildren(h('div.tabla.blanca.carga', { role: 'alert' }, h('span', null, t), d ? h('p', null, d) : null, h('p', null, h('button.boton', { type: 'button', onclick: () => location.reload() }, 'Intentar de nuevo')))); };

let j, m, modo = 'portada', ant = 0, retoma = false;
// Tomas de la portada: x, altura, z, rumbo, caída, hora y desplazamiento
const TOMAS = [[3560, 74, -2060, 38, -4, 19.55, 5, -4], [470, 26, -470, 325, -3, 9.4, 3, -5], [2420, 62, 15900, 74, -5, 8.1, 7, 1], [2500, 210, -1300, 262, -9, 19.75, -9, 2]];
let toma = 0, tt = 0;

async function iniciar() {
  try { m = new Mundo(lienzo, q.get('c') || ajustes.calidad); } catch { falla('Este navegador no pudo iniciar los gráficos 3D.', 'Activa la aceleración por hardware o prueba con otro navegador.'); return; }
  lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); modo = 'roto'; portada.hidden = false; ui.classList.add('quieto'); falla('El equipo se quedó sin memoria gráfica.', 'Tu avance está guardado. Baja la calidad en Ajustes si vuelve a pasar.'); });
  try { await m.cargar((p) => avance(p * .66, p > .5 ? 'Pintando murales y letreros' : undefined)); window.m = m; window.U = U; j = window.j = new Juego(m, new Entrada(lienzo)); j.ajustes = ajustes; j.guardarAjustes = () => escribir('ajustes', ajustes); await j.gps.cargar(); avance(.83, 'Echando a andar las micros'); j.ui = new Interfaz(j, ui); j.historia = new Historia(j); } catch (e) { console.error(e); falla('No se pudo cargar la ciudad.', 'Revisa la conexión y vuelve a intentar.'); return; }
  aplicar(); addEventListener('resize', () => { m.ajustar(); if (j.pausado || modo === 'portada') m.dibujar(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (modo === 'juego' && !prueba) { j.guardar?.(); j.ui.pausa(); } j.audio.pausar(true); } else if (!j.pausado) j.audio.pausar(false); }); addEventListener('pagehide', () => { if (modo === 'juego') j.guardar?.(); });
  j.alInicio = () => inicio(); avance(1, 'Listo'); if (prueba) { window.ver = ver; ui.classList.add('quieto'); portada.hidden = true; ui.classList.remove('quieto'); j.listo = true; modo = 'prueba'; window.listo = true; return; } inicio(); requestAnimationFrame(cuadro);
}
function aplicar() { const a = ajustes; j.audio.vol = { todo: a.volumen, musica: a.musica, efectos: a.efectos }; j.entrada.sens = a.sens; j.entrada.invertir = a.invertir; j.sinSacudida = !a.temblor; j.dureza = a.dureza; }

function inicio() {
  modo = 'portada'; j.listo = false; j.entrada.libre = true; j.entrada.soltar(); ui.classList.add('quieto'); portada.hidden = false; toma = 0; tt = 0; j.apurado = false; const g = j.historia.guardada(), B = (t, f, s) => h('button', { type: 'button', onclick: f }, t, s ? h('small', null, s) : null);
  menu.replaceChildren(...[g ? B('Continuar', () => jugar('continuar'), retoma ? 'El juego se actualizó. Sigue donde estabas' : g.txt) : null, B('Nueva partida', () => (g ? confirmar() : jugar('nueva')), g ? null : 'Nilo Huerta vuelve a La Pintana'), B('Paseo libre', () => jugar('libre'), 'Toda la ciudad, sin misiones'), h('div.fila', null, B('Ajustes', () => j.ui.verAjustes()), B('Controles', () => j.ui.verControles()), B('Créditos', () => j.ui.verCreditos()))].filter(Boolean)); ponerToma();
}
function confirmar() { menu.replaceChildren(h('button', { type: 'button', onclick: () => jugar('nueva') }, 'Borrar y empezar de nuevo', h('small', null, 'Se pierde la partida guardada')), h('button', { type: 'button', onclick: inicio }, 'Volver')); }
async function jugar(k) {
  retoma = false; j.audio.iniciar(); j.audio.ui('elige'); menu.querySelectorAll('button').forEach((b) => { b.disabled = true; }); await j.ui.telon(true, 'Santiago'); portada.hidden = true; ui.classList.remove('quieto'); j.entrada.libre = false; modo = 'juego'; j.listo = true; j.pausado = false; ant = performance.now(); j.entrada.capturar(); await j.historia.empezar(k); j.ui.ajustar();
}
function ponerToma() { const [x, y, z, r, c, hora] = TOMAS[toma]; j.hora = m.cielo.hora = hora; m.cielo.actualizar(); ver(x, y, z, r, c); m.ciudad.apuro = true; }
function ver(x, y, z, rumbo, caida, hora) { if (hora !== undefined) { m.cielo.hora = j.hora = hora; m.cielo.actualizar(); } const g = m.ciudad.terreno(x, z); m.cam.fov = 58; m.cam.near = .3; m.cam.updateProjectionMatrix(); m.cam.position.set(x, g + y, z); m.cam.rotation.set((caida * Math.PI) / 180, (-rumbo * Math.PI) / 180, 0, 'YXZ'); m.cam.updateMatrixWorld(); }

// ---------------------------------------------------------------- bucle
let med = 16, n = 0, suma = 0, largos = 0, tope = 1, bien = 0;
function cuadro(t) {
  requestAnimationFrame(cuadro); if (modo === 'roto') return; const ms = Math.min(400, t - ant), dt = Math.min(.05, ms / 1000), pasos = ms > 250 ? 1 : Math.ceil(ms / 50); ant = t; if (document.hidden) return;
  if (modo === 'portada') { tt += dt; const [x, y, z, r, c, , dx, dz] = TOMAS[toma]; if (tt > 26) { tt = 0; toma = (toma + 1) % TOMAS.length; ponerToma(); return; } const k = tt * .9; ver(x + dx * k * .3, y, z + dz * k * .3, r + k * .22, c); U.uT.value += dt; j.tiempo = U.uT.value; const p = m.cam.position; m.ciudad.actualizar(p.x, p.y, p.z, 0, 0); m.ciudad.recolectar(p.x, p.y, p.z); if (tt > 3) m.ciudad.apuro = false; m.dibujar(); medir(ms); return; }
  if (j.pausado) return; for (let i = 1; i < pasos && !j.pausado; i++) j.avanzar(ms / 1000 / pasos); if (!j.pausado) { if (pasos > 1) j.paso(ms / 1000 / pasos, ms / 1000); else j.paso(dt); } medir(ms);
}
/** Mantiene el juego fluido: primero baja la resolución y, si no alcanza, acorta lo que se dibuja a lo lejos. */
function medir(ms) {
  if (ajustes.resolucion !== 'auto') { if (m.escala !== 1) { m.escala = 1; m.ajustar(); } return; }
  if (ms <= 250) largos = 0; else if (++largos < 4) return; // un tirón suelto no cuenta; cuatro seguidos, sí
  med += (ms - med) * (ms > 90 ? .3 : .05); suma += ms; if (++n < 45 && !(n > 5 && suma > 1500)) return; n = suma = 0;
  if (med > 25) { bien = 0; const min = med > 60 ? .4 : .5; if (m.escala > min) { tope = Math.min(tope, m.escala - .04); m.escala = Math.max(min, m.escala * (med > 90 ? .6 : med > 40 ? .78 : .89)); m.ajustar(); } else if (med > 34) m.aliviar(); }
  else if (med < 18.5 && m.escala < tope && ++bien > 5) { bien = 0; m.escala = Math.min(tope, m.escala + .07); m.ajustar(); }
}

// Cuando la página se actualiza con alguien jugando, la versión nueva recibe la partida de la anterior.
const hot = prueba ? null : window.claude?.hot; let partio = false;
const arrancar = (d) => { if (partio) return; partio = true; if (d?.partida?.v === 1) { retoma = !!d.jugando; if (!leer('partida')) escribir('partida', d.partida); } iniciar(); };
hot?.snapshot?.(() => { if (!j?.historia) return {}; const jugando = modo === 'juego'; if (jugando) j.guardar?.(); const p = leer('partida'); return p ? { jugando, partida: { ...p, postales: Object.fromEntries(Object.keys(p.postales || {}).map((k) => [k, 1])) } } : {}; });
if (hot?.ready) { hot.ready(arrancar); setTimeout(arrancar, 4000); } else arrancar(hot?.data);
