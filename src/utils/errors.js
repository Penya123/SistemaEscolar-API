/** Error esperado de la aplicación: se convierte en una respuesta JSON con su código HTTP. */
class AppError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const badRequest = (msg, data) => new AppError(400, msg, data);
const notFound = (msg = 'Recurso no encontrado') => new AppError(404, msg);
const unauthorized = (msg = 'No hay sesión activa') => new AppError(401, msg);
const forbidden = (msg = 'No tienes permiso para esta operación') => new AppError(403, msg);

/** Envuelve un handler async para que sus errores lleguen al manejador de errores de Express. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { AppError, badRequest, notFound, unauthorized, forbidden, asyncHandler };
