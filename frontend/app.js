// Cliente: 1) galería  2) mapa (refresco cada 7 s)  3) confirmar pago  4) boleto PDF
const cliente = Math.random().toString(36).slice(2); // id anónimo para medir concurrencia
const sel = new Map(); // id de asiento -> etiqueta, ej. "B4"
let funcion, reloj, pedido = [];

// Muestra una sola pantalla y marca el paso actual
function vista(paso) {
  ['#galeria', '#sala', '#exito'].forEach((id, i) => $(id).hidden = i !== paso);
  [...$('#pasos').children].forEach((li, i) => li.ariaCurrent = i === paso ? 'step' : null);
  clearInterval(reloj);
  $('#filtros').hidden = paso !== 0;
  scrollTo(0, 0);
}

async function galeria() {
  vista(0);
  try {
    // Una sola cuadrícula: cada botón es una función con toda su información
    const botones = (await api('/eventos')).map(f => {
      const t = tema(f);
      const dato = (clase, texto) => el('span', { className: clase, textContent: texto });
      const boton = el('button', { className: 'tile', onclick: () => abrir(f) },
        dato('emoji', t.emoji), dato('nombre', f.titulo), dato('desc', f.descripcion ?? ''),
        dato('info', `📅 ${fecha(f.fecha_hora)}`), dato('info', `📍 ${f.espacio ?? 'Lugar por confirmar'}`),
        dato('precio', dinero(f.precio)), dato('cta', t.frase));
      boton.style.background = `linear-gradient(165deg, ${t.c1}, ${t.c2} 40%, #1b0b3a)`;
      boton.dataset.categoria = t.categoria;
      return boton;
    });
    $('#galeria').replaceChildren(...(botones.length ? botones : ['Aún no hay funciones programadas.']));
    filtros(botones);
  } catch { $('#galeria').replaceChildren('No se pudieron cargar los eventos. Recarga la página.'); }
}

function abrir(f) {
  funcion = f; sel.clear(); vista(1);
  $('#titulo').textContent = `${f.titulo}, ${fecha(f.fecha_hora)}`;
  $('#mapa').replaceChildren();
  $('#aviso').textContent = $('#libres').textContent = '';
  resumen(); pintar();
  reloj = setInterval(pintar, 7000);
}

// Barra inferior: total, asientos elegidos y qué falta para continuar
function resumen() {
  const nombre = $('#nombre').value.trim();
  $('#resumen').textContent = dinero(sel.size * funcion.precio);
  $('#lista').textContent = !sel.size ? 'Toca un asiento verde (máximo 8)'
    : `Asientos: ${[...sel.values()].join(', ')}${nombre ? '' : '. Escribe tu nombre'}`;
  $('#comprar').disabled = !sel.size || !nombre;
}

async function pintar() {
  const id = funcion.funcionId;
  let asientos;
  try { asientos = await api(`/funciones/${id}/asientos?cliente=${cliente}`); }
  catch { return $('#aviso').textContent = 'Sin conexión. Se reintentará en unos segundos.'; }
  if (id !== funcion.funcionId) return; // ya cambió de función
  const filas = {}, foco = document.activeElement?.title;
  const mitad = Math.floor(Math.max(...asientos.map(x => x.numero)) / 2) + 1; // pasillo central
  for (const a of asientos) {
    const etiqueta = a.fila + a.numero, ocupado = a.estado === 'ocupado';
    if (ocupado && sel.delete(a.id)) $('#aviso').textContent = `El asiento ${etiqueta} se acaba de vender. Elige otro.`;
    const boton = el('button', { textContent: ocupado ? '×' : a.numero, disabled: ocupado, title: etiqueta, ariaLabel: `${etiqueta} ${a.estado}` });
    const marcar = () => { boton.className = `asiento ${sel.has(a.id) ? 'sel' : a.estado}${a.numero === mitad ? ' pasillo' : ''}`; boton.ariaPressed = sel.has(a.id); boton.textContent = sel.has(a.id) ? '✓' : ocupado ? '×' : a.numero; };
    boton.onclick = () => {
      if (!sel.delete(a.id)) {
        if (sel.size < 8) sel.set(a.id, etiqueta);
        else $('#aviso').textContent = 'Puedes elegir hasta 8 asientos.';
      }
      marcar(); resumen();
    };
    marcar();
    (filas[a.fila] ??= el('div', { className: 'fila' }, el('b', { textContent: a.fila }))).append(boton);
  }
  $('#mapa').replaceChildren(...Object.values(filas));
  if (foco) $(`#mapa [title="${foco}"]`)?.focus({ preventScroll: true }); // conserva el foco del teclado
  $('#libres').textContent = `${asientos.filter(a => a.estado === 'libre').length} de ${asientos.length} lugares libres`;
  resumen();
}

$('#nombre').oninput = resumen;
$('#comprar').onclick = () => {
  pedido = [...sel.keys()]; // lo que el usuario ve al confirmar
  $('#orden').textContent = `${$('#titulo').textContent}. Asientos ${[...sel.values()].join(', ')}. Total ${$('#resumen').textContent}.`;
  $('#pago').returnValue = '';
  $('#pago').showModal();
};
$('#pago').onclose = async () => {
  if ($('#pago').returnValue !== 'si') return;
  $('#comprar').disabled = true;
  try {
    const { codigo } = await api('/compras', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funcionId: funcion.funcionId, nombre: $('#nombre').value.trim(), asientos: pedido }) });
    $('#descarga').href = `/api/boletos/${codigo}`;
    $('#detalle').textContent = $('#orden').textContent;
    vista(2);
  } catch (e) { $('#aviso').textContent = e.message; pintar(); }
};
$('#volver').onclick = $('#otra').onclick = galeria;
galeria();

// Botones para filtrar por tipo de evento
function filtros(lista) {
  const botones = ['Todos', ...new Set(lista.map(a => a.dataset.categoria))]
    .map(c => el('button', { textContent: c, ariaPressed: String(c === 'Todos') }));
  botones.forEach(b => b.onclick = () => {
    botones.forEach(o => o.ariaPressed = o === b);
    lista.forEach(a => a.hidden = b.textContent !== 'Todos' && a.dataset.categoria !== b.textContent);
  });
  $('#filtros').replaceChildren(...botones);
}
