const db = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

const SELECT = `
  SELECT a.id_alumno, a.matricula, a.nombre_alumno, a.apellido_paterno, a.apellido_materno,
         CONCAT_WS(' ', a.apellido_paterno, a.apellido_materno, a.nombre_alumno) AS nombre_completo,
         a.id_carrera, a.id_semestre, a.id_grupo, a.foto_base64, a.activo,
         c.nombre_carrera, s.numero_semestre, s.nombre_semestre, g.nombre_grupo, g.turno
    FROM Alumnos a
    JOIN Carreras  c ON c.id_carrera  = a.id_carrera
    JOIN Semestres s ON s.id_semestre = a.id_semestre
    JOIN Grupos    g ON g.id_grupo    = a.id_grupo`;

const ORDEN = 'ORDER BY a.apellido_paterno, a.apellido_materno, a.nombre_alumno';

const listar = () => db.query(`${SELECT} ${ORDEN}`);

const porGrupo = (id_grupo) => db.query(`${SELECT} WHERE a.id_grupo = ? ${ORDEN}`, [id_grupo]);

async function porMatricula(matricula) {
  const row = await db.queryOne(`${SELECT} WHERE a.matricula = ?`, [matricula]);
  if (!row) throw notFound('Alumno no encontrado');
  return row;
}

async function obtener(id) {
  const row = await db.queryOne(`${SELECT} WHERE a.id_alumno = ?`, [id]);
  if (!row) throw notFound('Alumno no encontrado');
  return row;
}

/**
 * Verifica que el grupo exista y que carrera/semestre (si vienen) coincidan con los del grupo.
 * Devuelve la carrera y semestre definitivos (los del grupo).
 */
async function resolverGrupo(id_grupo, id_carrera, id_semestre) {
  const g = await db.queryOne('SELECT id_carrera, id_semestre FROM Grupos WHERE id_grupo = ?', [id_grupo]);
  if (!g) throw badRequest('El grupo no existe');
  if ((id_carrera && id_carrera !== g.id_carrera) || (id_semestre && id_semestre !== g.id_semestre)) {
    throw badRequest('El grupo no corresponde a la carrera y semestre indicados');
  }
  return { id_carrera: g.id_carrera, id_semestre: g.id_semestre };
}

const dupMatricula = (e) => {
  if (e.code === 'ER_DUP_ENTRY') throw badRequest('Ya existe un alumno con esa matrícula');
  throw e;
};

async function crear(d) {
  const { id_carrera, id_semestre } = await resolverGrupo(d.id_grupo, d.id_carrera, d.id_semestre);
  try {
    const [r] = await db.pool.execute(
      `INSERT INTO Alumnos (matricula, nombre_alumno, apellido_paterno, apellido_materno,
                            id_carrera, id_semestre, id_grupo, foto_base64, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.matricula, d.nombre_alumno, d.apellido_paterno, d.apellido_materno,
        id_carrera, id_semestre, d.id_grupo, d.foto_base64, d.activo],
    );
    return r.insertId;
  } catch (e) { return dupMatricula(e); }
}

/** PUT parcial: lo que no venga en el body se conserva. */
async function actualizar(id, cambios) {
  const actual = await obtener(id);
  const d = { ...actual, ...cambios };
  // Carrera y semestre salen del grupo; si el body los trae, deben coincidir con él.
  const { id_carrera, id_semestre } = await resolverGrupo(d.id_grupo, cambios.id_carrera, cambios.id_semestre);
  try {
    await db.query(
      `UPDATE Alumnos SET matricula = ?, nombre_alumno = ?, apellido_paterno = ?, apellido_materno = ?,
              id_carrera = ?, id_semestre = ?, id_grupo = ?, foto_base64 = ?, activo = ?
        WHERE id_alumno = ?`,
      [d.matricula, d.nombre_alumno, d.apellido_paterno, d.apellido_materno,
        id_carrera, id_semestre, d.id_grupo, d.foto_base64, d.activo, id],
    );
  } catch (e) { dupMatricula(e); }
}

/** Sin forzar, un alumno con asistencias no se borra. Con forzar=true se borran sus asistencias primero. */
async function eliminar(id, forzar) {
  await obtener(id);
  const { n } = await db.queryOne('SELECT COUNT(*) AS n FROM Asistencias WHERE id_alumno = ?', [id]);
  if (n > 0 && !forzar) {
    throw badRequest(`No se puede eliminar porque tiene ${n} registros de asistencia`, {
      tieneAsistencias: true,
      totalAsistencias: n,
    });
  }
  await db.transaction(async (conn) => {
    if (n > 0) await conn.execute('DELETE FROM Asistencias WHERE id_alumno = ?', [id]);
    await conn.execute('DELETE FROM Alumnos WHERE id_alumno = ?', [id]); // atenciones se borran en cascada
  });
}

/** Importación masiva: cada fila válida se inserta; las inválidas se reportan sin detener el resto. */
async function importar(filas) {
  const gruposCache = new Map();
  const errores = [];
  let importados = 0;

  for (let i = 0; i < filas.length; i += 1) {
    const f = filas[i] || {};
    const etiqueta = f.matricula ? `Matrícula ${f.matricula}` : `Fila ${i + 1}`;
    const id_grupo = Number(f.id_grupo);

    if (!f.matricula || !f.nombre_alumno || !f.apellido_paterno || !Number.isInteger(id_grupo) || id_grupo <= 0) {
      errores.push(`${etiqueta}: campos incompletos`);
      continue;
    }
    if (String(f.matricula).length > 20 || String(f.nombre_alumno).length > 100 || String(f.apellido_paterno).length > 50
      || (f.apellido_materno && String(f.apellido_materno).length > 50)) {
      errores.push(`${etiqueta}: algún campo es demasiado largo`);
      continue;
    }

    if (!gruposCache.has(id_grupo)) {
      gruposCache.set(id_grupo, await db.queryOne('SELECT id_carrera, id_semestre FROM Grupos WHERE id_grupo = ?', [id_grupo]));
    }
    const g = gruposCache.get(id_grupo);
    if (!g) { errores.push(`${etiqueta}: grupo no existe`); continue; }
    if ((f.id_carrera && Number(f.id_carrera) !== g.id_carrera) || (f.id_semestre && Number(f.id_semestre) !== g.id_semestre)) {
      errores.push(`${etiqueta}: el grupo no corresponde a la carrera y semestre indicados`);
      continue;
    }

    try {
      await db.query(
        `INSERT INTO Alumnos (matricula, nombre_alumno, apellido_paterno, apellido_materno, id_carrera, id_semestre, id_grupo)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [String(f.matricula).trim(), String(f.nombre_alumno).trim(), String(f.apellido_paterno).trim(),
          f.apellido_materno ? String(f.apellido_materno).trim() : null, g.id_carrera, g.id_semestre, id_grupo],
      );
      importados += 1;
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') errores.push(`${etiqueta}: ya existe`);
      else throw e;
    }
  }
  return { importados, omitidos: filas.length - importados, total: filas.length, errores };
}

module.exports = { listar, porGrupo, porMatricula, obtener, crear, actualizar, eliminar, importar };
