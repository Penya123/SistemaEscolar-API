const db = require('../../config/db');
const { badRequest, notFound } = require('../../utils/errors');
const { hoy, addDays, pct } = require('../../utils/calendario');
const alumnosService = require('../alumnos.service');

/** Alumnos con al menos `minimo_faltas` faltas en los últimos `periodo` días. */
async function problematicos({ id_carrera, id_semestre, id_grupo, periodo, minimo_faltas }) {
  const hasta = hoy();
  const params = [addDays(hasta, -periodo), hasta];
  const where = ['al.activo = 1'];
  if (id_carrera) { where.push('al.id_carrera = ?'); params.push(id_carrera); }
  if (id_semestre) { where.push('al.id_semestre = ?'); params.push(id_semestre); }
  if (id_grupo) { where.push('al.id_grupo = ?'); params.push(id_grupo); }
  params.push(minimo_faltas);

  const filas = await db.query(
    `SELECT al.id_alumno, al.matricula,
            CONCAT_WS(' ', al.apellido_paterno, al.apellido_materno, al.nombre_alumno) AS nombre_completo,
            g.nombre_grupo, s.numero_semestre, c.codigo_carrera,
            COALESCE(SUM(st.estado = 'asistencia'), 0)   AS total_asistencias,
            COALESCE(SUM(st.estado = 'falta'), 0)        AS total_faltas,
            COALESCE(SUM(st.estado = 'justificante'), 0) AS total_justificantes,
            COUNT(st.id_asistencia)                      AS total_clases
       FROM Alumnos al
       JOIN Grupos    g ON g.id_grupo    = al.id_grupo
       JOIN Semestres s ON s.id_semestre = al.id_semestre
       JOIN Carreras  c ON c.id_carrera  = al.id_carrera
       LEFT JOIN Asistencias st ON st.id_alumno = al.id_alumno AND st.fecha BETWEEN ? AND ?
      WHERE ${where.join(' AND ')}
      GROUP BY al.id_alumno, al.matricula, al.apellido_paterno, al.apellido_materno, al.nombre_alumno,
               g.nombre_grupo, s.numero_semestre, c.codigo_carrera
     HAVING COUNT(st.id_asistencia) > 0 AND COALESCE(SUM(st.estado = 'falta'), 0) >= ?`,
    params,
  );

  return filas
    .map((f) => ({
      id_alumno: f.id_alumno,
      matricula: f.matricula,
      nombre_completo: f.nombre_completo,
      nombre_grupo: f.nombre_grupo,
      numero_semestre: f.numero_semestre,
      codigo_carrera: f.codigo_carrera,
      total_asistencias: Number(f.total_asistencias),
      total_faltas: Number(f.total_faltas),
      total_justificantes: Number(f.total_justificantes),
      total_clases: Number(f.total_clases),
      porcentaje_asistencia: pct(Number(f.total_asistencias), Number(f.total_clases), 1),
    }))
    // menor porcentaje primero, luego más faltas, luego alfabético
    .sort((a, b) => a.porcentaje_asistencia - b.porcentaje_asistencia
      || b.total_faltas - a.total_faltas
      || a.nombre_completo.localeCompare(b.nombre_completo, 'es'));
}

