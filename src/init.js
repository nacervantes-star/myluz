const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('./db');

const addDays = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

// [nombre, categoría, precio, stock, vencimiento, requiere_receta]
const DEMO_PRODUCTOS = [
  ['Amoxicilina 500mg Blíster x 10', 'Antibióticos', 4.50, 45, '2027-12-15', true],
  ['Paracetamol 500mg Blíster x 10', 'Analgésicos', 2.50, 4, '2027-08-15', false],
  ['Amoxicilina Suspensión 250mg/5ml', 'Antibióticos', 15.00, 12, addDays(25), true],
  ['Paracetamol Jarabe Pediátrico 120ml', 'Pediátricos', 12.00, 28, '2027-09-20', false],
  ['Alcohol Medicinal 96° Frasco 250ml', 'Antisépticos', 6.50, 60, '2028-06-30', false],
  ['Panadol Forte 500mg Blíster x 10', 'Analgésicos', 8.00, 34, '2027-11-30', false],
  ['Ibuprofeno 400mg Blíster x 10', 'Antiinflamatorios', 3.50, 50, '2027-04-30', false],
  ['Electrolight Fresa 625ml', 'Rehidratantes', 7.50, 19, '2027-02-28', false],
  ['Omeprazol 20mg Cápsulas', 'Gastrointestinal', 5.00, 42, '2027-10-31', false],
  ['Cetirizina 10mg Blíster x 10', 'Antihistamínicos', 4.00, 31, '2027-08-31', false]
];
const DEMO_PROVEEDORES = [
  ['Droguería Albis S.A.C.', '20418459210'],
  ['Química Suiza S.A.C.', '20100095424'],
  ['Distribuidora Farmacéutica del Centro S.R.L.', '20519283741']
];

async function crearUsuario(username, nombre, rol, envVar) {
  let pw = process.env[envVar];
  const generada = !pw;
  if (generada) pw = crypto.randomBytes(9).toString('base64url');
  const hash = await bcrypt.hash(pw, 10);
  await pool.query(
    `INSERT INTO usuario(username, password_hash, nombre_completo, id_rol)
     VALUES ($1, $2, $3, (SELECT id FROM rol WHERE nombre = $4)) ON CONFLICT (username) DO NOTHING`,
    [username, hash, nombre, rol]
  );
  if (generada) console.log(`[SEED] Usuario "${username}" creado con contraseña generada: ${pw}  (cámbiela o defina ${envVar})`);
  else console.log(`[SEED] Usuario "${username}" creado con la contraseña de ${envVar}`);
}

async function seed() {
  await pool.query(`INSERT INTO rol(nombre) VALUES ('admin'), ('vendedor') ON CONFLICT DO NOTHING`);
  await pool.query(
    `INSERT INTO cliente(nom_cliente, doc_identidad) VALUES ('Público General', '00000000') ON CONFLICT DO NOTHING`
  );

  const { rows: [u] } = await pool.query('SELECT COUNT(*)::int AS n FROM usuario');
  if (u.n === 0) {
    await crearUsuario('mcoz_admin', 'Milagroz Coz', 'admin', 'ADMIN_PASSWORD');
    await crearUsuario('jquispe', 'Juan Daniel Quispe', 'vendedor', 'VENDEDOR_PASSWORD');
  }

  if (process.env.SEED_DEMO === 'false') return;
  const { rows: [p] } = await pool.query('SELECT COUNT(*)::int AS n FROM producto');
  if (p.n === 0) {
    for (const [n, c, pr, s, v, r] of DEMO_PRODUCTOS) {
      await pool.query(
        `INSERT INTO producto(nombre, categoria, precio_unitario, stock, fecha_vencimiento, requiere_receta)
         VALUES ($1, $2, $3, $4, $5, $6)`, [n, c, pr, s, v, r]);
    }
  }
  const { rows: [pv] } = await pool.query('SELECT COUNT(*)::int AS n FROM proveedor');
  if (pv.n === 0) {
    for (const [n, r] of DEMO_PROVEEDORES) {
      await pool.query('INSERT INTO proveedor(nombre_proveedor, ruc_proveedor) VALUES ($1, $2)', [n, r]);
    }
  }
}

async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await pool.query(sql);
  await seed();
  console.log('Base de datos lista.');
}

module.exports = { initDb };
