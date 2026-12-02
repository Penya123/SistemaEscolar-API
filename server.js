require('dotenv').config();
process.env.TZ = process.env.TZ || process.env.APP_TZ || 'America/Mazatlan';

const db = require('./src/config/db');
const { crearApp } = require('./src/app');

async function main() {
  // Falla rápido si no hay conexión con MySQL.
  await db.pool.query('SELECT 1');

  const puerto = Number(process.env.PORT || 3000);
  const server = crearApp().listen(puerto, () => {
    console.log(`API de asistencia escuchando en http://localhost:${puerto}/api`);
  });

  const apagar = () => {
    console.log('Cerrando servidor...');
    server.close(() => db.pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', apagar);
  process.on('SIGTERM', apagar);
}

main().catch((err) => {
  console.error('No se pudo iniciar la API:', err.message);
  process.exit(1);
});
