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
// Formatos para México
const dinero = n => '$' + Number(n).toLocaleString('es-MX');
// Una fecha inválida no rompe la pantalla
const fecha = s => {
  const d = new Date(String(s).replace(' ', 'T'));
  return isNaN(d) ? 'Fecha por confirmar' : d.toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};
// Tema según el título y la descripción: patrón, emoji, categoría, frase del botón, colores
const TEMAS = [
  [/rock|concierto|música|banda|festival/i, '🎸', 'Música', '¡A rockear!', '#d6006f', '#ff5a1f'],
  [/teatro|obra|comedia|danza/i, '🎭', 'Teatro', '¡Que suba el telón!', '#6d28d9', '#2d6bff'],
  [/deport|fútbol|lucha|carrera/i, '🏆', 'Deportes', '¡Vamos con todo!', '#00755a', '#0096b4'],
  [/cine|película/i, '🎬', 'Cine', '¡Luces y acción!', '#9d174d', '#3a1c71'],
  [/./, '🎉', 'Otros', '¡Quiero ir!', '#c2410c', '#d6006f']];
const tema = f => {
  const [, emoji, categoria, frase, c1, c2] = TEMAS.find(t => t[0].test(`${f.titulo} ${f.descripcion ?? ''}`));
  return { emoji, categoria, frase, c1, c2 };
};
