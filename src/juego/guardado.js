// Guardado local. Si el navegador no deja guardar, la partida vive solo en memoria.
const PRE = 'santiagocity.', mem = new Map();
export const leer = (k) => { if (mem.has(k)) return mem.get(k); try { const t = localStorage.getItem(PRE + k); return t ? JSON.parse(t) : null; } catch { return null; } };
export const escribir = (k, v) => { mem.set(k, v); try { localStorage.setItem(PRE + k, JSON.stringify(v)); return true; } catch { return false; } };
export const borrar = (k) => { mem.delete(k); try { localStorage.removeItem(PRE + k); } catch { /* sin permiso */ } };
