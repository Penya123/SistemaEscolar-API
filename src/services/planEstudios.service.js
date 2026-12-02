const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = `
  SELECT p.id_plan, p.id_carrera, p.id_semestre, p.id_materia,
         c.nombre_carrera, s.numero_semestre, s.nombre_semestre,
         m.nombre_materia, m.codigo_materia, m.tipo_materia
    FROM PlanEstudios p
    JOIN Carreras  c ON c.id_carrera  = p.id_carrera
    JOIN Semestres s ON s.id_semestre = p.id_semestre
    JOIN Materias  m ON m.id_materia  = p.id_materia`;

const ORDEN = 'ORDER BY p.id_carrera, s.numero_semestre, m.nombre_materia';

async function listar(id_carrera) {
  if (id_carrera) return db.query(`${SELECT} WHERE p.id_carrera = ? ${ORDEN}`, [id_carrera]);
  return db.query(`${SELECT} ${ORDEN}`);
}

/** Materias de un semestre concreto (formato corto del PDF). */
function materiasDeSemestre(id_carrera, id_semestre) {
  return db.query(
    `SELECT m.id_materia, m.nombre_materia, m.codigo_materia, m.tipo_materia, p.id_plan
       FROM PlanEstudios p
       JOIN Materias m ON m.id_materia = p.id_materia
      WHERE p.id_carrera = ? AND p.id_semestre = ?
      ORDER BY m.nombre_materia`,
    [id_carrera, id_semestre],
  );
}

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE p.id_plan = ?`, [id]);
  if (!row) throw notFound('Registro del plan de estudios no encontrado');
  return row;
}

async function agregar({ id_carrera, id_semestre, id_materia }) {
  const sem = await db.queryOne('SELECT 1 AS ok FROM Semestres WHERE id_semestre = ? AND id_carrera = ?', [id_semestre, id_carrera]);
  if (!sem) throw badRequest('El semestre no existe o no pertenece a la carrera indicada');
  const mat = await db.queryOne('SELECT 1 AS ok FROM Materias WHERE id_materia = ? AND id_carrera = ?', [id_materia, id_carrera]);
  if (!mat) throw badRequest('La materia no existe o no pertenece a la carrera indicada');

  try {
    const [r] = await db.pool.execute(
      'INSERT INTO PlanEstudios (id_carrera, id_semestre, id_materia) VALUES (?, ?, ?)',
      [id_carrera, id_semestre, id_materia],
    );
    return r.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest('Esta materia ya está asignada a este semestre');
    throw e;
  }
}

/** No se puede quitar del plan una materia que ya se imparte a un grupo de ese semestre. */
async function eliminar(id) {
  const plan = await obtener(id);
  const uso = await db.queryOne(
    `SELECT COUNT(*) AS n FROM Asignaciones a
       JOIN Grupos g ON g.id_grupo = a.id_grupo
      WHERE a.id_materia = ? AND g.id_carrera = ? AND g.id_semestre = ?`,
    [plan.id_materia, plan.id_carrera, plan.id_semestre],
  );
  if (uso.n) throw badRequest('No se puede quitar la materia del plan porque tiene asignaciones en grupos de ese semestre');
  await db.query('DELETE FROM PlanEstudios WHERE id_plan = ?', [id]);
}

module.exports = { listar, materiasDeSemestre, obtener, agregar, eliminar };
