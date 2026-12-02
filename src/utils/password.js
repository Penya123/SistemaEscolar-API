const bcrypt = require('bcryptjs');

const esHash = (valor) => typeof valor === 'string' && /^\$2[aby]\$/.test(valor);

const hashear = (plano) => bcrypt.hash(plano, 10);

/**
 * Compara una contraseña con lo guardado en la BD.
 * El .sql inicial trae contraseñas en texto plano (admin123, luis123): se aceptan una vez
 * y devuelve `migrar: true` para que el login las reemplace por su hash bcrypt.
 */
async function verificar(plano, guardada) {
  if (esHash(guardada)) return { ok: await bcrypt.compare(plano, guardada), migrar: false };
  return { ok: plano === guardada, migrar: plano === guardada };
}

module.exports = { hashear, verificar, esHash };
