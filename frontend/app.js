// Cliente: galería -> elegir horario -> mapa (refresco 7 s) -> pagar -> PDF
const cliente = Math.random().toString(36).slice(2); // id anónimo para medir concurrencia
const sel = new Set();
let funcion, reloj;

async function galeria() {
  const tarjetas = {};
  for (const f of await api('/eventos')) {
    tarjetas[f.eventoId] ??= el('article', {}, el('h3', { textContent: f.titulo }), el('p', { textContent: f.descripcion ?? '' }));
    tarjetas[f.eventoId].append(el('button', { textContent: `${f.fecha_hora.slice(0, 16)} · $${f.precio}`, onclick: () => abrir(f) }));
  }
  $('#galeria').replaceChildren(...Object.values(tarjetas));
}
function abrir(f) {
  funcion = f; sel.clear(); clearInterval(reloj);
  $('#sala').hidden = false; $('#aviso').textContent = ''; $('#mapa').replaceChildren();
  $('#titulo').textContent = `${f.titulo} — ${f.fecha_hora.slice(0, 16)}`;
  pintar(); reloj = setInterval(pintar, 7000);
}
const resumen = () => $('#resumen').textContent = `${sel.size} asiento(s) · $${sel.size * funcion.precio}`;

async function pintar() {
  const id = funcion.funcionId;
  const asientos = await api(`/funciones/${id}/asientos?cliente=${cliente}`);
  if (id !== funcion.funcionId) return; // el usuario ya cambió de función
  const filas = {};
  for (const a of asientos) {
    if (a.estado === 'ocupado' && sel.delete(a.id)) $('#aviso').textContent = `${a.fila}${a.numero} ya fue vendido`;
    const boton = el('button', { textContent: a.numero, className: sel.has(a.id) ? 'sel' : a.estado,
      disabled: a.estado === 'ocupado', ariaLabel: `${a.fila}${a.numero} ${a.estado}` });
    boton.onclick = () => {
      if (!sel.delete(a.id) && sel.size < 8) sel.add(a.id);
      boton.className = sel.has(a.id) ? 'sel' : 'libre';
      resumen();
    };
    (filas[a.fila] ??= el('div', { className: 'fila' }, el('b', { textContent: a.fila }))).append(boton);
  }
  $('#mapa').replaceChildren(...Object.values(filas));
  resumen();
}
$('#comprar').onclick = async () => {
  const nombre = $('#nombre').value.trim();
  if (!sel.size || !nombre) return $('#aviso').textContent = 'Elige asientos y escribe tu nombre';
  if (!confirm('Pago SIMULADO. ¿Confirmar compra?')) return;
  try {
    const { codigo } = await api('/compras', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funcionId: funcion.funcionId, nombre, asientos: [...sel] }) });
    sel.clear();
    $('#aviso').replaceChildren(el('a', { href: `/api/boletos/${codigo}`, textContent: 'Descargar boleto PDF' }));
  } catch (e) { $('#aviso').textContent = e.message; }
  pintar();
};
galeria();
