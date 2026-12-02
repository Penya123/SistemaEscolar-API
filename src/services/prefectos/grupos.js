const db = require('../../config/db');
const { hoy, addDays, inicioSemana, pct } = require('../../utils/calendario');
const { clasesProgramadas, exigibles } = require('./clases');

/**
 * Resumen de asistencia por grupo activo en [desde, hasta].
 * Solo devuelve grupos con al menos un registro en el rango.
 */
async function statsGrupos({ desde, hasta, id_carrera }) {
  const params = [desde, hasta];
  let filtro = '';
  if (id_carrera) { filtro = 'AND g.id_carrera = ?'; params.push(id_carrera); }

  const filas = await db.query(
    `SELECT g.id_grupo, g.nombre_grupo, g.turno, c.codigo_carrera, c.nombre_carrera, s.numero_semestre,
            (SELECT COUNT(*) FROM Alumnos al WHERE al.id_grupo = g.id_grupo AND al.activo = 1) AS total_alumnos,
            COALESCE(SUM(st.estado = 'asistencia'), 0)   AS presentes,
            COALESCE(SUM(st.estado = 'falta'), 0)        AS faltas,
            COALESCE(SUM(st.estado = 'justificante'), 0) AS justificantes,
            COUNT(st.id_asistencia)                      AS total_registros
       FROM Grupos g
       JOIN Carreras  c ON c.id_carrera  = g.id_carrera
       JOIN Semestres s ON s.id_semestre = g.id_semestre
       LEFT JOIN Asignaciones a  ON a.id_grupo = g.id_grupo
       LEFT JOIN Asistencias  st ON st.id_asignacion = a.id_asignacion AND st.fecha BETWEEN ? AND ?
      WHERE g.activo = 1 ${filtro}
      GROUP BY g.id_grupo, g.nombre_grupo, g.turno, c.codigo_carrera, c.nombre_carrera, s.numero_semestre
     HAVING COUNT(st.id_asistencia) > 0`,
    params,
  );

  return filas.map((f) => {
    const presentes = Number(f.presentes);
    const total = Number(f.total_registros);
    return {
      id_grupo: f.id_grupo,
      nombre_grupo: f.nombre_grupo,
      turno: f.turno,
      codigo_carrera: f.codigo_carrera,
      nombre_carrera: f.nombre_carrera,
      numero_semestre: f.numero_semestre,
      grupo_completo: `${f.numero_semestre}${f.nombre_grupo} ${f.codigo_carrera}`,
      total_alumnos: Number(f.total_alumnos),
      presentes,
      faltas: Number(f.faltas),
      total_registros: total,
      ratio: total ? presentes / total : 0, // sin redondear, para ordenar y comparar con 90% / 70%
    };
  });
}

const porMejor = (a, b) => b.ratio - a.ratio || b.total_registros - a.total_registros || a.grupo_completo.localeCompare(b.grupo_completo, 'es');
const porPeor = (a, b) => a.ratio - b.ratio || b.total_registros - a.total_registros || a.grupo_completo.localeCompare(b.grupo_completo, 'es');

const formatoRanking = (g) => ({
  id_grupo: g.id_grupo,
  nombre_grupo: g.nombre_grupo,
  codigo_carrera: g.codigo_carrera,
  numero_semestre: g.numero_semestre,
  grupo_completo: g.grupo_completo,
  total_asistencias: g.presentes,
  total_registros: g.total_registros,
  porcentaje_asistencia: pct(g.presentes, g.total_registros, 1),
});

/** Mejores y peores `limite` grupos del periodo (últimos `periodo` días). */
async function ranking({ limite, periodo, id_carrera, hasta = hoy() }) {
  const grupos = await statsGrupos({ desde: addDays(hasta, -periodo), hasta, id_carrera });
  return {
    mejores: [...grupos].sort(porMejor).slice(0, limite).map(formatoRanking),
    peores: [...grupos].sort(porPeor).slice(0, limite).map(formatoRanking),
  };
}

