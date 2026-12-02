const { hoy, addDays, diaSemana, pct } = require('../../utils/calendario');
const maestrosService = require('../maestros.service');
const { clasesProgramadas, exigibles, estadoRegistro, minutosDesdeInicio } = require('./clases');

const texto = (parte, total) => (total ? (parte * 100 / total).toFixed(1) : '0.0');

/** Control del día: qué maestros ya pasaron lista y cuáles no. */
async function control({ fecha = hoy(), id_carrera }) {
  const clases = await clasesProgramadas({ desde: fecha, hasta: fecha, id_carrera });

  const sinRegistro = [];
  const conRegistro = [];
  const resumen = {
    total_programadas: clases.length, total_registradas: 0, total_sin_registrar: 0,
    registradas: 0, sin_registrar: 0, porcentaje_cumplimiento: '0.0', alumnos_afectados: 0,
    registros_a_tiempo: 0, registros_tarde: 0, registros_muy_tarde: 0,
    total_alumnos_presentes: 0, total_alumnos_falta: 0, total_alumnos_justificante: 0,
  };
  const turnos = {
    matutino: { programadas: 0, registradas: 0, sin_registro: 0 },
    vespertino: { programadas: 0, registradas: 0, sin_registro: 0 },
  };
  const carreras = new Map();

  for (const c of clases) {
    const turno = turnos[c.turno.toLowerCase()] || (turnos[c.turno.toLowerCase()] = { programadas: 0, registradas: 0, sin_registro: 0 });
    const car = carreras.get(c.id_carrera)
      || carreras.set(c.id_carrera, { carrera: c.nombre_carrera, codigo: c.codigo_carrera, programadas: 0, registradas: 0, sin_registro: 0 }).get(c.id_carrera);
    turno.programadas += 1;
    car.programadas += 1;

    if (!c.registro) {
      sinRegistro.push({
        id_asignacion: c.id_asignacion,
        nombre_maestro: c.nombre_maestro,
        id_maestro: c.id_maestro,
        nombre_materia: c.nombre_materia,
        nombre_grupo: c.nombre_grupo,
        grupo_completo: c.grupo_completo,
        turno: c.turno,
        nombre_carrera: c.nombre_carrera,
        codigo_carrera: c.codigo_carrera,
        hora_inicio: c.hora_inicio,
        hora_fin: c.hora_fin,
        dia_semana: c.dia_semana,
        alumnos_afectados: c.total_alumnos,
        estado_horario: c.estado_horario,
      });
      turno.sin_registro += 1;
      car.sin_registro += 1;
      resumen.total_sin_registrar += 1;
      resumen.alumnos_afectados += c.total_alumnos;
      continue;
    }

    const est = estadoRegistro(c.registro.hora_registro, c.hora_fin);
    conRegistro.push({
      id_asignacion: c.id_asignacion,
      id_maestro: c.id_maestro,
      nombre_maestro: c.nombre_maestro,
      nombre_materia: c.nombre_materia,
      grupo_completo: c.grupo_completo,
      turno: c.turno,
      nombre_carrera: c.nombre_carrera,
      codigo_carrera: c.codigo_carrera,
      dia_semana: c.dia_semana,
      hora_inicio: c.hora_inicio,
      hora_fin: c.hora_fin,
      hora_registro: c.registro.hora_registro,
      minutos_diferencia: minutosDesdeInicio(c.registro.hora_registro, c.hora_inicio),
      alumnos_presentes: c.registro.presentes,
      alumnos_falta: c.registro.faltas,
      alumnos_justificante: c.registro.justificantes,
      total_alumnos_registrados: c.registro.total,
      estado_registro: est.estado,
      icono_estado: est.icono,
    });
    turno.registradas += 1;
    car.registradas += 1;
    resumen.total_registradas += 1;
    resumen.total_alumnos_presentes += c.registro.presentes;
    resumen.total_alumnos_falta += c.registro.faltas;
    resumen.total_alumnos_justificante += c.registro.justificantes;
    if (est.estado === 'A tiempo') resumen.registros_a_tiempo += 1;
    else if (est.estado === 'Tarde') resumen.registros_tarde += 1;
    else resumen.registros_muy_tarde += 1;
  }

  resumen.registradas = resumen.total_registradas;
  resumen.sin_registrar = resumen.total_sin_registrar;
  resumen.porcentaje_cumplimiento = texto(resumen.total_registradas, resumen.total_programadas);

  return {
    sin_registro: sinRegistro,
    con_registro: conRegistro,
    fecha,
    dia_semana: diaSemana(fecha),
    resumen,
    estadisticas_turno: turnos,
    estadisticas_carrera: [...carreras.values()].map((c) => ({
      ...c, porcentaje: texto(c.registradas, c.programadas),
    })),
  };
}

