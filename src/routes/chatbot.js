const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { pool } = require('../db');
const { requireAuth, requireRol } = require('../auth');
const { ah, HttpError } = require('../util');
const { HOY } = require('../sql');

const HORARIO = process.env.HORARIO_ATENCION || 'Lunes a Domingo de 08:00 a.m. a 10:00 p.m.';
const STOP = new Set(('hola buenas buenos dias tardes noches tienen tiene tengan precio precios cual cuales cuanto cuesta cuestan ' +
  'vale venden vende hay disponible disponibles disponibilidad stock para quiero necesito medicamento medicamentos pastilla ' +
  'pastillas blister blisters favor gracias sobre saber consulta estan esta unidad unidades').split(' '));

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const limiter = rateLimit({
  windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiadas consultas. Espere un momento e intente de nuevo.' }
});

async function resolver(mensaje) {
  const m = norm(mensaje);

  if (/\b(horario|horarios|hora|atienden|atencion|abren|abierto|abiertos|cierran)\b/.test(m)) {
    return {
      tipo: 'Horario Atención',
      respuesta: `Atendemos ${HORARIO} en el distrito de Ate.`,
      detalles: [],
      log: `Se informó horario de atención: ${HORARIO} (Ate)`
    };
  }

  const tokens = [...new Set(m.split(/[^a-z0-9]+/).filter(t => t.length >= 4 && !STOP.has(t)))];
  const { rows } = await pool.query(
    `SELECT nombre, precio_unitario, stock, requiere_receta,
            (fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ${HOY}) AS vencido
       FROM producto WHERE activo`);
  const puntuados = rows
    .map(p => ({ p, s: tokens.filter(t => norm(p.nombre).includes(t)).length }))
    .filter(x => x.s > 0);
  const top = puntuados.length ? Math.max(...puntuados.map(x => x.s)) : 0;
  const hallados = puntuados.filter(x => x.s === top).slice(0, 3).map(x => x.p);

  if (!hallados.length) {
    return {
      tipo: 'Sin Coincidencia',
      respuesta: 'No encontré ese producto entre los medicamentos de venta libre. Puede consultar en mostrador o preguntarme por nuestro horario de atención.',
      detalles: [],
      log: 'Sin coincidencia en el catálogo'
    };
  }

  const libres = hallados.filter(p => !p.requiere_receta);
  const disponibles = libres.filter(p => p.stock > 0 && !p.vencido);

  if (disponibles.length) {
    return {
      tipo: 'Consulta de Stock',
      respuesta: disponibles.length === 1
        ? `Sí, contamos con stock disponible de ${disponibles[0].nombre}.`
        : 'Encontré estas opciones disponibles:',
      detalles: disponibles.length === 1
        ? [
            { label: 'Precio Unitario', valor: `S/ ${disponibles[0].precio_unitario.toFixed(2)}` },
            { label: 'Disponibilidad', valor: 'En stock para entrega inmediata' },
            { label: 'Horario', valor: HORARIO }
          ]
        : disponibles.map(p => ({ label: p.nombre, valor: `S/ ${p.precio_unitario.toFixed(2)} · en stock` })),
      log: disponibles.map(p => `Stock disponible (${p.stock} und.) · S/ ${p.precio_unitario.toFixed(2)} · ${p.nombre}`).join(' | ')
    };
  }
  if (libres.length) {
    return {
      tipo: 'Consulta de Stock',
      respuesta: `En este momento no contamos con stock disponible de ${libres[0].nombre}. Puede consultar en mostrador por alternativas.`,
      detalles: [],
      log: `Sin stock disponible · ${libres[0].nombre}`
    };
  }
  return {
    tipo: 'Restricción Médica',
    respuesta: `${hallados[0].nombre} requiere receta médica. Por favor acérquese al mostrador con su receta para su verificación presencial.`,
    detalles: [],
    log: `Derivación a mostrador: ${hallados[0].nombre} requiere verificación de receta médica presencial.`
  };
}

router.post('/consulta', limiter, ah(async (req, res) => {
  const mensaje = String(req.body?.mensaje || '').trim().slice(0, 200);
  if (!mensaje) throw new HttpError(400, 'Escriba su consulta');
  const out = await resolver(mensaje);
  await pool.query(
    'INSERT INTO chatbot_log(tipo_consulta, actor, consulta, respuesta) VALUES ($1, $2, $3, $4)',
    [out.tipo, 'CLIENTE', mensaje, out.log]);
  res.json({ tipo: out.tipo, respuesta: out.respuesta, detalles: out.detalles });
}));

router.get('/logs', requireAuth, requireRol('admin'), ah(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const { rows } = await pool.query(
    'SELECT id, fecha, tipo_consulta, actor, consulta, respuesta FROM chatbot_log ORDER BY id DESC LIMIT $1', [limit]);
  res.json({ logs: rows });
}));

module.exports = router;