const formatoDetallado = (g) => ({
  id_grupo: g.id_grupo,
  grupo_completo: `${g.numero_semestre}${g.nombre_grupo} - ${g.nombre_carrera}`,
  nombre_grupo: `${g.numero_semestre}${g.nombre_grupo}`,
  codigo_carrera: g.codigo_carrera,
  turno: g.turno,
  total_alumnos: g.total_alumnos,
  presentes: g.presentes,
  faltas: g.faltas,
  total_registros: g.total_registros,
  porcentaje_asistencia: pct(g.presentes, g.total_registros, 2),
});

/** Grupos con asistencia ≥ 90% en el periodo. */
async function excelentes(periodo) {
  const hasta = hoy();
  const grupos = await statsGrupos({ desde: addDays(hasta, -periodo), hasta });
  return grupos.filter((g) => g.ratio >= 0.9).sort(porMejor).map(formatoDetallado);
}

/** Grupos con asistencia < 70% en el periodo. */
async function criticos(periodo) {
  const hasta = hoy();
  const grupos = await statsGrupos({ desde: addDays(hasta, -periodo), hasta });
  return grupos.filter((g) => g.ratio < 0.7).sort(porPeor).map(formatoDetallado);
}

/** Asistencia por día en los últimos `dias` días (incluyendo `hasta`). Solo días con registros. */
async function tendencia({ dias, hasta = hoy(), id_carrera }) {
  const desde = addDays(hasta, -(dias - 1));
  const params = [desde, hasta];
  let joins = '';
  if (id_carrera) {
    joins = 'JOIN Asignaciones a ON a.id_asignacion = st.id_asignacion JOIN Grupos g ON g.id_grupo = a.id_grupo AND g.id_carrera = ?';
    params.unshift(id_carrera);
  }
  const filas = await db.query(
    `SELECT st.fecha, SUM(st.estado = 'asistencia') AS presentes, COUNT(*) AS total_registros
       FROM Asistencias st ${joins}
      WHERE st.fecha BETWEEN ? AND ?
      GROUP BY st.fecha ORDER BY st.fecha`,
    params,
  );
  return filas.map((f) => ({
    fecha: f.fecha,
    presentes: Number(f.presentes),
    total_registros: Number(f.total_registros),
    porcentaje: pct(Number(f.presentes), Number(f.total_registros), 1),
  }));
}

/**
 * Alertas del día `fecha`:
 *  - alumnos_problemas: alumnos con ≥ 5 faltas en la semana (lunes a `fecha`)
 *  - maestros_sin_registro: maestros con alguna clase ya terminada sin asistencia capturada ese día
 *  - grupos_perfectos: grupos con 100% de asistencia ese día
 */
async function alertas({ fecha = hoy(), id_carrera }) {
  const params = [inicioSemana(fecha), fecha];
  let filtro = '';
  if (id_carrera) { filtro = 'AND al.id_carrera = ?'; params.push(id_carrera); }
  const { n } = await db.queryOne(
    `SELECT COUNT(*) AS n FROM (
        SELECT st.id_alumno
          FROM Asistencias st JOIN Alumnos al ON al.id_alumno = st.id_alumno
         WHERE st.estado = 'falta' AND st.fecha BETWEEN ? AND ? AND al.activo = 1 ${filtro}
         GROUP BY st.id_alumno HAVING COUNT(*) >= 5) t`,
    params,
  );

  const clases = await clasesProgramadas({ desde: fecha, hasta: fecha, id_carrera });
  const sinRegistro = new Set(
    exigibles(clases).filter((c) => !c.registro).map((c) => c.id_maestro),
  );

  const grupos = await statsGrupos({ desde: fecha, hasta: fecha, id_carrera });
  const perfectos = grupos.filter((g) => g.presentes === g.total_registros).length;

  return { alumnos_problemas: Number(n), maestros_sin_registro: sinRegistro.size, grupos_perfectos: perfectos };
}

module.exports = { statsGrupos, ranking, excelentes, criticos, tendencia, alertas };
