const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const COLS = 'm.id_materia, m.id_carrera, m.nombre_materia, m.codigo_materia, m.tipo_materia';

async function listar(id_carrera) {
  if (id_carrera) {
    return db.query(`SELECT ${COLS} FROM Materias m WHERE m.id_carrera = ? ORDER BY m.nombre_materia`, [id_carrera]);
  }
  return db.query(`SELECT ${COLS} FROM Materias m ORDER BY m.nombre_materia`);
}

/** Incluye id_semestre: el semestre del plan de estudios en el que está la materia. */
async function obtener(id) {
  const row = await db.queryOne(
    `SELECT ${COLS},
            (SELECT p.id_semestre FROM PlanEstudios p
               WHERE p.id_materia = m.id_materia AND p.id_carrera = m.id_carrera
               ORDER BY p.id_plan LIMIT 1) AS id_semestre
       FROM Materias m WHERE m.id_materia = ?`,
    [id],
  );
  if (!row) throw notFound('Materia no encontrada');
  return row;
}

async function validarSemestreDeCarrera(conn, id_carrera, id_semestre) {
  const [carrera] = await conn.execute('SELECT id_carrera FROM Carreras WHERE id_carrera = ?', [id_carrera]);
  if (!carrera.length) throw badRequest('La carrera indicada no existe');
  const [sem] = await conn.execute('SELECT id_semestre FROM Semestres WHERE id_semestre = ? AND id_carrera = ?', [id_semestre, id_carrera]);
  if (!sem.length) throw badRequest('El semestre no existe o no pertenece a la carrera indicada');
}

const dupCodigo = (e) => {
  if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe una materia con ese código');
  throw e;
};

/** Crea la materia y la agrega al plan de estudios en una sola transacción. */
async function crear({ id_carrera, id_semestre, nombre_materia, codigo_materia, tipo_materia }) {
  return db.transaction(async (conn) => {
    await validarSemestreDeCarrera(conn, id_carrera, id_semestre);
    let id;
    try {
      const [r] = await conn.execute(
        'INSERT INTO Materias (id_carrera, nombre_materia, codigo_materia, tipo_materia) VALUES (?, ?, ?, ?)',
        [id_carrera, nombre_materia, codigo_materia, tipo_materia],
      );
      id = r.insertId;
    } catch (e) { dupCodigo(e); }
    await conn.execute('INSERT INTO PlanEstudios (id_carrera, id_semestre, id_materia) VALUES (?, ?, ?)', [id_carrera, id_semestre, id]);
    return id;
  });
}

/** Si cambia el semestre (o la carrera), el plan de estudios se actualiza solo. */
async function actualizar(id, { id_carrera, id_semestre, nombre_materia, codigo_materia, tipo_materia }) {
  const actual = await obtener(id);
  if (id_carrera !== actual.id_carrera && !id_semestre) {
    throw badRequest('Al cambiar la carrera de la materia debes indicar también id_semestre');
  }
  if (id_carrera !== actual.id_carrera) {
    const asig = await db.queryOne('SELECT COUNT(*) AS n FROM Asignaciones WHERE id_materia = ?', [id]);
    if (asig.n) throw badRequest('No se puede cambiar de carrera una materia que tiene asignaciones');
  }

  await db.transaction(async (conn) => {
    if (id_semestre) await validarSemestreDeCarrera(conn, id_carrera, id_semestre);
    try {
      await conn.execute(
        'UPDATE Materias SET id_carrera = ?, nombre_materia = ?, codigo_materia = ?, tipo_materia = ? WHERE id_materia = ?',
        [id_carrera, nombre_materia, codigo_materia, tipo_materia, id],
      );
    } catch (e) { dupCodigo(e); }

    if (id_semestre) {
      await conn.execute('DELETE FROM PlanEstudios WHERE id_materia = ? AND NOT (id_carrera = ? AND id_semestre = ?)', [id, id_carrera, id_semestre]);
      await conn.execute('INSERT IGNORE INTO PlanEstudios (id_carrera, id_semestre, id_materia) VALUES (?, ?, ?)', [id_carrera, id_semestre, id]);
    }
  });
}

async function eliminar(id) {
  await obtener(id);
  const a = await db.queryOne('SELECT COUNT(*) AS n FROM Asignaciones WHERE id_materia = ?', [id]);
  if (a.n) {
    throw badRequest('No se puede eliminar la materia porque tiene asignaciones activas (maestros asignados a grupos)');
  }
  await db.query('DELETE FROM Materias WHERE id_materia = ?', [id]); // el plan se borra en cascada
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
