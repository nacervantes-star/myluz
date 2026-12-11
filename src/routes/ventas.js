const router = require('express').Router();
const { pool } = require('../db');
const { requireAuth } = require('../auth');
const { ah, HttpError, r2 } = require('../util');
const { HOY } = require('../sql');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

router.post('/', requireAuth, ah(async (req, res) => {
  const b = req.body || {};
  const uuid = UUID_RE.test(b.client_uuid || '') ? b.client_uuid.toLowerCase() : null;

  // Idempotencia: una venta reenviada desde la cola local no se duplica
  if (uuid) {
    const dup = await pool.query('SELECT nro_venta, total FROM venta WHERE client_uuid = $1', [uuid]);
    if (dup.rows[0]) return res.json({ ...dup.rows[0], duplicada: true });
  }

  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length || items.length > 100) throw new HttpError(400, 'La canasta está vacía');
  const cantidades = new Map();
  for (const it of items) {
    const id = Number(it.cod_producto), q = Number(it.cantidad);
    if (!Number.isInteger(id) || !Number.isInteger(q) || q < 1 || q > 10000) throw new HttpError(400, 'Línea de venta inválida');
    cantidades.set(id, (cantidades.get(id) || 0) + q);
  }

  const nombre = String(b.cliente?.nombre || '').trim().slice(0, 120) || 'Público General';
  const doc = String(b.cliente?.doc || '00000000').trim();
  if (!/^(\d{8}|\d{11})$/.test(doc)) throw new HttpError(400, 'Documento inválido: ingrese DNI (8 dígitos) o RUC (11 dígitos)');
  const descuento = Number(b.descuento || 0);
  if (!Number.isFinite(descuento) || descuento < 0) throw new HttpError(400, 'Descuento inválido');

  // Venta registrada sin conexión: se respeta su hora real (máx. 30 días atrás, nunca futura)
  let fecha = null;
  if (b.fecha_local) {
    const d = new Date(b.fecha_local), now = Date.now();
    if (!isNaN(d) && d.getTime() <= now + 60000 && d.getTime() >= now - 30 * 864e5) fecha = d.toISOString();
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ids = [...cantidades.keys()].sort((a, c) => a - c);
    const { rows: prods } = await client.query(
      `SELECT cod_producto, nombre, precio_unitario, stock, (fecha_vencimiento < ${HOY}) AS vencido
         FROM producto WHERE cod_producto = ANY($1) AND activo ORDER BY cod_producto FOR UPDATE`, [ids]);
    if (prods.length !== ids.length) throw new HttpError(400, 'Uno de los productos ya no está disponible en el catálogo');

    let subtotal = 0;
    const lineas = prods.map(p => {
      const q = cantidades.get(p.cod_producto);
      if (p.vencido) throw new HttpError(409, `"${p.nombre}" está vencido y no puede venderse`);
      if (q > p.stock) throw new HttpError(409, `Stock insuficiente de "${p.nombre}" (disponible: ${p.stock})`);
      const sub = r2(p.precio_unitario * q);
      subtotal += sub;
      return { ...p, q, sub };
    });
    subtotal = r2(subtotal);
    if (descuento > subtotal) throw new HttpError(400, 'El descuento no puede superar el subtotal');
    const total = r2(subtotal - descuento);

    const { rows: [cli] } = await client.query(
      `INSERT INTO cliente(nom_cliente, doc_identidad) VALUES ($1, $2)
       ON CONFLICT (doc_identidad) DO UPDATE
         SET nom_cliente = CASE WHEN cliente.doc_identidad = '00000000' THEN cliente.nom_cliente ELSE EXCLUDED.nom_cliente END
       RETURNING cod_cliente`, [nombre, doc]);

    const { rows: [v] } = await client.query(
      `INSERT INTO venta(client_uuid, fecha_venta, cod_cliente, cod_usuario, descuento, total)
       VALUES ($1, COALESCE($2::timestamptz, now()), $3, $4, $5, $6) RETURNING nro_venta`,
      [uuid, fecha, cli.cod_cliente, req.user.id, r2(descuento), total]);

    for (const l of lineas) {
      await client.query(
        `INSERT INTO detalle_venta(nro_venta, cod_producto, cantidad, precio_unitario, subtotal)
         VALUES ($1,$2,$3,$4,$5)`, [v.nro_venta, l.cod_producto, l.q, l.precio_unitario, l.sub]);
      await client.query('UPDATE producto SET stock = stock - $1 WHERE cod_producto = $2', [l.q, l.cod_producto]);
    }
    await client.query('COMMIT');
    res.status(201).json({ nro_venta: v.nro_venta, total });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    // Carrera entre dos reenvíos del mismo client_uuid
    if (e.code === '23505' && uuid) {
      const dup = await pool.query('SELECT nro_venta, total FROM venta WHERE client_uuid = $1', [uuid]);
      if (dup.rows[0]) return res.json({ ...dup.rows[0], duplicada: true });
    }
    throw e;
  } finally {
    client.release();
  }
}));

module.exports = router;
