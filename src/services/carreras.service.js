const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = 'SELECT id_carrera, nombre_carrera, codigo_carrera FROM Carreras';

const listar = () => db.query(`${SELECT} ORDER BY nombre_carrera`);

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE id_carrera = ?`, [id]);
  if (!row) throw notFound('Carrera no encontrada');
  return row;
}

async function crear({ nombre_carrera, codigo_carrera }) {
  try {
    const [r] = await db.pool.execute(
      'INSERT INTO Carreras (nombre_carrera, codigo_carrera) VALUES (?, ?)',
      [nombre_carrera, codigo_carrera],
    );
    return r.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe una carrera con ese código');
    throw e;
  }
}

async function actualizar(id, { nombre_carrera, codigo_carrera }) {
  await obtener(id);
  try {
    await db.query('UPDATE Carreras SET nombre_carrera = ?, codigo_carrera = ? WHERE id_carrera = ?', [nombre_carrera, codigo_carrera, id]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe una carrera con ese código');
    throw e;
  }
}

/** La BD borraría en cascada semestres, materias y grupos; aquí se bloquea para no perder datos por accidente. */
async function eliminar(id) {
  await obtener(id);
  const rel = await db.queryOne(
    `SELECT (SELECT COUNT(*) FROM Semestres WHERE id_carrera = ?) AS semestres,
            (SELECT COUNT(*) FROM Materias  WHERE id_carrera = ?) AS materias,
            (SELECT COUNT(*) FROM Grupos    WHERE id_carrera = ?) AS grupos,
            (SELECT COUNT(*) FROM Alumnos   WHERE id_carrera = ?) AS alumnos`,
    [id, id, id, id],
  );
  if (rel.semestres || rel.materias || rel.grupos || rel.alumnos) {
    throw badRequest('No se puede eliminar porque tiene registros relacionados');
  }
  await db.query('DELETE FROM Carreras WHERE id_carrera = ?', [id]);
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
