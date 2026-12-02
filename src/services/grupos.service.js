const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = `
  SELECT g.id_grupo, g.id_carrera, g.id_semestre, g.nombre_grupo, g.turno, g.periodo, g.anio, g.activo,
         c.nombre_carrera, c.codigo_carrera, s.numero_semestre, s.nombre_semestre
    FROM Grupos g
    JOIN Carreras  c ON c.id_carrera  = g.id_carrera
    JOIN Semestres s ON s.id_semestre = g.id_semestre`;

const ORDEN = 'ORDER BY g.anio DESC, c.codigo_carrera, s.numero_semestre, g.nombre_grupo';

function listar({ id_carrera, id_semestre }) {
  const where = [];
  const params = [];
  if (id_carrera) { where.push('g.id_carrera = ?'); params.push(id_carrera); }
  if (id_semestre) { where.push('g.id_semestre = ?'); params.push(id_semestre); }
  return db.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ${ORDEN}`, params);
}

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE g.id_grupo = ?`, [id]);
  if (!row) throw notFound('Grupo no encontrado');
  return row;
}

async function validarSemestreDeCarrera(id_carrera, id_semestre) {
  const ok = await db.queryOne('SELECT 1 AS ok FROM Semestres WHERE id_semestre = ? AND id_carrera = ?', [id_semestre, id_carrera]);
  if (!ok) throw badRequest('El semestre no existe o no pertenece a la carrera indicada');
}

const dup = (e) => {
  if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe un grupo con esa carrera, semestre, nombre, periodo y año');
  throw e;
};

async function crear(d) {
  await validarSemestreDeCarrera(d.id_carrera, d.id_semestre);
  try {
    const [r] = await db.pool.execute(
      `INSERT INTO Grupos (id_carrera, id_semestre, nombre_grupo, turno, periodo, anio, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.id_carrera, d.id_semestre, d.nombre_grupo, d.turno, d.periodo, d.anio, d.activo],
    );
    return r.insertId;
  } catch (e) { return dup(e); }
}

async function actualizar(id, d) {
  const actual = await obtener(id);
  await validarSemestreDeCarrera(d.id_carrera, d.id_semestre);

  // Cambiar carrera/semestre de un grupo con alumnos dejaría a los alumnos incoherentes.
  if (actual.id_carrera !== d.id_carrera || actual.id_semestre !== d.id_semestre) {
    const al = await db.queryOne('SELECT COUNT(*) AS n FROM Alumnos WHERE id_grupo = ?', [id]);
    if (al.n) throw badRequest('No se puede cambiar la carrera o el semestre de un grupo que ya tiene alumnos');
  }
  try {
    await db.query(
      `UPDATE Grupos SET id_carrera = ?, id_semestre = ?, nombre_grupo = ?, turno = ?, periodo = ?, anio = ?, activo = ?
        WHERE id_grupo = ?`,
      [d.id_carrera, d.id_semestre, d.nombre_grupo, d.turno, d.periodo, d.anio, d.activo, id],
    );
  } catch (e) { dup(e); }
}

async function eliminar(id) {
  await obtener(id);
  const rel = await db.queryOne(
    `SELECT (SELECT COUNT(*) FROM Alumnos WHERE id_grupo = ?) AS alumnos,
            (SELECT COUNT(*) FROM Asignaciones WHERE id_grupo = ?) AS asignaciones`,
    [id, id],
  );
  if (rel.alumnos) throw badRequest('No se puede eliminar porque tiene alumnos asignados');
  if (rel.asignaciones) throw badRequest('No se puede eliminar porque tiene asignaciones de materias');
  await db.query('DELETE FROM Grupos WHERE id_grupo = ?', [id]);
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
