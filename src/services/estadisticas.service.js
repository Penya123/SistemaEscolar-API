const db = require('../config/db');
const { notFound } = require('../utils/errors');
const { pct } = require('../utils/calendario');

/** Asistencias, faltas y justificantes de cada alumno activo del grupo (opcionalmente en un rango de fechas). */
async function porGrupo(id_grupo, fecha_inicio, fecha_fin) {
  const g = await db.queryOne('SELECT 1 AS ok FROM Grupos WHERE id_grupo = ?', [id_grupo]);
  if (!g) throw notFound('Grupo no encontrado');

  const params = [];
  let rango = '';
  if (fecha_inicio) { rango += ' AND s.fecha >= ?'; params.push(fecha_inicio); }
  if (fecha_fin) { rango += ' AND s.fecha <= ?'; params.push(fecha_fin); }
  params.push(id_grupo);

  const filas = await db.query(
    `SELECT al.id_alumno, al.matricula,
            CONCAT_WS(' ', al.apellido_paterno, al.apellido_materno, al.nombre_alumno) AS nombre,
            COALESCE(SUM(s.estado = 'asistencia'), 0)   AS asistencias,
            COALESCE(SUM(s.estado = 'falta'), 0)        AS faltas,
            COALESCE(SUM(s.estado = 'justificante'), 0) AS justificantes,
            COUNT(s.id_asistencia)                      AS total_clases
       FROM Alumnos al
       LEFT JOIN Asistencias s ON s.id_alumno = al.id_alumno ${rango}
      WHERE al.id_grupo = ? AND al.activo = 1
      GROUP BY al.id_alumno, al.matricula, al.apellido_paterno, al.apellido_materno, al.nombre_alumno
      ORDER BY al.apellido_paterno, al.apellido_materno, al.nombre_alumno`,
    params,
  );

  return filas.map((f) => ({
    id_alumno: f.id_alumno,
    matricula: f.matricula,
    nombre: f.nombre,
    asistencias: Number(f.asistencias),
    faltas: Number(f.faltas),
    justificantes: Number(f.justificantes),
    total_clases: Number(f.total_clases),
    porcentaje: pct(Number(f.asistencias), Number(f.total_clases), 2),
  }));
}

module.exports = { porGrupo };
