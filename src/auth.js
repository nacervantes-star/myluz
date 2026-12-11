const crypto = require('crypto');
const jwt = require('jsonwebtoken');

let SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('[AVISO] JWT_SECRET no definido: se usa uno temporal (las sesiones se pierden al reiniciar). Defínalo en Railway.');
}

const sign = user => jwt.sign(user, SECRET, { expiresIn: '8h' });

function requireAuth(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.token || '', SECRET);
    req.user = { id: p.id, username: p.username, nombre: p.nombre, rol: p.rol };
    next();
  } catch {
    res.status(401).json({ error: 'No autenticado' });
  }
}

const requireRol = (...roles) => (req, res, next) =>
  roles.includes(req.user.rol) ? next() : res.status(403).json({ error: 'No tiene permisos para esta operación' });

module.exports = { sign, requireAuth, requireRol };
