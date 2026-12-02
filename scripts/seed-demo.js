// Datos de demostración para ver el portal de prefectos con contenido.
//   npm run seed:demo
// Agrega (sin borrar nada): 1 carrera, 3 grupos, 4 maestros, 1 prefecto, ~30 alumnos y 5 semanas de asistencias.
// Es seguro ejecutarlo una sola vez; si detecta que ya se corrió, se detiene.

require('dotenv').config();
const db = require('../src/config/db');
const { hashear } = require('../src/utils/password');
const { hoy, addDays, diaSemana } = require('../src/utils/calendario');

// Generador pseudoaleatorio con semilla fija: los datos salen iguales cada vez.
let semilla = 20260110;
const azar = () => { semilla = (semilla * 1664525 + 1013904223) % 4294967296; return semilla / 4294967296; };

const NOMBRES = ['Juan', 'María', 'Carlos', 'Ana', 'Luis', 'Sofía', 'Pedro', 'Lucía', 'Diego', 'Valeria', 'Jorge', 'Camila'];
const APELLIDOS = ['Pérez', 'García', 'López', 'Martínez', 'Sánchez', 'Ramírez', 'Torres', 'Flores', 'Rivera', 'Gómez', 'Díaz', 'Cruz'];

async function main() {
  const ya = await db.queryOne("SELECT 1 AS ok FROM Maestros WHERE nombre_usuario = 'prefecto'");
  if (ya) { console.log('Los datos de demostración ya existen. No se hizo nada.'); return; }

  const clave = await hashear('demo1234');
  const anio = Number(hoy().slice(0, 4));

  // Carrera y semestres
  const [rc] = await db.pool.execute("INSERT INTO Carreras (nombre_carrera, codigo_carrera) VALUES ('Ingeniería Industrial', 'IND')");
  const idInd = rc.insertId;
  for (let n = 1; n <= 9; n += 1) {
    await db.query('INSERT INTO Semestres (id_carrera, numero_semestre, nombre_semestre) VALUES (?, ?, ?)', [idInd, n, `Semestre ${n}`]);
  }
  const sem = async (id_carrera, n) => (await db.queryOne('SELECT id_semestre FROM Semestres WHERE id_carrera = ? AND numero_semestre = ?', [id_carrera, n])).id_semestre;

  // Usuarios
  const [rp] = await db.pool.execute("INSERT INTO Maestros (nombre_usuario, contrasena, tipo_usuario, nombre_completo) VALUES ('prefecto', ?, 'prefecto', 'María López')", [clave]);
  const maestros = [];
  for (const [usuario, nombre] of [['jperez', 'Juan Pérez'], ['psanchez', 'Pedro Sánchez'], ['alopez', 'Ana López'], ['rgomez', 'Rosa Gómez']]) {
    const [r] = await db.pool.execute("INSERT INTO Maestros (nombre_usuario, contrasena, tipo_usuario, nombre_completo) VALUES (?, ?, 'maestro', ?)", [usuario, clave, nombre]);
    maestros.push(r.insertId);
  }
  const idLuis = (await db.queryOne("SELECT id_maestro FROM Maestros WHERE nombre_usuario = 'luis'"))?.id_maestro;

  // Grupos: ISC 3A ya existe (id 1). Se agregan ISC 1A (asistencia mala) e IND 1A (asistencia excelente).
  const grupos = [];
  const g1 = await db.queryOne('SELECT id_grupo, id_carrera, id_semestre FROM Grupos ORDER BY id_grupo LIMIT 1');
  if (g1) grupos.push({ ...g1, prob: 0.85 });
  for (const [id_carrera, n, prob] of [[1, 1, 0.6], [idInd, 1, 0.96]]) {
    const id_semestre = await sem(id_carrera, n);
    const [r] = await db.pool.execute(
      "INSERT INTO Grupos (id_carrera, id_semestre, nombre_grupo, periodo, anio) VALUES (?, ?, 'A', 'Agosto-Enero', ?)",
      [id_carrera, id_semestre, anio],
    );
    grupos.push({ id_grupo: r.insertId, id_carrera, id_semestre, prob });
  }

  // Materias del plan de cada grupo, alumnos y asignaciones
  const horarios = await db.query("SELECT id_horario, dia_semana FROM Horarios WHERE bloque <= 4 ORDER BY FIELD(dia_semana,'Lunes','Martes','Miércoles','Jueves','Viernes'), bloque");
  const ocupadoMaestro = new Set();
  const todosMaestros = idLuis ? [idLuis, ...maestros] : maestros;
  let m = 0;
  for (const [gi, g] of grupos.entries()) {
    // 3 materias nuevas por grupo (el grupo 1 ya trae las suyas)
    const materias = [];
    for (let k = 1; k <= 3; k += 1) {
      const [r] = await db.pool.execute(
        "INSERT INTO Materias (id_carrera, nombre_materia, codigo_materia, tipo_materia) VALUES (?, ?, ?, 'profesional')",
        [g.id_carrera, `Materia demo ${gi + 1}.${k}`, `DM${gi + 1}${k}`],
      );
      await db.query('INSERT INTO PlanEstudios (id_carrera, id_semestre, id_materia) VALUES (?, ?, ?)', [g.id_carrera, g.id_semestre, r.insertId]);
      materias.push(r.insertId);
    }
    // Alumnos
    const faltan = Math.max(0, 10 - (await db.queryOne('SELECT COUNT(*) AS n FROM Alumnos WHERE id_grupo = ?', [g.id_grupo])).n);
    for (let a = 0; a < faltan; a += 1) {
      await db.query(
        'INSERT INTO Alumnos (matricula, nombre_alumno, apellido_paterno, apellido_materno, id_carrera, id_semestre, id_grupo) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [`D${anio}${gi + 1}${String(a + 1).padStart(2, '0')}`, NOMBRES[(a + gi) % 12], APELLIDOS[(a * 2 + gi) % 12], APELLIDOS[(a * 3 + 5) % 12], g.id_carrera, g.id_semestre, g.id_grupo],
      );
    }
    // Asignaciones: cada materia, 2 veces por semana, en horarios libres para el grupo y el maestro
    const ocupadoGrupo = new Set((await db.query('SELECT id_horario FROM Asignaciones WHERE id_grupo = ?', [g.id_grupo])).map((r) => r.id_horario));
    for (const id_materia of materias) {
      const id_maestro = todosMaestros[m % todosMaestros.length]; m += 1;
      let puestas = 0;
      for (const h of horarios) {
        if (puestas === 2) break;
        const llave = `${id_maestro}|${h.id_horario}`;
        if (ocupadoGrupo.has(h.id_horario) || ocupadoMaestro.has(llave)) continue;
        if (puestas === 1 && h.dia_semana === 'Lunes') continue; // repartir en distintos días
        await db.query('INSERT INTO Asignaciones (id_grupo, id_materia, id_maestro, id_horario) VALUES (?, ?, ?, ?)', [g.id_grupo, id_materia, id_maestro, h.id_horario]);
        ocupadoGrupo.add(h.id_horario); ocupadoMaestro.add(llave); puestas += 1;
      }
    }
  }
  // Los horarios ya usados por Luis en la asignación original
  // (no se vuelven a tocar porque `ocupadoMaestro` solo aplica a las nuevas).

  // Asistencias de las últimas 5 semanas (hasta ayer). Un maestro (rgomez) olvida pasar lista ~40% de las veces.
  const idOlvidadizo = maestros[3];
  const asigs = await db.query(
    `SELECT a.id_asignacion, a.id_grupo, a.id_maestro, h.dia_semana, h.hora_inicio, h.hora_fin
       FROM Asignaciones a JOIN Horarios h ON h.id_horario = a.id_horario`,
  );
  const hasta = addDays(hoy(), -1);
  let filas = 0;
  for (let f = addDays(hoy(), -35); f <= hasta; f = addDays(f, 1)) {
    const dia = diaSemana(f);
    for (const a of asigs.filter((x) => x.dia_semana === dia)) {
      if (a.id_maestro === idOlvidadizo && azar() < 0.4) continue;
      const prob = grupos.find((g) => g.id_grupo === a.id_grupo)?.prob ?? 0.85;
      const alumnos = await db.query('SELECT id_alumno FROM Alumnos WHERE id_grupo = ? AND activo = 1', [a.id_grupo]);
      // hora de registro: normalmente durante la clase; a veces tarde
      const tarde = azar();
      const [hh, mm] = a.hora_inicio.split(':').map(Number);
      const minutos = hh * 60 + mm + (tarde < 0.75 ? 10 : tarde < 0.93 ? 100 : 230);
      const hora = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}:00`;
      const valores = alumnos.map((al) => {
        const r = azar();
        const estado = r < prob ? 'asistencia' : r < prob + (1 - prob) * 0.2 ? 'justificante' : 'falta';
        return [al.id_alumno, a.id_asignacion, f, estado, hora, null];
      });
      if (valores.length) {
        await db.pool.query(
          'INSERT IGNORE INTO Asistencias (id_alumno, id_asignacion, fecha, estado, hora_registro, observaciones) VALUES ?',
          [valores],
        );
        filas += valores.length;
      }
    }
  }

  console.log(`Datos de demostración creados: ${asigs.length} asignaciones, ${filas} asistencias.`);
  console.log("Prefecto: usuario 'prefecto' / contraseña 'demo1234'. Maestros demo: jperez, psanchez, alopez, rgomez (demo1234).");
}

main()
  .catch((e) => { console.error('Error al crear los datos de demostración:', e.message); process.exitCode = 1; })
  .finally(() => db.pool.end());
