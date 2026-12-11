const { Pool, types } = require('pg');
types.setTypeParser(1700, parseFloat); // NUMERIC -> number
types.setTypeParser(1082, v => v);     // DATE -> 'YYYY-MM-DD' (sin desfase de zona horaria)

const url = process.env.DATABASE_URL;
if (!url) { console.error('Falta la variable de entorno DATABASE_URL'); process.exit(1); }

const sinSsl = process.env.DATABASE_SSL === 'false' || /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const pool = new Pool({
  connectionString: url,
  ssl: sinSsl ? false : { rejectUnauthorized: false },
  max: 10
});
pool.on('error', e => console.error('Error en conexión inactiva de PostgreSQL:', e.message));

module.exports = { pool };
