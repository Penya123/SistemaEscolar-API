const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = `
  SELECT s.id_semestre, s.id_carrera, s.numero_semestre, s.nombre_semestre, c.nombre_carrera
    FROM Semestres s
    JOIN Carreras c ON c.id_carrera = s.id_carrera`;

const NOMBRES = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno',
  'Décimo', 'Décimo Primer', 'Décimo Segundo'];
const nombreAuto = (n) => `${NOMBRES[n - 1]} Semestre`;

async function asegurarCarrera(id_carrera) {
  const c = await db.queryOne('SELECT id_carrera FROM Carreras WHERE id_carrera = ?', [id_carrera]);
  if (!c) throw badRequest('La carrera indicada no existe');
}

async function listar(id_carrera) {
  if (id_carrera) return db.query(`${SELECT} WHERE s.id_carrera = ? ORDER BY s.numero_semestre`, [id_carrera]);
  return db.query(`${SELECT} ORDER BY s.id_carrera, s.numero_semestre`);
}

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE s.id_semestre = ?`, [id]);
  if (!row) throw notFound('Semestre no encontrado');
  return row;
}

async function crear({ id_carrera, numero_semestre, nombre_semestre }) {
  await asegurarCarrera(id_carrera);
  try {
    const [r] = await db.pool.execute(
      'INSERT INTO Semestres (id_carrera, numero_semestre, nombre_semestre) VALUES (?, ?, ?)',
      [id_carrera, numero_semestre, nombre_semestre],
    );
    return r.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe este semestre en la carrera seleccionada');
    throw e;
  }
}

/** Crea los semestres 1..cantidad que todavía no existan en la carrera. */
async function generar(id_carrera, cantidad) {
  await asegurarCarrera(id_carrera);
  const existentes = await db.query('SELECT numero_semestre FROM Semestres WHERE id_carrera = ?', [id_carrera]);
  const ya = new Set(existentes.map((r) => r.numero_semestre));

  let insertados = 0;
  let omitidos = 0;
  for (let n = 1; n <= cantidad; n += 1) {
    if (ya.has(n)) { omitidos += 1; continue; }
    await db.query('INSERT INTO Semestres (id_carrera, numero_semestre, nombre_semestre) VALUES (?, ?, ?)', [id_carrera, n, nombreAuto(n)]);
    insertados += 1;
  }
  return { insertados, existentes: omitidos, errores: null };
}

async function actualizar(id, { id_carrera, numero_semestre, nombre_semestre }) {
  await obtener(id);
  await asegurarCarrera(id_carrera);
  try {
    await db.query(
      'UPDATE Semestres SET id_carrera = ?, numero_semestre = ?, nombre_semestre = ? WHERE id_semestre = ?',
      [id_carrera, numero_semestre, nombre_semestre, id],
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe este semestre en la carrera seleccionada');
    throw e;
  }
}

/** La BD borraría en cascada el plan de estudios; se bloquea si hay grupos, alumnos o materias en el plan. */
async function eliminar(id) {
  await obtener(id);
  const rel = await db.queryOne(
    `SELECT (SELECT COUNT(*) FROM Grupos WHERE id_semestre = ?) AS grupos,
            (SELECT COUNT(*) FROM Alumnos WHERE id_semestre = ?) AS alumnos,
            (SELECT COUNT(*) FROM PlanEstudios WHERE id_semestre = ?) AS plan`,
    [id, id, id],
  );
  if (rel.grupos || rel.alumnos || rel.plan) throw badRequest('No se puede eliminar porque tiene registros relacionados');
  await db.query('DELETE FROM Semestres WHERE id_semestre = ?', [id]);
}

module.exports = { listar, obtener, crear, generar, actualizar, eliminar };
