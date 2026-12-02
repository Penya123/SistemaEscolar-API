const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const COLS = 'h.id_horario, h.dia_semana, h.bloque, h.hora_inicio, h.hora_fin';
const ORDEN = "ORDER BY FIELD(h.dia_semana, 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'), h.bloque";

const listar = () => db.query(`SELECT ${COLS} FROM Horarios h ${ORDEN}`);

async function obtener(id) {
  const row = await db.queryOne(`SELECT ${COLS} FROM Horarios h WHERE h.id_horario = ?`, [id]);
  if (!row) throw notFound('Horario no encontrado');
  return row;
}

/** Horarios que ni el grupo ni el maestro tienen ocupados. */
async function disponibles(id_grupo, id_maestro) {
  const g = await db.queryOne('SELECT 1 AS ok FROM Grupos WHERE id_grupo = ?', [id_grupo]);
  if (!g) throw badRequest('El grupo no existe');
  const m = await db.queryOne('SELECT 1 AS ok FROM Maestros WHERE id_maestro = ?', [id_maestro]);
  if (!m) throw badRequest('El maestro no existe');

  return db.query(
    `SELECT ${COLS} FROM Horarios h
      WHERE h.id_horario NOT IN (
              SELECT id_horario FROM Asignaciones WHERE id_grupo = ? OR id_maestro = ?)
      ${ORDEN}`,
    [id_grupo, id_maestro],
  );
}

module.exports = { listar, obtener, disponibles };
