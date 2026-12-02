// Formatos de respuesta del PDF:
//   GET           -> el objeto o arreglo directamente
//   POST/PUT/DEL  -> { success: true, message, data? }
//   Error         -> { success: false, error }   (login/sesión usan "message")

/** Respuesta de lectura (GET): devuelve los datos tal cual. */
const send = (res, data, status = 200) => res.status(status).json(data);

/** Respuesta de escritura exitosa: { success, message, data? }. */
const success = (res, message, data, status = 200) => {
  const body = { success: true, message };
  if (data !== undefined) body.data = data;
  return res.status(status).json(body);
};

const created = (res, message, data) => success(res, message, data, 201);

module.exports = { send, success, created };
