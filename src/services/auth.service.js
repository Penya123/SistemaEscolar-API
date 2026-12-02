const db = require('../config/db');
const { verificar, hashear } = require('../utils/password');

/** Devuelve el usuario (formato del PDF) si las credenciales son correctas; si no, null. */
async function autenticar(usuario, contrasena) {
  const row = await db.queryOne(
    `SELECT id_maestro, nombre_usuario, contrasena, tipo_usuario, nombre_completo
       FROM Maestros WHERE nombre_usuario = ? AND activo = 1`,
    [usuario],
  );
  if (!row) return null;

  const { ok, migrar } = await verificar(contrasena, row.contrasena);
  if (!ok) return null;

  if (migrar) {
    await db.query('UPDATE Maestros SET contrasena = ? WHERE id_maestro = ?', [await hashear(contrasena), row.id_maestro]);
  }
  return {
    id: row.id_maestro,
    nombre: row.nombre_completo,
    usuario: row.nombre_usuario,
    tipoUsuario: row.tipo_usuario,
  };
}

module.exports = { autenticar };
