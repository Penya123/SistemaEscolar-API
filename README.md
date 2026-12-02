# API Sistema de Asistencia Escolar (Node.js + Express + MySQL)

Implementación de la especificación `API_SistemaAsistencia.pdf` (~80 endpoints) sobre la base `SistemaAsistenciaEscolar` (`patrick-final.sql`). El esquema **no se modifica**.

Stack: Node 18+ (probado en 22), Express 4, mysql2/promise, express-session, bcryptjs, helmet, cors, express-rate-limit, dotenv.

---

## 1. Instalación

**En la EC2 de Node** (o en tu máquina local para probar):

```bash
cd asistencia-api-node
npm install
cp .env.example .env
nano .env
```

### Variables de `.env`

| Variable | Descripción |
|---|---|
| `PORT` | Puerto de la API (default 3000) |
| `DB_HOST` | IP **privada** del Master MySQL (o `127.0.0.1` si es local) |
| `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | Credenciales (ej. `admin_remoto`) y `SistemaAsistenciaEscolar` |
| `SESSION_SECRET` | Cadena aleatoria de ≥16 caracteres (**obligatoria**) |
| `CORS_ORIGIN` | Orígenes del frontend separados por coma (ej. `http://localhost:5173,https://miapp.duckdns.org`) |
| `TRUST_PROXY` | `true` si va detrás de NGINX |
| `COOKIE_SECURE` | `true` si se sirve por HTTPS |
| `APP_TZ` | Zona horaria para "hoy/ahora" (default `America/Mazatlan`) |
| `AUTH_GLOBAL` | `true` = exige sesión en **todas** las rutas (excepto login/health) |
| `LOGIN_MAX_INTENTOS` | Intentos de login por ventana (rate limit) |

### Cargar la base de datos

**En el Master** (con `utf8mb4` para no romper los acentos):

```bash
mysql -u root -p --default-character-set=utf8mb4 < patrick-final.sql
```

### Arrancar

**En la EC2 de Node:**

```bash
npm start          # producción
npm run dev        # recarga automática (node --watch)
```

Comprobar: `curl http://localhost:3000/health` → `{"status":"ok"}`

Para dejarlo corriendo: `pm2 start server.js --name asistencia-api` (o un servicio systemd).

### Datos de demostración (opcional)

**En la EC2 de Node:**

```bash
npm run seed:demo
```

Crea carrera IND, grupos ISC-1A (mala asistencia) e IND-1A (excelente), 4 maestros, 30 alumnos y ~920 asistencias de 5 semanas. Usuario prefecto: `prefecto` / `demo1234`. Se detiene si ya existe (idempotente).

---

## 2. Estructura

```
server.js                 arranque, ping a BD, cierre ordenado
src/app.js                helmet, CORS, sesión, rutas, errores
src/config/db.js          pool mysql2 (UTC, booleanos, DATE como string)
src/routes/*.routes.js    rutas por módulo (index.js las monta en /api)
src/controllers/*         validan entrada y responden
src/services/*            SQL y lógica de negocio
src/services/prefectos/*  clases, grupos, dashboard, alumnos, maestros
src/middlewares/          auth (requireAuth/requireRole), errorHandler
src/utils/                errors, response, validate, calendario, password
scripts/seed-demo.js      datos de demostración
scripts/probar-api.sh     batería de 160 pruebas con curl
```

---

## 3. Formato de respuestas

- `GET` devuelve el dato directamente (objeto o arreglo).
- `POST/PUT/DELETE`: `{ "success": true, "message": "...", "data": {...} }`.
- Errores: `{ "success": false, "error": "..." }` (400/404/500). Sesión: 401/403 con `message`.
- Errores de MySQL (duplicados, llaves foráneas) se traducen a 400 con mensaje claro; los 500 no filtran detalles.

---

## 4. Endpoints

Prefijo `/api`. 🔒 = requiere sesión; 👑 = solo admin; 🧑‍🏫 = maestro/admin; 🛡️ = prefecto/admin.

