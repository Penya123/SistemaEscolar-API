const db = require('../../config/db');
const { hoy, addDays, pct } = require('../../utils/calendario');
const gruposSvc = require('./grupos');

const texto = (parte, total) => (total ? (parte * 100 / total).toFixed(1) : '0.0');

/** Panel principal: métricas del día, tendencia de 7 días, ranking, alertas y resumen de grupos. */
async function dashboard({ fecha = hoy(), id_carrera }) {
  // Métricas del día
  const pAlumnos = id_carrera ? [id_carrera] : [];
  const { total } = await db.queryOne(
    `SELECT COUNT(*) AS total FROM Alumnos WHERE activo = 1 ${id_carrera ? 'AND id_carrera = ?' : ''}`,
    pAlumnos,
  );

  const pDia = [fecha];
  let joins = '';
  if (id_carrera) {
    joins = 'JOIN Asignaciones a ON a.id_asignacion = st.id_asignacion JOIN Grupos g ON g.id_grupo = a.id_grupo AND g.id_carrera = ?';
    pDia.unshift(id_carrera);
  }
  const dia = await db.queryOne(
    `SELECT COALESCE(SUM(st.estado = 'asistencia'), 0) AS presentes,
            COALESCE(SUM(st.estado = 'falta'), 0) AS faltas,
            COALESCE(SUM(st.estado = 'justificante'), 0) AS justificantes
       FROM Asistencias st ${joins}
      WHERE st.fecha = ?`,
    pDia,
  );
  const presentes = Number(dia.presentes);
  const faltas = Number(dia.faltas);
  const justificantes = Number(dia.justificantes);
  const registros = presentes + faltas + justificantes;

  // Grupos en los últimos 30 días y asistencia de la última semana
  const desde30 = addDays(fecha, -30);
  const grupos30 = await gruposSvc.statsGrupos({ desde: desde30, hasta: fecha, id_carrera });
  const semana = await gruposSvc.tendencia({ dias: 7, hasta: fecha, id_carrera });
  const presSemana = semana.reduce((s, d) => s + d.presentes, 0);
  const regSemana = semana.reduce((s, d) => s + d.total_registros, 0);

  const ranking = await gruposSvc.ranking({ limite: 5, periodo: 30, id_carrera, hasta: fecha });

  return {
    metricas: {
      total_alumnos: Number(total),
      presentes_hoy: presentes,
      faltas_hoy: faltas,
      justificantes_hoy: justificantes,
      porcentaje_asistencia: texto(presentes, registros),
      porcentaje_faltas: texto(faltas, registros),
      porcentaje_justificantes: texto(justificantes, registros),
    },
    tendencia: semana,
    ranking,
    alertas: await gruposSvc.alertas({ fecha, id_carrera }),
    estadisticas_grupos: {
      grupos_excelentes: grupos30.filter((g) => g.ratio >= 0.9).length,
      grupos_criticos: grupos30.filter((g) => g.ratio < 0.7).length,
      promedio_semanal: pct(presSemana, regSemana, 1),
    },
  };
}

module.exports = { dashboard };
