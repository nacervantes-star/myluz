const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { pool } = require('./src/db');
const { initDb } = require('./src/init');

const app = express();
app.set('trust proxy', 1); // Railway está detrás de un proxy
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'same-origin'
  });
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }); }
  catch { res.status(503).json({ ok: false }); }
});

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/productos', require('./src/routes/productos'));
app.use('/api/ventas', require('./src/routes/ventas'));
app.use('/api/proveedores', require('./src/routes/proveedores'));
app.use('/api/compras', require('./src/routes/compras'));
app.use('/api/dashboard', require('./src/routes/dashboard'));
app.use('/api/chatbot', require('./src/routes/chatbot'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un registro con esos datos' });
  if (err.code === '23503') return res.status(400).json({ error: 'Referencia a un registro inexistente' });
  if (err.code === '23514' || String(err.code || '').startsWith('22')) return res.status(400).json({ error: 'Datos inválidos' });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => app.listen(PORT, '0.0.0.0', () => console.log(`MyLuz escuchando en el puerto ${PORT}`)))
  .catch(e => { console.error('No se pudo inicializar la base de datos:', e); process.exit(1); });