| Módulo | Rutas |
|---|---|
| Auth | `POST /login`, `POST /logout`, `GET /session` |
| Carreras | `GET/POST /carreras`, `GET/PUT/DELETE /carreras/:id` |
| Semestres | `GET /semestres` (`?id_carrera`), `GET /semestres/carrera/:id`, `POST /semestres`, `POST /semestres/generar`, `GET/PUT/DELETE /semestres/:id` |
| Materias | `GET/POST /materias`, `GET/PUT/DELETE /materias/:id` |
| Plan de estudios | `GET /plan-estudios`, `/carrera/:id`, `/materias/:carrera/:semestre`, `/:id`; `POST`; `DELETE /:id` |
| Grupos | `GET/POST /grupos`, `GET/PUT/DELETE /grupos/:id` |
| Alumnos | `GET/POST /alumnos`, `/grupo/:id`, `/matricula/:m`, `POST /importar-csv`, `GET/PUT/DELETE /:id` (`?forzar=true`) |
| Maestros | `GET/POST /maestros`, `GET/PUT/DELETE /:id`, `GET /:id/completo` 👑 |
| Horarios | `GET /horarios`, `/disponibles?id_grupo&id_maestro`, `/:id` |
| Asignaciones | `GET/POST /asignaciones`, `GET/PUT/DELETE /:id` (`?forzar=true`) |
| Asistencias | `GET /asistencias`, `GET /lista-alumnos`, `POST /registrar` 🧑‍🏫 |
| Estadísticas | `GET /estadisticas/grupo` |
| Usuarios | `GET/POST /usuarios`, `GET/PUT/DELETE /:id` 👑 |
| Prefectos 🛡️ | `dashboard`, `tendencia`, `ranking-grupos`, `alertas`, `grupos-excelentes`, `grupos-criticos`, `alumnos-problematicos`, `alumno/:id`, `atencion-alumno` (POST/GET/DELETE), `alumnos-atendidos`, `maestros-control`, `maestro/:id`, `maestros-problematicos`, `maestros-historico` |

Por defecto, las rutas de catálogo (carreras, grupos, alumnos…) son abiertas como en el PDF; con `AUTH_GLOBAL=true` todo exige sesión. Usuarios, `/maestros/:id/completo`, asistencias y prefectos siempre están protegidos por rol.

### Sesión y CORS

La sesión usa la cookie `connect.sid` (httpOnly, SameSite=Lax). El frontend debe enviar credenciales:

```js
fetch(`${API}/login`, { method: 'POST', credentials: 'include',
  headers: {'Content-Type':'application/json'},
  body: JSON.stringify({ usuario, contrasena }) })
```

> `express-session` usa `MemoryStore`: las sesiones se pierden al reiniciar y no sirven para varias instancias. Suficiente para el proyecto; en producción real usar `connect-redis` o similar.

La primera vez que alguien inicia sesión con una contraseña guardada en texto plano (como en `patrick-final.sql`), se **migra automáticamente a bcrypt**.

---

## 5. Pruebas con curl

**En la EC2 de Node** (o local), con la API arriba y la BD recién cargada:

```bash
bash scripts/probar-api.sh
BASE=http://IP-PUBLICA:3000 bash scripts/probar-api.sh   # contra otra URL
```

Crea y borra sus propios datos; se puede repetir. Resultado esperado: `160 correctas, 0 con fallo`.

Prueba manual con cookie jar:

```bash
curl -c cj -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasena":"admin123"}' http://localhost:3000/api/login
curl -b cj http://localhost:3000/api/usuarios
```

---

## 6. Diferencias entre el PDF y el esquema (decisiones tomadas)

El esquema no se tocó, así que:

1. **`periodo` de grupos**: solo `Enero-Junio` o `Agosto-Enero` (ENUM de la BD).
2. **`tipo_materia`**: solo `disciplinaria`, `profesional` o `tecnica` (ENUM de la BD).
3. **Turno**: el ENUM de la BD solo admite `Matutino`; el PDF menciona `Vespertino`, que se rechaza.
4. **`fecha_asignacion`**: no existe en la tabla; no se devuelve ni se acepta.
5. **`hora_fin`** de las clases viene de la tabla de horarios; no se valida que `dia_semana` coincida con la fecha al registrar asistencia.
6. **Conteo de clases** (estadísticas y prefectos): cada asignación se repite semanalmente en su día; solo cuentan clases ya terminadas o ya registradas, solo grupos activos y sin días festivos.
7. **Porcentajes** = asistencias / total; los justificantes **no** cuentan como asistencia.
8. **Puntualidad** del registro: ≤ `hora_fin` → A tiempo; ≤ +2 h → Tarde; después → Muy tarde.
9. **`DELETE /prefectos/atencion-alumno`** usa `id_alumno` (no el id del registro de atención).
10. **`GET /maestros/:id/completo`** (solo admin) devuelve el hash bcrypt de la contraseña.

## 7. Validaciones extra (más estrictas que el PDF)

- Fotos en base64 solo `data:image/(png|jpeg|gif|webp);base64,`.
- Contraseñas de 6 a 72 caracteres; usuarios y matrículas únicos.
- Semestre debe pertenecer a la carrera; grupo, alumno y plan deben ser coherentes (carrera/semestre del alumno se derivan del grupo).
- Asignación: la materia debe estar en el plan del semestre del grupo, el maestro debe ser tipo maestro y estar activo, y el horario libre para grupo y maestro.
- Un maestro solo puede registrar/consultar asistencia de **sus** asignaciones (403).
- No se puede borrar el propio usuario ni al único admin.
- Fechas reales (rechaza `2026-02-31`), rangos de máximo 366 días, importación CSV de máximo 2000 filas.
- Rate limit en login; `helmet`; sin `x-powered-by`; consultas parametrizadas.
