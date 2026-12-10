// Utilidades compartidas
const $ = s => document.querySelector(s);
// Crea elementos sin innerHTML (evita XSS)
const el = (tag, props = {}, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n; };
async function api(url, opciones) {
  const r = await fetch('/api' + url, opciones);
  const datos = await r.json();
  if (!r.ok) throw new Error(datos.error);
  return datos;
}
