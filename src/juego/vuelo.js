// Vuelo asistido de avioneta y helicóptero, y caída en paracaídas.
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), P = {}, SAL = {};

/** m: {gas -1..1, x (derecha +), y (subir la nariz +), sube -1..1} */
export function volar(j, v, m, dt) {
  const C = j.ciudad, piloto = !!v.chofer && v.dano < 1, su = C.suelo(v.x, v.z, v.y, 1.2, SAL).y, alto = v.y - su; v.giroH += dt * (6 + v.motor * 46);
  if (v.t.aire === 'ala') {
    v.motor = lim(v.motor + (piloto ? m.gas : -1) * dt * .42, 0, 1); v.va ??= 0; const tierra = alto < .12; v.va += (v.motor * 8.2 - v.va * v.va * .00245 - (tierra ? .5 + (m.gas < 0 ? 4.5 : 0) : 0) + 9.81 * Math.sin(v.cab) * .85) * dt; v.va = Math.max(0, v.va); if (tierra && !v.motor && v.va < .3) v.va = 0;
    if (tierra) { v.wy += (-m.x * Math.min(1, v.va / 5) * .7 - v.wy) * Math.min(1, dt * 5); const sub = v.va > 23 && m.y > .1 ? -.2 * m.y : v.va > 34 ? -.09 : 0; v.cab += (sub - v.cab) * Math.min(1, dt * 1.6); v.lad += -v.lad * Math.min(1, dt * 5); }
    else { const pier = lim((v.va - 15) / 12, 0, 1), cb = -m.y * .52 + (1 - pier) * .5, ld = m.x * .95; v.cab += (cb - v.cab) * Math.min(1, dt * 1.7); v.lad += (ld * pier - v.lad) * Math.min(1, dt * 1.9); v.wy += ((-9.81 * Math.tan(v.lad)) / Math.max(18, v.va) - v.wy) * Math.min(1, dt * 3); }
    v.giro += v.wy * dt; const cp = Math.cos(v.cab), hund = Math.max(0, 24 - v.va) * .5; let vy = -Math.sin(v.cab) * v.va - (tierra ? 0 : hund); if (tierra && vy < 0) vy = 0; v.vx = Math.sin(v.giro) * cp * v.va; v.vz = Math.cos(v.giro) * cp * v.va; v.vy = vy;
  } else {
    v.motor = lim(v.motor + (piloto ? 1 : -1) * dt * .5, 0, 1); const lista = v.motor > .85, s = Math.sin(v.giro), c = Math.cos(v.giro); if (lista) {
      const f = lim(m.gas, -1, 1), cb = f * .34, ld = m.x * .26; v.cab += (cb - v.cab) * Math.min(1, dt * 2); v.lad += (ld - v.lad) * Math.min(1, dt * 2); v.wy += (-m.x * 1.15 - v.wy) * Math.min(1, dt * 3); const va = Math.sin(v.cab) * 150, vt = -Math.sin(v.lad) * 34, tx = s * va + c * vt, tz = c * va - s * vt; v.vx += (tx - v.vx) * Math.min(1, dt * .75); v.vz += (tz - v.vz) * Math.min(1, dt * .75); v.vy += (m.sube * 9.5 - v.vy) * Math.min(1, dt * 1.8);
    } else { if (alto > .1) { v.vy -= 6 * dt; v.wy += dt * .8; } else { v.vx *= 1 - dt * 3; v.vz *= 1 - dt * 3; v.vy = 0; v.cab *= 1 - dt * 4; v.lad *= 1 - dt * 4; v.wy *= 1 - dt * 4; } } v.giro += v.wy * dt; if (alto < .15 && lista && m.sube <= 0) { v.vx *= 1 - dt * 3; v.vz *= 1 - dt * 3; v.wy *= 1 - dt * 3; }
  }
  const vel = Math.hypot(v.vx, v.vy, v.vz); v.x += v.vx * dt; v.z += v.vz * dt; v.y += v.vy * dt; v.vl = Math.hypot(v.vx, v.vz); const s2 = C.suelo(v.x, v.z, v.y, 1.6, SAL).y;
  if (v.y < s2) { const baja = -v.vy, plano = Math.abs(v.lad) < .3 && v.cab < .16; v.y = s2; if (baja > (plano ? 5.5 : 2.5) || (vel > 14 && !plano)) chocar(j, v, Math.max(baja, vel * .5)); if (v.t.aire === 'ala' && SAL.tipo !== 2 && v.va > 5 && !SAL.techo) v.va *= 1 - dt * .35; if (v.vy < 0) v.vy = 0; }
  P.x = v.x; P.z = v.z; if (C.chocar(P, v.t.aire === 'ala' ? 1.7 : 2, v.y + .4, 1.9, {})) { const dx = P.x - v.x, dz = P.z - v.z, L = Math.hypot(dx, dz) || 1, vn = -(v.vx * dx + v.vz * dz) / L; v.x = P.x; v.z = P.z; if (vn > 0) { v.vx += (dx / L) * vn * 1.4; v.vz += (dz / L) * vn * 1.4; if (v.va) v.va *= .4; if (vn > 5) chocar(j, v, vn); } }
  const x = lim(v.x, -18200, 18200), z = lim(v.z, -15100, 30400); if (x !== v.x || z !== v.z) { v.x = x; v.z = z; v.giro += dt * 1.2; j.aviso?.('El control de vuelo te pide volver a la ciudad.', 'borde'); }
  if (v.y > 3600) { v.y = 3600; v.vy = 0; } v.alto = v.y - s2; v.luces = j.noche ? 9 : 8;
}
function chocar(j, v, f) { if (v.dano >= 1) return; v.dano = Math.min(1, v.dano + f * .045); j.efectos.chispas(v.x, v.y + .5, v.z, 14); j.efectos.sacudir(v.x, v.y, v.z, 1); j.audio?.golpe(v.x, v.y, v.z, f); if (v.dano >= 1) { v.arde = .4; v.motor = 0; } }

/** Caída libre y paracaídas del jugador. */
export function caer(j, p, m, dt) { const C = j.ciudad; if (p.para) { const s = Math.sin(p.giro), c = Math.cos(p.giro); p.giro -= m.x * dt * 1.3; p.vy += (-4.4 - Math.max(0, m.gas) * 1.6 - p.vy) * Math.min(1, dt * 2.5); const v = 8 + m.gas * 3.4; p.vx += (s * v - p.vx) * Math.min(1, dt * 1.6); p.vz += (c * v - p.vz) * Math.min(1, dt * 1.6); } else { p.vy = Math.max(-52, p.vy - 9.81 * dt); } void C; }
