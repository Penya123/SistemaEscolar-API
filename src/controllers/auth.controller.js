const service = require('../services/auth.service');
const { badRequest, unauthorized } = require('../utils/errors');
const { ensureBody } = require('../utils/validate');

// Los errores 401 de este módulo usan { success:false, message } según el PDF.

async function login(req, res) {
  const body = ensureBody(req);
  const { usuario, contrasena } = body;
  if (typeof usuario !== 'string' || typeof contrasena !== 'string' || !usuario.trim() || !contrasena) {
    throw badRequest('Usuario y contraseña son requeridos');
  }

  const user = await service.autenticar(usuario.trim(), contrasena);
  if (!user) throw unauthorized('Credenciales incorrectas');

  // regenerate: nueva sesión al iniciar (evita fijación de sesión)
  await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
  req.session.user = user;
  await new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));

  res.json({ success: true, user });
}

async function logout(req, res) {
  await new Promise((resolve) => req.session.destroy(() => resolve()));
  res.clearCookie('connect.sid');
  res.json({ success: true, message: 'Sesión cerrada correctamente' });
}

function session(req, res) {
  if (!req.session || !req.session.user) throw unauthorized('No hay sesión activa');
  res.json({ success: true, user: req.session.user });
}

module.exports = { login, logout, session };
