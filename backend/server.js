// API de boletos. Secuencia: eventos -> asientos -> compra -> boleto PDF
import express from 'express';
import mysql from 'mysql2/promise';
import PDFDocument from 'pdfkit';
import { randomUUID } from 'node:crypto';

const app = express();
app.use(express.json());
const db = mysql.createPool({ host: 'db', user: 'app', password: 'app', database: 'boletos',
  dateStrings: true, decimalNumbers: true,
  // mysql2 lo exige para MySQL 8 sin TLS; aceptable solo en la red privada de Docker (desarrollo)
  allowPublicKeyRetrieval: true });

// Concurrencia: clientes que consultaron el mapa en los últimos 15 s
const visitas = new Map(); // "funcion:cliente" -> hora
setInterval(() => visitas.forEach((t, k) => Date.now() - t > 15000 && visitas.delete(k)), 5000);

// Ejecuta fn dentro de una transacción: todo se guarda o nada
async function transaccion(fn) {
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    const resultado = await fn(cx);
    await cx.commit();
    return resultado;
  } catch (e) { await cx.rollback(); throw e; }
  finally { cx.release(); }
}
const fallo = (status, message) => Object.assign(new Error(message), { status });

// 1) Galería: funciones futuras
app.get('/api/eventos', async (req, res) => {
  const [filas] = await db.query(`SELECT f.id funcionId, e.id eventoId, e.titulo, e.descripcion, f.fecha_hora, f.precio, es.nombre espacio
    FROM funciones f JOIN eventos e ON e.id = f.evento_id JOIN espacios es ON es.id = f.espacio_id WHERE f.fecha_hora > NOW() ORDER BY f.fecha_hora`);
  res.json(filas);
});

// 2) Mapa de asientos (el cliente lo pide cada 7 s)
app.get('/api/funciones/:id/asientos', async (req, res) => {
  if (req.query.cliente) visitas.set(`${req.params.id}:${req.query.cliente}`, Date.now());
  const [filas] = await db.query('SELECT id, fila, numero, estado FROM asientos WHERE funcion_id=? ORDER BY fila, numero', [req.params.id]);
  res.set('Cache-Control', 'no-store').json(filas);
});

// 3) Compra simulada. ANTI DOBLE VENTA: el UPDATE solo toma asientos aún libres y
//    bloquea esas filas; si otro cliente ganó alguno, se cancela toda la compra.
app.post('/api/compras', async (req, res) => {
  const { funcionId, nombre, asientos } = req.body ?? {};
  const ids = Array.isArray(asientos) ? [...new Set(asientos)] : [];
  if (!Number.isInteger(funcionId) || typeof nombre !== 'string' || !nombre.trim() ||
      !ids.length || ids.length > 8 || !ids.every(Number.isInteger)) throw fallo(400, 'Datos inválidos');
  const codigo = randomUUID();
  await transaccion(async cx => {
    const [[f]] = await cx.query('SELECT precio FROM funciones WHERE id=? AND fecha_hora > NOW()', [funcionId]);
    if (!f) throw fallo(404, 'Función no disponible');
    const [o] = await cx.query('INSERT INTO ordenes (codigo, funcion_id, cliente, total) VALUES (?,?,?,?)',
      [codigo, funcionId, nombre.trim().slice(0, 80), f.precio * ids.length]);
    const [u] = await cx.query(`UPDATE asientos SET estado='ocupado', orden_id=?
      WHERE funcion_id=? AND id IN (?) AND estado='libre'`, [o.insertId, funcionId, ids]);
    if (u.affectedRows !== ids.length) throw fallo(409, 'Alguien compró uno de esos asientos');
  });
  res.status(201).json({ codigo });
});

// 4) Boleto en PDF
app.get('/api/boletos/:codigo', async (req, res) => {
  const [filas] = await db.query(`SELECT o.cliente, o.total, e.titulo, es.nombre espacio, f.fecha_hora, a.fila, a.numero
    FROM ordenes o JOIN funciones f ON f.id=o.funcion_id JOIN eventos e ON e.id=f.evento_id
    JOIN espacios es ON es.id=f.espacio_id JOIN asientos a ON a.orden_id=o.id WHERE o.codigo=?`, [req.params.codigo]);
  if (!filas.length) throw fallo(404, 'Boleto no encontrado');
  const b = filas[0], pdf = new PDFDocument({ size: 'A6' });
  res.attachment('boleto.pdf');
  pdf.pipe(res);
  pdf.fontSize(18).text(b.titulo).fontSize(11).moveDown()
    .text(`${b.espacio}\n${b.fecha_hora}\nCliente: ${b.cliente}`)
    .text(`Asientos: ${filas.map(a => a.fila + a.numero).join(', ')}`)
    .text(`Total (pago simulado): $${b.total}`).moveDown().fontSize(8).text(`Código: ${req.params.codigo}`);
  pdf.end();
});

// ---- Administrador (clave en el encabezado x-admin-key) ----
app.use('/api/admin', (req, res, next) =>
  req.get('x-admin-key') === process.env.ADMIN_KEY ? next() : res.status(401).json({ error: 'Clave incorrecta. Usa el valor de ADMIN_KEY de docker-compose.yml' }));

app.get('/api/admin/ventas', async (req, res) => {
  const [filas] = await db.query(`SELECT f.id, e.titulo, f.fecha_hora, COUNT(*) total,
    SUM(a.estado='ocupado') vendidos, SUM(a.estado='ocupado') * f.precio ingresos
    FROM funciones f JOIN eventos e ON e.id=f.evento_id JOIN asientos a ON a.funcion_id=f.id
    GROUP BY f.id, e.titulo, f.fecha_hora, f.precio ORDER BY f.fecha_hora`);
  const claves = [...visitas.keys()];
  res.json(filas.map(f => ({ ...f, viendo: claves.filter(k => k.startsWith(`${f.id}:`)).length })));
});

app.post('/api/admin/eventos', async (req, res) => {
  const { titulo, descripcion, espacioId, fechaHora, precio } = req.body ?? {};
  if (!titulo || !(new Date(fechaHora) > new Date()) || !(Number(precio) > 0)) throw fallo(400, 'Revisa el título, el precio y que la fecha sea futura');
  await transaccion(async cx => {
    const [e] = await cx.query('INSERT INTO eventos (titulo, descripcion) VALUES (?,?)', [titulo, descripcion]);
    await cx.query('INSERT INTO funciones (evento_id, espacio_id, fecha_hora, precio) VALUES (?,?,?,?)',
      [e.insertId, espacioId, fechaHora.replace('T', ' '), precio]);
  });
  res.status(201).json({ ok: true });
});

app.use((err, req, res, next) => {
  if (err.code === 'ER_DUP_ENTRY') err = fallo(409, 'Ese espacio ya tiene un evento en esa fecha y hora');
  if (!err.status) console.error(err);
  res.status(err.status ?? 500).json({ error: err.status ? err.message : 'Error del servidor' });
});
app.listen(3000);
