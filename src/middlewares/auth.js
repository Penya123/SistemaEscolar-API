const { unauthorized, forbidden } = require('../utils/errors');

/** Exige una sesión activa (cookie connect.sid válida). */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) return next(unauthorized('No hay sesión activa'));
  next();
}

/** Exige sesión y que el tipo de usuario esté entre los permitidos. Ej: requireRole('prefecto', 'admin'). */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) return next(unauthorized('No hay sesión activa'));
    if (!roles.includes(req.session.user.tipoUsuario)) {
      return next(forbidden('No tienes permiso para acceder a este recurso'));
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
