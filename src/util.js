class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
module.exports = { HttpError, ah, r2, hoyLima };
