const router = require('express').Router();
const { pool } = require('../db');
const { requireAuth, requireRol } = require('../auth');
const { ah, HttpError, r2 } = require('../util');

router.post('/', requireAuth, requireRol('admin'), ah(async (req, res) => {
  const b = req.body || {};
  const idProv = Number(b.id_proveedor);
  const fecha = String(b.fecha_compra || '');
  const lineas = Array.isArray(b.lineas) ? b.lineas : [];
  if (!Number.isInteger(idProv)) throw new HttpError(400, 'Seleccione un proveedor');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new HttpError(400, 'Fecha de compra inválida');
  if (!lineas.length || lineas.length > 200) throw new HttpError(400, 'Agregue al menos una línea de abastecimiento');

  const det = lineas.map(l => {
    const cod = Number(l.cod_producto), q = Number(l.cantidad), pc = Number(l.precio_compra);
    if (!Number.isInteger(cod) || !Number.isInteger(q) || q < 1 || q > 100000 || !Number.isFinite(pc) || pc < 0 || pc > 99999)
      throw new HttpError(400, 'Línea de compra inválida');
    return { cod, q, pc: r2(pc), sub: r2(q * pc) };
  });
  const total = r2(det.reduce((s, l) => s + l.sub, 0));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [c] } = await client.query(
      'INSERT INTO compra(id_proveedor, cod_usuario, fecha_compra, total) VALUES ($1,$2,$3,$4) RETURNING id_compra',
      [idProv, req.user.id, fecha, total]);
    for (const l of det) {
      const up = await client.query(
        'UPDATE producto SET stock = stock + $1 WHERE cod_producto = $2 AND activo', [l.q, l.cod]);
      if (!up.rowCount) throw new HttpError(400, `El producto #${l.cod} no existe o fue dado de baja`);
      await client.query(
        `INSERT INTO detalle_compra(id_compra, cod_producto, cantidad, precio_compra, subtotal)
         VALUES ($1,$2,$3,$4,$5)`, [c.id_compra, l.cod, l.q, l.pc, l.sub]);
    }
    await client.query('COMMIT');
    res.status(201).json({ id_compra: c.id_compra, total });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

module.exports = router;
