const mysql = require('mysql2/promise');

// Pool de conexiones. Ajustes importantes:
// - dateStrings ['DATE']: las columnas DATE salen como "2026-01-10" (sin zona horaria).
//   Los TIMESTAMP salen como Date y se serializan en ISO ("2026-01-10T14:30:00.000Z"), como pide el PDF.
// - decimalNumbers: DECIMAL (AVG, ROUND...) llega como número y no como texto.
// - typeCast: TINYINT(1) (BOOLEAN de MySQL) llega como true/false, como en los ejemplos del PDF.
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'SistemaAsistenciaEscolar',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL || 10),
  charset: 'utf8mb4',
  // Los TIMESTAMP (created_at, fecha_atencion) se leen y escriben siempre en UTC, sin importar
  // la zona horaria del servidor MySQL ni la de Node (ver el "SET time_zone" de abajo).
  timezone: 'Z',
  dateStrings: ['DATE'],
  decimalNumbers: true,
  typeCast(field, next) {
    if (field.type === 'TINY' && field.length === 1) {
      const v = field.string();
      return v === null ? null : v === '1';
    }
    return next();
  },
});

// Cada conexión nueva trabaja en UTC: así el valor que entrega MySQL coincide con lo que mysql2 espera.
pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

/** Ejecuta una consulta y devuelve las filas. */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/** Ejecuta una consulta y devuelve solo la primera fila (o null). */
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/** Ejecuta `fn(conn)` dentro de una transacción (commit si termina bien, rollback si lanza). */
async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, queryOne, transaction };
