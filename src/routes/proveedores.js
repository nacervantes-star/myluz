const router = require('express').Router();
const { pool } = require('../db');
const { requireAuth, requireRol } = require('../auth');
const { ah, HttpError } = require('../util');

router.use(requireAuth, requireRol('admin'));

router.get('/', ah(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM proveedor ORDER BY nombre_proveedor');
  res.json({ proveedores: rows });
}));

router.post('/', ah(async (req, res) => {
  const nombre = String(req.body?.nombre_proveedor || '').trim();
  const ruc = String(req.body?.ruc_proveedor || '').trim();
  if (nombre.length < 3 || nombre.length > 150) throw new HttpError(400, 'Nombre de proveedor inválido (3 a 150 caracteres)');
  if (!/^\d{11}$/.test(ruc)) throw new HttpError(400, 'El RUC debe tener 11 dígitos');
  try {
    const { rows } = await pool.query(
      'INSERT INTO proveedor(nombre_proveedor, ruc_proveedor) VALUES ($1,$2) RETURNING id_proveedor', [nombre, ruc]);
    res.status(201).json({ id_proveedor: rows[0].id_proveedor });
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Ya existe un proveedor con ese RUC');
    throw e;
  }
}));

module.exports = router;
