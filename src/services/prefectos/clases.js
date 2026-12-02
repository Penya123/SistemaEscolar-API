// Base del control de maestros: expande cada asignación (que se repite cada semana en un día y horario)
// en las clases concretas que debieron darse entre dos fechas, y las cruza con las asistencias registradas.
//
// Supuestos (la BD no guarda calendario escolar):
//  - una asignación se imparte todas las semanas de su día, en el rango consultado;
//  - solo cuentan grupos activos; no se consideran días festivos ni suspensiones.

const db = require('../../config/db');
const { hoy, ahora, diaSemana, fechasEnRango, segundos } = require('../../utils/calendario');

/** Estado de la clase respecto al momento actual: Pasada | En curso | Futura. */
function estadoHorario(fecha, hora_inicio, hora_fin) {
  const hoyStr = hoy();
  if (fecha < hoyStr) return 'Pasada';
  if (fecha > hoyStr) return 'Futura';
  const ahoraSeg = segundos(ahora());
  if (segundos(hora_fin) <= ahoraSeg) return 'Pasada';
  if (segundos(hora_inicio) <= ahoraSeg) return 'En curso';
  return 'Futura';
}

/** Qué tan puntual fue el registro respecto al horario de la clase. */
function estadoRegistro(hora_registro, hora_fin) {
  const reg = segundos(hora_registro);
  const fin = segundos(hora_fin);
  if (reg <= fin) return { estado: 'A tiempo', icono: '🟢' };
  if (reg <= fin + 2 * 3600) return { estado: 'Tarde', icono: '🟡' };
  return { estado: 'Muy tarde', icono: '🟠' };
}

const minutosDesdeInicio = (hora_registro, hora_inicio) => Math.round((segundos(hora_registro) - segundos(hora_inicio)) / 60);

/**
 * Devuelve las clases programadas entre `desde` y `hasta` (inclusive).
 * Filtros opcionales: id_carrera, id_semestre, id_grupo, id_maestro.
 * Cada elemento trae `registro` (resumen de lo capturado ese día) o null si no se registró.
 */
async function clasesProgramadas({ desde, hasta, id_carrera, id_semestre, id_grupo, id_maestro }) {
  const fechas = fechasEnRango(desde, hasta);

  const where = ['g.activo = 1'];
  const params = [];
  if (id_carrera) { where.push('g.id_carrera = ?'); params.push(id_carrera); }
  if (id_semestre) { where.push('g.id_semestre = ?'); params.push(id_semestre); }
  if (id_grupo) { where.push('g.id_grupo = ?'); params.push(id_grupo); }
  if (id_maestro) { where.push('a.id_maestro = ?'); params.push(id_maestro); }

  const asignaciones = await db.query(
    `SELECT a.id_asignacion, a.id_maestro, m.nombre_completo AS nombre_maestro, m.nombre_usuario,
            a.id_materia, mat.nombre_materia,
            g.id_grupo, g.nombre_grupo, g.turno, g.id_carrera, c.nombre_carrera, c.codigo_carrera,
            g.id_semestre, s.numero_semestre,
            h.dia_semana, h.hora_inicio, h.hora_fin,
            (SELECT COUNT(*) FROM Alumnos al WHERE al.id_grupo = g.id_grupo AND al.activo = 1) AS total_alumnos
       FROM Asignaciones a
       JOIN Maestros  m   ON m.id_maestro   = a.id_maestro
       JOIN Materias  mat ON mat.id_materia = a.id_materia
       JOIN Grupos    g   ON g.id_grupo     = a.id_grupo
       JOIN Carreras  c   ON c.id_carrera   = g.id_carrera
       JOIN Semestres s   ON s.id_semestre  = g.id_semestre
       JOIN Horarios  h   ON h.id_horario   = a.id_horario
      WHERE ${where.join(' AND ')}
      ORDER BY h.hora_inicio`,
    params,
  );
  if (asignaciones.length === 0) return [];

  // Lo registrado en el rango, resumido por (asignación, fecha).
  const registros = await db.query(
    `SELECT id_asignacion, fecha, MIN(hora_registro) AS hora_registro,
            SUM(estado = 'asistencia') AS presentes, SUM(estado = 'falta') AS faltas,
            SUM(estado = 'justificante') AS justificantes, COUNT(*) AS total
       FROM Asistencias
      WHERE fecha BETWEEN ? AND ?
      GROUP BY id_asignacion, fecha`,
    [desde, hasta],
  );
  const regMap = new Map(registros.map((r) => [`${r.id_asignacion}|${r.fecha}`, {
    hora_registro: r.hora_registro,
    presentes: Number(r.presentes),
    faltas: Number(r.faltas),
    justificantes: Number(r.justificantes),
    total: Number(r.total),
  }]));

  const porDia = new Map();
  for (const a of asignaciones) {
    if (!porDia.has(a.dia_semana)) porDia.set(a.dia_semana, []);
    porDia.get(a.dia_semana).push(a);
  }

  const clases = [];
  for (const fecha of fechas) {
    const delDia = porDia.get(diaSemana(fecha));
    if (!delDia) continue; // sábado, domingo o día sin clases
    for (const a of delDia) {
      clases.push({
        ...a,
        fecha,
        grupo_completo: `${a.numero_semestre}${a.nombre_grupo} ${a.codigo_carrera}`,
        registro: regMap.get(`${a.id_asignacion}|${fecha}`) || null,
        estado_horario: estadoHorario(fecha, a.hora_inicio, a.hora_fin),
      });
    }
  }
  return clases;
}

/** Clases que ya debieron darse (terminaron) o que ya tienen registro. */
const exigibles = (clases) => clases.filter((c) => c.registro || c.estado_horario === 'Pasada');

module.exports = { clasesProgramadas, exigibles, estadoRegistro, minutosDesdeInicio, estadoHorario };
