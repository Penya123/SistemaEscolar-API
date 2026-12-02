const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = `
  SELECT a.id_asignacion, a.id_maestro, m.nombre_completo AS nombre_maestro,
         a.id_materia, mat.nombre_materia, mat.codigo_materia,
         a.id_grupo, g.nombre_grupo, g.id_semestre, s.numero_semestre, s.nombre_semestre,
         g.id_carrera, c.nombre_carrera,
         a.id_horario, h.dia_semana, h.hora_inicio, h.hora_fin
    FROM Asignaciones a
    JOIN Maestros  m   ON m.id_maestro  = a.id_maestro
    JOIN Materias  mat ON mat.id_materia = a.id_materia
    JOIN Grupos    g   ON g.id_grupo    = a.id_grupo
    JOIN Semestres s   ON s.id_semestre = g.id_semestre
    JOIN Carreras  c   ON c.id_carrera  = g.id_carrera
    JOIN Horarios  h   ON h.id_horario  = a.id_horario`;

const ORDEN = "ORDER BY FIELD(h.dia_semana, 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'), h.bloque";

function listar({ id_maestro, id_grupo, id_carrera }) {
  const where = [];
  const params = [];
  if (id_maestro) { where.push('a.id_maestro = ?'); params.push(id_maestro); }
  if (id_grupo) { where.push('a.id_grupo = ?'); params.push(id_grupo); }
  if (id_carrera) { where.push('g.id_carrera = ?'); params.push(id_carrera); }
  return db.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ${ORDEN}`, params);
}

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE a.id_asignacion = ?`, [id]);
  if (!row) throw notFound('Asignación no encontrada');
  return row;
}

const OCUPADO = 'El horario está ocupado por el grupo o el maestro';

/** Reglas: existencia de cada ID, materia dentro del plan del semestre del grupo y horario libre. */
async function validar(d, idActual = null) {
  const g = await db.queryOne('SELECT id_carrera, id_semestre FROM Grupos WHERE id_grupo = ?', [d.id_grupo]);
  if (!g) throw badRequest('El grupo no existe');

  const mat = await db.queryOne('SELECT 1 AS ok FROM Materias WHERE id_materia = ?', [d.id_materia]);
  if (!mat) throw badRequest('La materia no existe');
  const enPlan = await db.queryOne(
    'SELECT 1 AS ok FROM PlanEstudios WHERE id_carrera = ? AND id_semestre = ? AND id_materia = ?',
    [g.id_carrera, g.id_semestre, d.id_materia],
  );
  if (!enPlan) throw badRequest('La materia no pertenece al plan de estudios del semestre de este grupo');

  const mae = await db.queryOne("SELECT 1 AS ok FROM Maestros WHERE id_maestro = ? AND tipo_usuario = 'maestro' AND activo = 1", [d.id_maestro]);
  if (!mae) throw badRequest('El maestro no existe o no está activo');

  const hor = await db.queryOne('SELECT 1 AS ok FROM Horarios WHERE id_horario = ?', [d.id_horario]);
  if (!hor) throw badRequest('El horario no existe');

  const ocupado = await db.queryOne(
    `SELECT 1 AS ok FROM Asignaciones
      WHERE id_horario = ? AND (id_grupo = ? OR id_maestro = ?) AND id_asignacion <> ?`,
    [d.id_horario, d.id_grupo, d.id_maestro, idActual ?? 0],
  );
  if (ocupado) throw badRequest(OCUPADO);
}

async function crear(d) {
  await validar(d);
  try {
    const [r] = await db.pool.execute(
      'INSERT INTO Asignaciones (id_grupo, id_materia, id_maestro, id_horario) VALUES (?, ?, ?, ?)',
      [d.id_grupo, d.id_materia, d.id_maestro, d.id_horario],
    );
    return r.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest(OCUPADO); // carrera entre dos peticiones simultáneas
    throw e;
  }
}

/** PUT parcial: lo que no venga se conserva. */
async function actualizar(id, cambios) {
  const actual = await obtener(id);
  const d = {
    id_grupo: cambios.id_grupo ?? actual.id_grupo,
    id_materia: cambios.id_materia ?? actual.id_materia,
    id_maestro: cambios.id_maestro ?? actual.id_maestro,
    id_horario: cambios.id_horario ?? actual.id_horario,
  };
  if (d.id_grupo !== actual.id_grupo) {
    const { n } = await db.queryOne('SELECT COUNT(*) AS n FROM Asistencias WHERE id_asignacion = ?', [id]);
    if (n) throw badRequest('No se puede cambiar el grupo de una asignación que ya tiene asistencias registradas');
  }
  await validar(d, id);
  try {
    await db.query(
      'UPDATE Asignaciones SET id_grupo = ?, id_materia = ?, id_maestro = ?, id_horario = ? WHERE id_asignacion = ?',
      [d.id_grupo, d.id_materia, d.id_maestro, d.id_horario, id],
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest(OCUPADO);
    throw e;
  }
}

/** Las asistencias se borrarían en cascada, así que sin ?forzar=true se bloquea si existen. */
async function eliminar(id, forzar) {
  await obtener(id);
  const { n } = await db.queryOne('SELECT COUNT(*) AS n FROM Asistencias WHERE id_asignacion = ?', [id]);
  if (n > 0 && !forzar) {
    throw badRequest(`No se puede eliminar porque tiene ${n} registros de asistencia (usa ?forzar=true para eliminarlos también)`, {
      tieneAsistencias: true,
      totalAsistencias: n,
    });
  }
  await db.query('DELETE FROM Asignaciones WHERE id_asignacion = ?', [id]);
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
