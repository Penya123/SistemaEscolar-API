const { AppError } = require('../utils/errors');

// Traduce los errores de MySQL/MariaDB a respuestas 400 entendibles.
// Los errores de validación de la aplicación (AppError) ya traen su mensaje y código.
const MYSQL = {
  ER_DUP_ENTRY: 'Ya existe un registro con esos datos (valor duplicado)',
  ER_NO_REFERENCED_ROW_2: 'Alguno de los IDs indicados no existe',
  ER_ROW_IS_REFERENCED_2: 'No se puede eliminar porque tiene registros relacionados',
  ER_CHECK_CONSTRAINT_VIOLATED: 'Algún valor viola una restricción de la base de datos',
  ER_CONSTRAINT_FAILED: 'Algún valor viola una restricción de la base de datos',
  ER_DATA_TOO_LONG: 'Algún texto es demasiado largo',
  ER_TRUNCATED_WRONG_VALUE: 'Algún valor tiene un formato inválido',
  ER_WARN_DATA_OUT_OF_RANGE: 'Algún valor está fuera de rango',
  ER_BAD_NULL_ERROR: 'Falta un campo obligatorio',
  WARN_DATA_TRUNCATED: 'Algún valor no es válido para ese campo',
};

function notFoundHandler(req, res) {
  res.status(404).json({ success: false, error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Errores de negocio / validación
  if (err instanceof AppError) {
    // 401 y 403 usan "message" (igual que el ejemplo de login del PDF); el resto usa "error".
    const body = err.status === 401 || err.status === 403
      ? { success: false, message: err.message }
      : { success: false, error: err.message };
    if (err.data !== undefined) body.data = err.data;
    return res.status(err.status).json(body);
  }

  // JSON mal formado o body demasiado grande
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'JSON inválido en el cuerpo de la petición' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(400).json({ success: false, error: 'El cuerpo de la petición es demasiado grande (máximo 10 MB)' });
  }

  // Errores de MySQL
  if (err.code && MYSQL[err.code]) {
    return res.status(400).json({ success: false, error: MYSQL[err.code] });
  }

  // Cualquier otra cosa: no se filtran detalles internos al cliente
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ success: false, error: 'Error interno del servidor' });
}

module.exports = { notFoundHandler, errorHandler };
