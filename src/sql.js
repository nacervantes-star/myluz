// Fragmentos SQL compartidos. Las fechas se calculan en hora de Lima.
const HOY = "(now() AT TIME ZONE 'America/Lima')::date";
const PRODUCTO_SELECT = `
  SELECT p.*,
    (p.fecha_vencimiento IS NOT NULL AND p.fecha_vencimiento < ${HOY}) AS vencido,
    (p.fecha_vencimiento IS NOT NULL AND p.fecha_vencimiento >= ${HOY} AND p.fecha_vencimiento <= ${HOY} + 60) AS prox_vencer,
    (p.stock <= p.stock_minimo) AS stock_bajo
  FROM producto p`;
const DIA_VENTA = "(v.fecha_venta AT TIME ZONE 'America/Lima')::date";
module.exports = { HOY, PRODUCTO_SELECT, DIA_VENTA };