/** Ficha de un maestro: cumplimiento al pasar lista, por materia y clases que no registró. */
async function detalle(id_maestro, periodo) {
  const maestro = await maestrosService.obtener(id_maestro); // 404 si no es maestro
  const hasta = hoy();
  const clases = exigibles(await clasesProgramadas({ desde: addDays(hasta, -periodo), hasta, id_maestro }));

  const registradas = clases.filter((c) => c.registro).length;
  const porAsignacion = new Map();
  for (const c of clases) {
    const m = porAsignacion.get(c.id_asignacion) || porAsignacion.set(c.id_asignacion, {
      id_asignacion: c.id_asignacion,
      nombre_materia: c.nombre_materia,
      grupo_completo: c.grupo_completo,
      dia_semana: c.dia_semana,
      hora_inicio: c.hora_inicio,
      registros: 0,
      clases_programadas: 0,
    }).get(c.id_asignacion);
    m.clases_programadas += 1;
    if (c.registro) m.registros += 1;
  }

  return {
    maestro,
    estadisticas: {
      clases_programadas: clases.length,
      clases_registradas: registradas,
      clases_sin_registro: clases.length - registradas,
      porcentaje_cumplimiento: pct(registradas, clases.length, 1),
    },
    materias: [...porAsignacion.values()].map((m) => ({ ...m, porcentaje_registro: pct(m.registros, m.clases_programadas, 1) })),
    historial_faltantes: clases
      .filter((c) => !c.registro)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.hora_inicio.localeCompare(b.hora_inicio))
      .slice(0, 100)
      .map((c) => ({
        fecha: c.fecha, nombre_materia: c.nombre_materia, grupo_completo: c.grupo_completo,
        hora_inicio: c.hora_inicio, dia_semana: c.dia_semana,
      })),
  };
}

/** Maestros cuyo cumplimiento al pasar lista queda por debajo del umbral (%). */
async function problematicos({ periodo, umbral, id_carrera }) {
  const hasta = hoy();
  const clases = exigibles(await clasesProgramadas({ desde: addDays(hasta, -periodo), hasta, id_carrera }));

  const porMaestro = new Map();
  for (const c of clases) {
    const m = porMaestro.get(c.id_maestro) || porMaestro.set(c.id_maestro, {
      id_maestro: c.id_maestro, nombre_maestro: c.nombre_maestro, nombre_usuario: c.nombre_usuario,
      clases_programadas: 0, clases_registradas: 0,
    }).get(c.id_maestro);
    m.clases_programadas += 1;
    if (c.registro) m.clases_registradas += 1;
  }

  return [...porMaestro.values()]
    .map((m) => ({
      ...m,
      clases_sin_registro: m.clases_programadas - m.clases_registradas,
      porcentaje_cumplimiento: pct(m.clases_registradas, m.clases_programadas, 1),
      _exacto: m.clases_registradas / m.clases_programadas * 100,
    }))
    .filter((m) => m._exacto < umbral)
    .sort((a, b) => a._exacto - b._exacto || a.nombre_maestro.localeCompare(b.nombre_maestro, 'es'))
    .map(({ _exacto, ...m }) => ({
      id_maestro: m.id_maestro,
      nombre_maestro: m.nombre_maestro,
      nombre_usuario: m.nombre_usuario,
      clases_programadas: m.clases_programadas,
      clases_registradas: m.clases_registradas,
      clases_sin_registro: m.clases_sin_registro,
      porcentaje_cumplimiento: m.porcentaje_cumplimiento,
    }));
}

/** Histórico de clases (registradas o no) de un rango de fechas, con resumen. */
async function historico({ fechaDesde, fechaHasta, idMaestro, idCarrera, idSemestre, idGrupo }) {
  const hasta = fechaHasta || hoy();
  const desde = fechaDesde || addDays(hasta, -30);
  const clases = exigibles(await clasesProgramadas({
    desde, hasta, id_maestro: idMaestro, id_carrera: idCarrera, id_semestre: idSemestre, id_grupo: idGrupo,
  }));

  const registros = clases
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.hora_inicio.localeCompare(b.hora_inicio))
    .map((c) => ({
      fecha: c.fecha,
      nombre_maestro: c.nombre_maestro,
      id_maestro: c.id_maestro,
      nombre_materia: c.nombre_materia,
      grupo_completo: c.grupo_completo,
      id_grupo: c.id_grupo,
      turno: c.turno,
      hora_inicio: c.hora_inicio,
      hora_fin: c.hora_fin,
      hora_registro: c.registro ? c.registro.hora_registro : null,
      estado_registro: c.registro ? estadoRegistro(c.registro.hora_registro, c.hora_fin).estado : 'Sin registro',
      total_alumnos: c.total_alumnos,
      alumnos_presentes: c.registro ? c.registro.presentes : 0,
      alumnos_faltantes: c.registro ? c.registro.faltas : 0,
    }));

  const completos = clases.filter((c) => c.registro).length;
  return {
    registros,
    resumen: {
      total_registros: registros.length,
      registros_completos: completos,
      registros_faltantes: registros.length - completos,
      porcentaje_cumplimiento: texto(completos, registros.length),
      fecha_inicio: desde,
      fecha_fin: hasta,
    },
  };
}

module.exports = { control, detalle, problematicos, historico };
