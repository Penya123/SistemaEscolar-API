const db = require('../config/db');
const { badRequest, notFound, forbidden } = require('../utils/errors');
const { ahora } = require('../utils/calendario');

const NOMBRE_ALUMNO = "CONCAT_WS(' ', al.apellido_paterno, al.apellido_materno, al.nombre_alumno)";

function listar({ id_grupo, id_asignacion, fecha, id_alumno }) {
  const where = [];
  const params = [];
  if (id_grupo) { where.push('a.id_grupo = ?'); params.push(id_grupo); }
  if (id_asignacion) { where.push('s.id_asignacion = ?'); params.push(id_asignacion); }
  if (fecha) { where.push('s.fecha = ?'); params.push(fecha); }
  if (id_alumno) { where.push('s.id_alumno = ?'); params.push(id_alumno); }

  return db.query(
    `SELECT s.id_asistencia, s.id_alumno, al.matricula, ${NOMBRE_ALUMNO} AS nombre_alumno,
            s.id_asignacion, a.id_materia, mat.nombre_materia, m.nombre_completo AS nombre_maestro,
            s.fecha, s.estado, s.hora_registro, s.observaciones, g.nombre_grupo, c.nombre_carrera
       FROM Asistencias s
       JOIN Alumnos     al  ON al.id_alumno      = s.id_alumno
       JOIN Asignaciones a  ON a.id_asignacion   = s.id_asignacion
       JOIN Materias    mat ON mat.id_materia    = a.id_materia
       JOIN Maestros    m   ON m.id_maestro      = a.id_maestro
       JOIN Grupos      g   ON g.id_grupo        = a.id_grupo
       JOIN Carreras    c   ON c.id_carrera      = g.id_carrera
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY s.fecha DESC, g.nombre_grupo, al.apellido_paterno, al.apellido_materno, al.nombre_alumno`,
    params,
  );
}

/** Carga la asignación y comprueba que el usuario pueda trabajar con ella (un maestro solo con las suyas). */
async function asignacionDelUsuario(id_asignacion, usuario) {
  const a = await db.queryOne(
    `SELECT a.id_asignacion, a.id_grupo, a.id_maestro, mat.nombre_materia, g.nombre_grupo, h.dia_semana, h.hora_inicio
       FROM Asignaciones a
       JOIN Materias mat ON mat.id_materia = a.id_materia
       JOIN Grupos   g   ON g.id_grupo     = a.id_grupo
       JOIN Horarios h   ON h.id_horario   = a.id_horario
      WHERE a.id_asignacion = ?`,
    [id_asignacion],
  );
  if (!a) throw notFound('Asignación no encontrada');
  if (usuario.tipoUsuario === 'maestro' && a.id_maestro !== usuario.id) {
    throw forbidden('Esta asignación pertenece a otro maestro');
  }
  return a;
}

/** Alumnos activos del grupo de la asignación. Con `fecha`, incluye el estado ya registrado ese día. */
async function listaAlumnos(id_asignacion, fecha, usuario) {
  const a = await asignacionDelUsuario(id_asignacion, usuario);

  const conEstado = Boolean(fecha);
  const alumnos = await db.query(
    `SELECT al.id_alumno, al.matricula, ${NOMBRE_ALUMNO} AS nombre_completo, al.foto_base64
            ${conEstado ? ', s.estado, s.observaciones' : ''}
       FROM Alumnos al
       ${conEstado ? 'LEFT JOIN Asistencias s ON s.id_alumno = al.id_alumno AND s.id_asignacion = ? AND s.fecha = ?' : ''}
      WHERE al.id_grupo = ? AND al.activo = 1
      ORDER BY al.apellido_paterno, al.apellido_materno, al.nombre_alumno`,
    conEstado ? [id_asignacion, fecha, a.id_grupo] : [a.id_grupo],
  );

  return {
    asignacion: {
      id_asignacion: a.id_asignacion,
      nombre_materia: a.nombre_materia,
      nombre_grupo: a.nombre_grupo,
      dia_semana: a.dia_semana,
      hora_inicio: a.hora_inicio,
    },
    alumnos,
  };
}

/** Registro masivo: inserta o actualiza (si ya existía para esa asignación/fecha) en una sola transacción. */
async function registrar({ id_asignacion, fecha, asistencias }, usuario) {
  const a = await asignacionDelUsuario(id_asignacion, usuario);

  const delGrupo = await db.query('SELECT id_alumno FROM Alumnos WHERE id_grupo = ?', [a.id_grupo]);
  const validos = new Set(delGrupo.map((r) => r.id_alumno));
  const fuera = asistencias.filter((x) => !validos.has(x.id_alumno)).map((x) => x.id_alumno);
  if (fuera.length) throw badRequest(`Los alumnos ${fuera.join(', ')} no pertenecen al grupo de esta asignación`);

  const ids = asistencias.map((x) => x.id_alumno);
  const previos = await db.query(
    `SELECT COUNT(*) AS n FROM Asistencias WHERE id_asignacion = ? AND fecha = ? AND id_alumno IN (${ids.map(() => '?').join(',')})`,
    [id_asignacion, fecha, ...ids],
  );
  const hora = ahora(); // hora local de la escuela (no la del servidor de BD)
  const filas = asistencias.map((x) => [x.id_alumno, id_asignacion, fecha, x.estado, hora, x.observaciones]);

  await db.transaction(async (conn) => {
    await conn.query(
      `INSERT INTO Asistencias (id_alumno, id_asignacion, fecha, estado, hora_registro, observaciones) VALUES ?
       ON DUPLICATE KEY UPDATE estado = VALUES(estado), hora_registro = VALUES(hora_registro), observaciones = VALUES(observaciones)`,
      [filas],
    );
  });

  return { registradas: asistencias.length, fecha, actualizadas: previos[0].n > 0 };
}

module.exports = { listar, listaAlumnos, registrar };
