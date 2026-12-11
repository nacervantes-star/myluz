const router = require('express').Router();
const { pool } = require('../db');
const { requireAuth } = require('../auth');
const { ah, hoyLima } = require('../util');
const { PRODUCTO_SELECT, DIA_VENTA } = require('../sql');

router.get('/', requireAuth, ah(async (req, res) => {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha || '') ? req.query.fecha : hoyLima();
  const [ventas, vend, alertas, ultima] = await Promise.all([
    pool.query(
      `SELECT v.nro_venta, v.fecha_venta, v.total, c.nom_cliente, c.doc_identidad, u.nombre_completo AS vendedor
         FROM venta v JOIN cliente c ON c.cod_cliente = v.cod_cliente JOIN usuario u ON u.cod_usuario = v.cod_usuario
        WHERE ${DIA_VENTA} = $1 ORDER BY v.nro_venta DESC`, [fecha]),
    pool.query(
      `SELECT u.nombre_completo, r.nombre AS rol, COUNT(*)::int AS ventas, SUM(v.total) AS total
         FROM venta v JOIN usuario u ON u.cod_usuario = v.cod_usuario JOIN rol r ON r.id = u.id_rol
        WHERE ${DIA_VENTA} = $1 GROUP BY u.cod_usuario, u.nombre_completo, r.nombre ORDER BY ventas DESC`, [fecha]),
    pool.query(
      `SELECT * FROM (${PRODUCTO_SELECT} WHERE p.activo) t
        WHERE vencido OR prox_vencer OR stock_bajo
        ORDER BY vencido DESC, prox_vencer DESC, stock ASC`),
    pool.query('SELECT fecha, tipo_consulta, consulta, respuesta FROM chatbot_log ORDER BY id DESC LIMIT 1')
  ]);

  const total = ventas.rows.reduce((s, v) => s + v.total, 0);
  res.json({
    fecha,
    resumen: {
      total: Math.round(total * 100) / 100,
      cantidad: ventas.rows.length,
      stock_bajo: alertas.rows.filter(p => p.stock_bajo).length,
      por_vencer: alertas.rows.filter(p => p.vencido || p.prox_vencer).length
    },
    ventas: ventas.rows,
    vendedores: vend.rows,
    alertas: alertas.rows,
    ultima_consulta: ultima.rows[0] || null
  });
}));

module.exports = router;