/** Ficha completa de un alumno: datos, estadísticas globales, por materia e historial del periodo. */
async function detalle(id_alumno, periodo) {
  const alumno = await alumnosService.obtener(id_alumno); // 404 si no existe
  const hasta = hoy();
  const desde = addDays(hasta, -periodo);

  const global = await db.queryOne(
    `SELECT COALESCE(SUM(estado = 'asistencia'), 0) AS a, COALESCE(SUM(estado = 'falta'), 0) AS f,
            COALESCE(SUM(estado = 'justificante'), 0) AS j, COUNT(*) AS t
       FROM Asistencias WHERE id_alumno = ? AND fecha BETWEEN ? AND ?`,
    [id_alumno, desde, hasta],
  );

  const porMateria = await db.query(
    `SELECT mat.nombre_materia,
            SUM(st.estado = 'asistencia') AS asistencias, SUM(st.estado = 'falta') AS faltas,
            SUM(st.estado = 'justificante') AS justificantes, COUNT(*) AS total
       FROM Asistencias st
       JOIN Asignaciones a ON a.id_asignacion = st.id_asignacion
       JOIN Materias mat   ON mat.id_materia  = a.id_materia
      WHERE st.id_alumno = ? AND st.fecha BETWEEN ? AND ?
      GROUP BY mat.id_materia, mat.nombre_materia
      ORDER BY mat.nombre_materia`,
    [id_alumno, desde, hasta],
  );

  const historial = await db.query(
    `SELECT st.fecha, mat.nombre_materia, st.estado, st.observaciones, m.nombre_completo AS nombre_maestro
       FROM Asistencias st
       JOIN Asignaciones a ON a.id_asignacion = st.id_asignacion
       JOIN Materias mat   ON mat.id_materia  = a.id_materia
       JOIN Maestros m     ON m.id_maestro    = a.id_maestro
      WHERE st.id_alumno = ? AND st.fecha BETWEEN ? AND ?
      ORDER BY st.fecha DESC, st.hora_registro DESC
      LIMIT 200`,
    [id_alumno, desde, hasta],
  );

  return {
    alumno,
    estadisticas: {
      total_asistencias: Number(global.a),
      total_faltas: Number(global.f),
      total_justificantes: Number(global.j),
      total_clases: Number(global.t),
      porcentaje_global: pct(Number(global.a), Number(global.t), 1),
    },
    por_materia: porMateria.map((m) => ({
      nombre_materia: m.nombre_materia,
      asistencias: Number(m.asistencias),
      faltas: Number(m.faltas),
      justificantes: Number(m.justificantes),
      porcentaje: pct(Number(m.asistencias), Number(m.total), 1),
    })),
    historial,
  };
}

// ---------- Atenciones ----------

async function asegurarAlumno(id_alumno) {
  const a = await db.queryOne('SELECT 1 AS ok FROM Alumnos WHERE id_alumno = ?', [id_alumno]);
  if (!a) throw notFound('Alumno no encontrado');
}

/** El prefecto sale de la sesión; la fecha y hora la pone la BD. */
async function registrarAtencion({ id_alumno, notas, id_prefecto }) {
  const a = await db.queryOne('SELECT 1 AS ok FROM Alumnos WHERE id_alumno = ?', [id_alumno]);
  if (!a) throw badRequest('El alumno no existe');
  await db.query('INSERT INTO Atenciones_Alumnos (id_alumno, id_prefecto, notas) VALUES (?, ?, ?)', [id_alumno, id_prefecto, notas]);
}

const ULTIMA = `
  SELECT t.id_atencion, t.id_alumno, t.id_prefecto, t.fecha_atencion, t.notas, m.nombre_completo AS nombre_prefecto
    FROM Atenciones_Alumnos t
    JOIN Maestros m ON m.id_maestro = t.id_prefecto
   WHERE t.id_alumno = ?
   ORDER BY t.fecha_atencion DESC, t.id_atencion DESC
   LIMIT 1`;

/** ¿Ya fue atendido? Devuelve la atención más reciente. */
async function verificarAtencion(id_alumno) {
  await asegurarAlumno(id_alumno);
  const atencion = await db.queryOne(ULTIMA, [id_alumno]);
  return { atendido: Boolean(atencion), atencion: atencion || null };
}

/** Alumnos atendidos en los últimos `dias` días (una fila por alumno, con su atención más reciente). */
function alumnosAtendidos(dias) {
  return db.query(
    `SELECT t.id_alumno, t.fecha_atencion, m.nombre_completo AS nombre_prefecto
       FROM Atenciones_Alumnos t
       JOIN Maestros m ON m.id_maestro = t.id_prefecto
      WHERE t.fecha_atencion >= ?
        AND t.id_atencion = (SELECT t2.id_atencion FROM Atenciones_Alumnos t2
                              WHERE t2.id_alumno = t.id_alumno
                              ORDER BY t2.fecha_atencion DESC, t2.id_atencion DESC LIMIT 1)
      ORDER BY t.fecha_atencion DESC`,
    [addDays(hoy(), -dias)],
  );
}

/** Revierte la atención más reciente del alumno. */
async function eliminarAtencion(id_alumno) {
  await asegurarAlumno(id_alumno);
  const ultima = await db.queryOne(ULTIMA, [id_alumno]);
  if (!ultima) throw notFound('El alumno no tiene atenciones registradas');
  await db.query('DELETE FROM Atenciones_Alumnos WHERE id_atencion = ?', [ultima.id_atencion]);
}

module.exports = { problematicos, detalle, registrarAtencion, verificarAtencion, alumnosAtendidos, eliminarAtencion };
