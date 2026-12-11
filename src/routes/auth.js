const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { pool } = require('../db');
const { sign, requireAuth } = require('../auth');
const { ah, HttpError } = require('../util');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados intentos. Intente nuevamente en unos minutos.' }
});

router.post('/login', limiter, ah(async (req, res) => {
  const { username, password, rol } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password)
    throw new HttpError(400, 'Usuario y contraseña son obligatorios');

  const { rows } = await pool.query(
    `SELECT u.cod_usuario, u.username, u.nombre_completo, u.password_hash, r.nombre AS rol
       FROM usuario u JOIN rol r ON r.id = u.id_rol
      WHERE u.username = $1 AND u.activo`, [username.trim()]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    throw new HttpError(401, 'Usuario o contraseña incorrectos');
  if (rol && rol !== u.rol)
    throw new HttpError(403, 'El rol seleccionado no corresponde a este usuario');

  const user = { id: u.cod_usuario, username: u.username, nombre: u.nombre_completo, rol: u.rol };
  res.cookie('token', sign(user), { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 8 * 3600 * 1000 });
  res.json({ user });
}));

router.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
