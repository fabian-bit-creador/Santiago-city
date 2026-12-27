// Teclado, ratón, pantalla táctil y mando, traducidos a acciones del juego.
const MAPA = { KeyW: 'adelante', KeyS: 'atras', KeyA: 'izq', KeyD: 'der', ArrowUp: 'fArriba', ArrowDown: 'fAbajo', ArrowLeft: 'fIzq', ArrowRight: 'fDer', ShiftLeft: 'correr', ShiftRight: 'correr', Space: 'saltar', KeyF: 'subir', Enter: 'subir', KeyE: 'usar', KeyR: 'radio', KeyH: 'bocina', KeyL: 'luces', KeyG: 'sirena', KeyM: 'mapa', Tab: 'cuaderno', KeyJ: 'cuaderno', Escape: 'pausa', KeyP: 'pausa', KeyT: 'hablar', KeyV: 'vista', KeyC: 'bajar', ControlLeft: 'caminar', AltLeft: 'caminar', KeyQ: 'arma', Digit1: 'arma1', Digit2: 'arma2', Digit3: 'arma3', Digit4: 'arma4', KeyX: 'soltar', KeyB: 'mirarAtras', KeyN: 'telefono' };

export class Entrada {
  constructor(lienzo) {
    this.lienzo = lienzo; this.k = new Set(); this.nuevas = new Set(); this.tac = new Set(); this.lx = this.ly = 0; this.jx = this.jy = 0; this.mx = this.my = 0; this.captura = false; this.libre = false; this.sens = 1; this.invertir = false; this.rueda = 0; this.uso = performance.now();
    this.tactil = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; this.puedeCapturar = !!lienzo.requestPointerLock && !this.tactil; this.arrastra = null; this.alCambiarModo = () => {};
    const escribe = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    addEventListener('keydown', (e) => { if (escribe(e)) return; const a = MAPA[e.code]; if (!a) return; if (e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey) return; if (!this.libre || a === 'pausa' || a === 'mapa' || a === 'cuaderno') e.preventDefault(); if (this.tactil) { this.tactil = false; this.alCambiarModo(); } if (!e.repeat) { this.k.add(a); this.nuevas.add(a); } });
    addEventListener('keyup', (e) => { const a = MAPA[e.code]; if (a) this.k.delete(a); }); addEventListener('blur', () => { this.k.clear(); this.tac.clear(); this.jx = this.jy = 0; });
    lienzo.addEventListener('contextmenu', (e) => e.preventDefault());
    lienzo.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { this.#toque(e); return; } if (this.tactil) { this.tactil = false; this.alCambiarModo(); } if (this.libre) return; if (this.puedeCapturar && !this.captura) { this.capturar(); if (e.button === 0) this.arrastra = { x: e.clientX, y: e.clientY, m: 0 }; return; } if (!this.captura) { this.arrastra = { x: e.clientX, y: e.clientY, m: 0, b: e.button }; if (e.button === 2) this.#pon('apuntar'); return; } this.#pon(e.button === 2 ? 'apuntar' : e.button === 1 ? 'mirarAtras' : 'atacar'); });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') { this.#suelta(e); return; } if (this.arrastra && !this.captura && this.arrastra.b === 0 && this.arrastra.m < 6) { this.#pon('atacar'); setTimeout(() => this.k.delete('atacar'), 90); } this.arrastra = null; this.k.delete(e.button === 2 ? 'apuntar' : e.button === 1 ? 'mirarAtras' : 'atacar'); });
    addEventListener('pointercancel', (e) => this.#suelta(e));
    addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { this.#mueve(e); return; } if (this.captura) { this.lx += lim(e.movementX); this.ly += lim(e.movementY); } else if (this.arrastra) { const dx = e.clientX - this.arrastra.x, dy = e.clientY - this.arrastra.y; this.arrastra.m += Math.abs(dx) + Math.abs(dy); this.arrastra.x = e.clientX; this.arrastra.y = e.clientY; this.lx += dx * 1.6; this.ly += dy * 1.6; } });
    lienzo.addEventListener('wheel', (e) => { this.rueda += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const a = this.captura; this.captura = document.pointerLockElement === lienzo; if (a && !this.captura) { this.k.delete('atacar'); this.k.delete('apuntar'); if (!this.libre && !this.soltando) this.alPerder?.(); } this.soltando = false; });
    document.addEventListener('pointerlockerror', () => { this.puedeCapturar = false; this.alCambiarModo(); }); this.dedos = new Map();
  }
  #pon(a) { this.k.add(a); this.nuevas.add(a); }
  capturar() { if (!this.puedeCapturar || this.captura) return; try { const p = this.lienzo.requestPointerLock(); p?.catch?.(() => { this.puedeCapturar = false; this.alCambiarModo(); }); } catch { this.puedeCapturar = false; this.alCambiarModo(); } }
  soltar() { if (this.captura) { this.soltando = true; document.exitPointerLock?.(); } }
  // --- táctil: mitad izquierda mueve, mitad derecha mira
  #toque(e) { if (!this.tactil) { this.tactil = true; this.alCambiarModo(); } e.preventDefault(); if (this.libre) return; const izq = e.clientX < innerWidth * .42; this.dedos.set(e.pointerId, { izq, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }); if (izq) this.alPalanca?.(e.clientX, e.clientY, 0, 0); }
  #mueve(e) { const d = this.dedos.get(e.pointerId); if (!d) return; if (d.izq) { let dx = (e.clientX - d.x0) / 52, dy = (e.clientY - d.y0) / 52; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } this.jx = dx; this.jy = -dy; this.alPalanca?.(d.x0, d.y0, dx, dy); } else { this.lx += (e.clientX - d.x) * 2.3; this.ly += (e.clientY - d.y) * 2.3; } d.x = e.clientX; d.y = e.clientY; }
  #suelta(e) { const d = this.dedos.get(e.pointerId); if (!d) return; this.dedos.delete(e.pointerId); if (d.izq) { this.jx = this.jy = 0; this.alPalanca?.(null); } }
  /** Botón de pantalla. */
  boton(a, si) { if (si) { this.tac.add(a); this.nuevas.add(a); } else this.tac.delete(a); }

  leer() {
    const h = (a) => this.hay(a), eje = (a, b) => (h(a) ? 1 : 0) - (h(b) ? 1 : 0); this.mx = eje('der', 'izq') + this.jx; this.my = eje('adelante', 'atras') + this.jy; this.fx = eje('fDer', 'fIzq'); this.fy = eje('fArriba', 'fAbajo'); this.wy = eje('adelante', 'atras'); this.py = 0; this.gas = this.freno = 0;
    let g = null; try { for (const q of navigator.getGamepads?.() || []) if (q?.connected && q.mapping === 'standard') { g = q; break; } } catch { /* sin permiso */ }
    if (g) { const z = (v) => (Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84), B = [['saltar', 0], ['subir', 3], ['usar', 2], ['radio', 14], ['bocina', 10], ['atacar', 5], ['arma', 15], ['pausa', 9], ['mapa', 8], ['correr', 1], ['luces', 13], ['vista', 12], ['apuntar', 4]]; this.mx += z(g.axes[0]); this.my -= z(g.axes[1]); this.py -= z(g.axes[1]); this.lx += z(g.axes[2]) * 15; this.ly += z(g.axes[3]) * 11; this.gas = g.buttons[7].value; this.freno = g.buttons[6].value; this.gp ||= new Set(); for (const [a, i] of B) { const p = g.buttons[i]?.pressed; if (p && !this.gp.has(a)) { this.gp.add(a); this.nuevas.add(a); } else if (!p) this.gp.delete(a); } }
    this.mx = Math.max(-1, Math.min(1, this.mx)); this.my = Math.max(-1, Math.min(1, this.my));
  }
  hay(a) { return this.k.has(a) || this.tac.has(a) || !!this.gp?.has(a); }
  nuevo(a) { return this.nuevas.has(a); }
  gastar(a) { this.nuevas.delete(a); }
  fin() { this.nuevas.clear(); this.lx = this.ly = 0; this.rueda = 0; }
}
const lim = (v) => (Math.abs(v) > 260 ? 0 : v);
