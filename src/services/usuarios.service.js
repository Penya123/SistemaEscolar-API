const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');
const { hashear } = require('../utils/password');

// Usuarios del sistema = admin y prefecto (los maestros van en /api/maestros).
const SELECT = `SELECT id_maestro AS id, nombre_completo AS nombreCompleto, nombre_usuario, tipo_usuario
                  FROM Maestros WHERE tipo_usuario IN ('admin', 'prefecto')`;

const listar = () => db.query(`${SELECT} ORDER BY tipo_usuario, nombre_completo`);

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} AND id_maestro = ?`, [id]);
  if (!row) throw notFound('Usuario no encontrado');
  return row;
}

const dupUsuario = (e) => {
  if (e.code === 'ER_DUP_ENTRY') throw badRequest('El nombre de usuario ya existe');
  throw e;
};

async function crear({ nombreCompleto, nombreUsuario, contrasena, tipoUsuario }) {
  try {
    const [r] = await db.pool.execute(
      'INSERT INTO Maestros (nombre_usuario, contrasena, tipo_usuario, nombre_completo, activo) VALUES (?, ?, ?, ?, 1)',
      [nombreUsuario, await hashear(contrasena), tipoUsuario, nombreCompleto],
    );
    return r.insertId;
  } catch (e) { return dupUsuario(e); }
}

/** Si no se manda contrasena, se conserva la actual. */
async function actualizar(id, { nombreCompleto, nombreUsuario, contrasena, tipoUsuario }, idSesion) {
  const actual = await obtener(id);

  // No dejar el sistema sin ningún administrador.
  if (actual.tipo_usuario === 'admin' && tipoUsuario !== 'admin') {
    const { n } = await db.queryOne("SELECT COUNT(*) AS n FROM Maestros WHERE tipo_usuario = 'admin' AND activo = 1");
    if (n <= 1) throw badRequest('No se puede quitar el rol al único administrador del sistema');
  }

  const sets = ['nombre_completo = ?', 'nombre_usuario = ?', 'tipo_usuario = ?'];
  const params = [nombreCompleto, nombreUsuario, tipoUsuario];
  if (contrasena) { sets.push('contrasena = ?'); params.push(await hashear(contrasena)); }
  params.push(id);
  try {
    await db.query(`UPDATE Maestros SET ${sets.join(', ')} WHERE id_maestro = ?`, params);
  } catch (e) { dupUsuario(e); }
  return id === idSesion;
}

async function eliminar(id, idSesion) {
  const u = await obtener(id);
  if (id === idSesion) throw badRequest('No puedes eliminar tu propio usuario');

  if (u.tipo_usuario === 'admin') {
    const { n } = await db.queryOne("SELECT COUNT(*) AS n FROM Maestros WHERE tipo_usuario = 'admin'");
    if (n <= 1) throw badRequest('No se puede eliminar al único administrador del sistema');
  }
  const rel = await db.queryOne(
    `SELECT (SELECT COUNT(*) FROM Asignaciones WHERE id_maestro = ?) AS asignaciones,
            (SELECT COUNT(*) FROM Atenciones_Alumnos WHERE id_prefecto = ?) AS atenciones`,
    [id, id],
  );
  if (rel.asignaciones) throw badRequest(`No se puede eliminar al usuario ${u.nombre_usuario} porque tiene asignaciones activas.`);
  if (rel.atenciones) throw badRequest(`No se puede eliminar al usuario ${u.nombre_usuario} porque tiene atenciones a alumnos registradas.`);

  await db.query('DELETE FROM Maestros WHERE id_maestro = ?', [id]);
  return { usuario_eliminado: { id: u.id, nombre: u.nombre_usuario, tipo: u.tipo_usuario } };
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
