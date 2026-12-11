const router = require('express').Router();
const { pool } = require('../db');
const { requireAuth, requireRol } = require('../auth');
const { ah, HttpError, r2 } = require('../util');
const { PRODUCTO_SELECT } = require('../sql');

router.use(requireAuth);

function validar(b) {
  if (b.precio_unitario === '' || b.precio_unitario == null || b.stock === '' || b.stock == null)
    throw new HttpError(400, 'Precio y stock son obligatorios');
  const nombre = String(b.nombre || '').trim();
  const categoria = String(b.categoria || '').trim();
  const precio = Number(b.precio_unitario);
  const stock = Number(b.stock);
  const minimo = b.stock_minimo === undefined || b.stock_minimo === '' ? 10 : Number(b.stock_minimo);
  const venc = b.fecha_vencimiento ? String(b.fecha_vencimiento) : null;
  if (!nombre || nombre.length > 150) throw new HttpError(400, 'El nombre es obligatorio (máx. 150 caracteres)');
  if (!categoria || categoria.length > 60) throw new HttpError(400, 'La categoría es obligatoria (máx. 60 caracteres)');
  if (!Number.isFinite(precio) || precio < 0 || precio > 99999) throw new HttpError(400, 'Precio unitario inválido');
  if (!Number.isInteger(stock) || stock < 0) throw new HttpError(400, 'El stock debe ser un entero mayor o igual a 0');
  if (!Number.isInteger(minimo) || minimo < 0) throw new HttpError(400, 'El stock mínimo debe ser un entero mayor o igual a 0');
  if (venc && !/^\d{4}-\d{2}-\d{2}$/.test(venc)) throw new HttpError(400, 'Fecha de vencimiento inválida');
  return [nombre, categoria, r2(precio), stock, minimo, venc, !!b.requiere_receta];
}
const idParam = req => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) throw new HttpError(400, 'Código de producto inválido');
  return id;
};

router.get('/', ah(async (req, res) => {
  const { rows } = await pool.query(`${PRODUCTO_SELECT} WHERE p.activo ORDER BY p.cod_producto`);
  res.json({ productos: rows });
}));

router.post('/', requireRol('admin'), ah(async (req, res) => {
  const { rows } = await pool.query(
    `INSERT INTO producto(nombre, categoria, precio_unitario, stock, stock_minimo, fecha_vencimiento, requiere_receta)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING cod_producto`, validar(req.body || {}));
  res.status(201).json({ cod_producto: rows[0].cod_producto });
}));

router.put('/:id', requireRol('admin'), ah(async (req, res) => {
  const id = idParam(req);
  const r = await pool.query(
    `UPDATE producto SET nombre=$1, categoria=$2, precio_unitario=$3, stock=$4, stock_minimo=$5,
            fecha_vencimiento=$6, requiere_receta=$7
      WHERE cod_producto=$8 AND activo`, [...validar(req.body || {}), id]);
  if (!r.rowCount) throw new HttpError(404, 'Producto no encontrado');
  res.json({ ok: true });
}));

// Baja lógica: se conserva el historial de ventas y compras
router.delete('/:id', requireRol('admin'), ah(async (req, res) => {
  const r = await pool.query('UPDATE producto SET activo = FALSE WHERE cod_producto = $1 AND activo', [idParam(req)]);
  if (!r.rowCount) throw new HttpError(404, 'Producto no encontrado');
  res.json({ ok: true });
}));

module.exports = router;
