const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');
const { hashear } = require('../utils/password');

// /api/maestros solo maneja usuarios de tipo "maestro" (admin y prefecto van en /api/usuarios).
const COLS = 'id_maestro, nombre_usuario, tipo_usuario, nombre_completo, apellido_paterno, apellido_materno, activo';

const listar = () => db.query(`SELECT ${COLS} FROM Maestros WHERE tipo_usuario = 'maestro' ORDER BY nombre_completo`);

async function obtener(id) {
  const row = await db.queryOne(`SELECT ${COLS} FROM Maestros WHERE id_maestro = ? AND tipo_usuario = 'maestro'`, [id]);
  if (!row) throw notFound('Maestro no encontrado');
  return row;
}

/** Incluye la contraseña tal como está guardada (hash bcrypt). Solo para administradores. */
async function obtenerCompleto(id) {
  const row = await db.queryOne(
    `SELECT id_maestro, nombre_usuario, contrasena, tipo_usuario, nombre_completo, apellido_paterno, apellido_materno, activo
       FROM Maestros WHERE id_maestro = ? AND tipo_usuario = 'maestro'`,
    [id],
  );
  if (!row) throw notFound('Maestro no encontrado');
  return row;
}

const dupUsuario = (e) => {
  if (e.code === 'ER_DUP_ENTRY') throw badRequest('El nombre de usuario ya existe');
  throw e;
};

async function crear(d) {
  try {
    const [r] = await db.pool.execute(
      `INSERT INTO Maestros (nombre_usuario, contrasena, tipo_usuario, nombre_completo, apellido_paterno, apellido_materno, activo)
       VALUES (?, ?, 'maestro', ?, ?, ?, 1)`,
      [d.nombre_usuario, await hashear(d.contrasena), d.nombre_completo, d.apellido_paterno, d.apellido_materno],
    );
    return r.insertId;
  } catch (e) { return dupUsuario(e); }
}

/** Si no se manda contrasena, se conserva la actual. */
async function actualizar(id, d) {
  await obtener(id);
  const sets = ['nombre_usuario = ?', 'nombre_completo = ?', 'apellido_paterno = ?', 'apellido_materno = ?'];
  const params = [d.nombre_usuario, d.nombre_completo, d.apellido_paterno, d.apellido_materno];
  if (d.contrasena) { sets.push('contrasena = ?'); params.push(await hashear(d.contrasena)); }
  if (d.activo !== undefined) { sets.push('activo = ?'); params.push(d.activo); }
  params.push(id);
  try {
    await db.query(`UPDATE Maestros SET ${sets.join(', ')} WHERE id_maestro = ?`, params);
  } catch (e) { dupUsuario(e); }
}

async function eliminar(id) {
  await obtener(id);
  const a = await db.queryOne('SELECT COUNT(*) AS n FROM Asignaciones WHERE id_maestro = ?', [id]);
  if (a.n) throw badRequest('No se puede eliminar este maestro porque tiene asignaciones de materias');
  await db.query('DELETE FROM Maestros WHERE id_maestro = ?', [id]);
}

module.exports = { listar, obtener, obtenerCompleto, crear, actualizar, eliminar };
