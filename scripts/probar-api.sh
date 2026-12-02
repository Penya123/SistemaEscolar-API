#!/usr/bin/env bash
# Batería de pruebas con curl para toda la API. Cada línea muestra OK/FALLO según el código HTTP esperado.
#
#   bash scripts/probar-api.sh                     (API en http://localhost:3000)
#   BASE=http://IP-DE-LA-EC2:3000 bash scripts/probar-api.sh
#
# Requisitos: la API corriendo, la BD recién cargada con patrick-final.sql (usuarios admin/admin123) y `node` en el PATH.
# Crea sus propios datos de prueba y los borra al final, así que se puede repetir.

BASE="${BASE:-http://localhost:3000}"
API="$BASE/api"
ADMIN_USER="${ADMIN_USER:-admin}"
ADMIN_PASS="${ADMIN_PASS:-admin123}"
DIR="$(mktemp -d)"; trap 'rm -rf "$DIR"' EXIT
OK=0; FALLOS=0
VERDE=$'\e[32m'; ROJO=$'\e[31m'; FIN=$'\e[0m'

# req JAR METODO RUTA [JSON]  -> deja la respuesta en $BODY y el código en $CODE
req() {
  local jar="$1" metodo="$2" ruta="$3" datos="${4:-}"
  local args=(-s -o "$DIR/body" -w '%{http_code}' -X "$metodo" -H 'Content-Type: application/json')
  [ "$jar" != "-" ] && args+=(-b "$DIR/$jar" -c "$DIR/$jar")
  [ -n "$datos" ] && args+=(-d "$datos")
  CODE=$(curl "${args[@]}" "$API$ruta"); BODY=$(cat "$DIR/body")
}

# json 'campo.subcampo'  -> valor de $BODY
json() { node -e 'let o=JSON.parse(process.argv[1]);for(const k of process.argv[2].split("."))o=o==null?o:o[k];console.log(o===undefined?"":typeof o==="object"?JSON.stringify(o):o)' "$BODY" "$1" 2>/dev/null; }

# prueba "descripción" CODIGO_ESPERADO JAR METODO RUTA [JSON] [texto que debe aparecer en la respuesta]
prueba() {
  local desc="$1" esperado="$2" jar="$3" metodo="$4" ruta="$5" datos="${6:-}" contiene="${7:-}"
  req "$jar" "$metodo" "$ruta" "$datos"
  if [ "$CODE" = "$esperado" ] && { [ -z "$contiene" ] || echo "$BODY" | grep -qF -- "$contiene"; }; then
    OK=$((OK+1)); printf '%sOK%s     %s %-6s %-48s %s\n' "$VERDE" "$FIN" "$CODE" "$metodo" "$ruta" "$desc"
  else
    FALLOS=$((FALLOS+1)); printf '%sFALLO%s  esperaba %s, recibió %s | %s %s | %s\n         %s\n' "$ROJO" "$FIN" "$esperado" "$CODE" "$metodo" "$ruta" "$desc" "${BODY:0:300}"
  fi
}
seccion() { printf '\n== %s ==\n' "$1"; }

# ----------------------------------------------------------------------------------------------
seccion "Autenticación"
prueba "sin sesión"                     401 -    GET  /session "" "No hay sesión activa"
prueba "login con contraseña mala"      401 -    POST /login '{"usuario":"admin","contrasena":"mala"}' "Credenciales incorrectas"
prueba "login sin datos"                400 -    POST /login '{}'
prueba "login admin"                    200 adm  POST /login "{\"usuario\":\"$ADMIN_USER\",\"contrasena\":\"$ADMIN_PASS\"}" '"tipoUsuario":"admin"'
prueba "sesión activa"                  200 adm  GET  /session "" '"success":true'

# ----------------------------------------------------------------------------------------------
seccion "Carreras"
prueba "listar"                         200 -    GET  /carreras
prueba "crear"                          201 -    POST /carreras '{"nombre_carrera":"Carrera de Prueba","codigo_carrera":"zzt"}' "Carrera creada correctamente"
CARRERA=$(json data.id)
prueba "obtener"                        200 -    GET  /carreras/$CARRERA "" '"codigo_carrera":"ZZT"'
prueba "código duplicado"               400 -    POST /carreras '{"nombre_carrera":"Otra","codigo_carrera":"ZZT"}'
prueba "faltan campos"                  400 -    POST /carreras '{"nombre_carrera":"Sin código"}' "codigo_carrera"
prueba "actualizar"                     200 -    PUT  /carreras/$CARRERA '{"nombre_carrera":"Carrera Prueba 2","codigo_carrera":"ZZT"}'
prueba "id inexistente"                 404 -    GET  /carreras/99999
prueba "id inválido"                    400 -    GET  /carreras/abc

# ----------------------------------------------------------------------------------------------
seccion "Semestres"
prueba "generar 3 semestres"            201 -    POST /semestres/generar "{\"id_carrera\":$CARRERA,\"cantidad_semestres\":3}" '"insertados":3'
prueba "generar de nuevo (ya existen)"  201 -    POST /semestres/generar "{\"id_carrera\":$CARRERA,\"cantidad_semestres\":3}" '"existentes":3'
prueba "más de 12"                      400 -    POST /semestres/generar "{\"id_carrera\":$CARRERA,\"cantidad_semestres\":13}"
prueba "listar por carrera (query)"     200 -    GET  "/semestres?id_carrera=$CARRERA" "" '"numero_semestre":1'
prueba "listar por carrera (ruta)"      200 -    GET  /semestres/carrera/$CARRERA
SEM1=$(json 0.id_semestre)
prueba "semestre duplicado"             400 -    POST /semestres "{\"id_carrera\":$CARRERA,\"numero_semestre\":1}" "Ya existe este semestre en la carrera seleccionada"
prueba "crear semestre 4"               201 -    POST /semestres "{\"id_carrera\":$CARRERA,\"numero_semestre\":4,\"nombre_semestre\":\"Cuarto\"}"
SEM4=$(json data.id)
prueba "actualizar"                     200 -    PUT  /semestres/$SEM4 "{\"id_carrera\":$CARRERA,\"numero_semestre\":4,\"nombre_semestre\":\"Cuarto Semestre\"}"
prueba "obtener"                        200 -    GET  /semestres/$SEM4 "" '"nombre_carrera":"Carrera Prueba 2"'

# ----------------------------------------------------------------------------------------------
seccion "Materias y plan de estudios"
prueba "tipo_materia inválido"          400 -    POST /materias "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_materia\":\"X\",\"codigo_materia\":\"ZT1\",\"tipo_materia\":\"Obligatoria\"}" "disciplinaria"
prueba "crear (entra al plan)"          201 -    POST /materias "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_materia\":\"Materia Prueba\",\"codigo_materia\":\"zt1\",\"tipo_materia\":\"tecnica\"}" "plan de estudios"
MATERIA=$(json data.id)
prueba "semestre de otra carrera"       400 -    POST /materias '{"id_carrera":'$CARRERA',"id_semestre":1,"nombre_materia":"X","codigo_materia":"ZT2"}'
prueba "obtener (incluye id_semestre)"  200 -    GET  /materias/$MATERIA "" "\"id_semestre\":$SEM1"
prueba "listar por carrera"             200 -    GET  "/materias?id_carrera=$CARRERA" "" '"codigo_materia":"ZT1"'
prueba "plan por carrera"               200 -    GET  /plan-estudios/carrera/$CARRERA "" '"nombre_materia":"Materia Prueba"'
prueba "plan (query)"                   200 -    GET  "/plan-estudios?id_carrera=$CARRERA"
prueba "materias de un semestre"        200 -    GET  /plan-estudios/materias/$CARRERA/$SEM1 "" '"id_plan"'
PLAN=$(json 0.id_plan)
prueba "plan por id"                    200 -    GET  /plan-estudios/$PLAN
prueba "materia ya está en el semestre" 400 -    POST /plan-estudios "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"id_materia\":$MATERIA}" "Esta materia ya está asignada a este semestre"
prueba "cambiar semestre (PUT)"         200 -    PUT  /materias/$MATERIA "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM4,\"nombre_materia\":\"Materia Prueba\",\"codigo_materia\":\"ZT1\",\"tipo_materia\":\"tecnica\"}"
prueba "el plan se actualizó"           200 -    GET  /plan-estudios/materias/$CARRERA/$SEM4 "" '"codigo_materia":"ZT1"'
prueba "agregar al plan otro semestre"  201 -    POST /plan-estudios "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"id_materia\":$MATERIA}"
PLAN2=$(json data.id)
prueba "quitar del plan"                200 -    DELETE /plan-estudios/$PLAN2

# ----------------------------------------------------------------------------------------------
seccion "Grupos"
prueba "id_semestre sin id_carrera"     400 -    GET  "/grupos?id_semestre=$SEM1"
prueba "periodo inválido"               400 -    POST /grupos "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_grupo\":\"A\",\"periodo\":\"2026-A\",\"anio\":2026}" "Enero-Junio"
prueba "crear"                          201 -    POST /grupos "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_grupo\":\"A\",\"periodo\":\"Enero-Junio\",\"anio\":2026}"
GRUPO=$(json data.id)
prueba "grupo duplicado"                400 -    POST /grupos "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_grupo\":\"A\",\"periodo\":\"Enero-Junio\",\"anio\":2026}"
prueba "semestre de otra carrera"       400 -    POST /grupos "{\"id_carrera\":$CARRERA,\"id_semestre\":1,\"nombre_grupo\":\"B\",\"periodo\":\"Enero-Junio\",\"anio\":2026}"
prueba "obtener"                        200 -    GET  /grupos/$GRUPO "" '"codigo_carrera":"ZZT"'
prueba "filtrar carrera+semestre"       200 -    GET  "/grupos?id_carrera=$CARRERA&id_semestre=$SEM1" "" '"nombre_grupo":"A"'
prueba "actualizar"                     200 -    PUT  /grupos/$GRUPO "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"nombre_grupo\":\"A\",\"periodo\":\"Enero-Junio\",\"anio\":2026,\"activo\":true}"

# ----------------------------------------------------------------------------------------------
seccion "Alumnos"
FOTO='data:image/png;base64,iVBORw0KGgo='
prueba "grupo inexistente"              400 -    POST /alumnos '{"matricula":"ZT001","nombre_alumno":"Ana","apellido_paterno":"Ruiz","id_grupo":99999}' "El grupo no existe"
prueba "foto inválida"                  400 -    POST /alumnos "{\"matricula\":\"ZT001\",\"nombre_alumno\":\"Ana\",\"apellido_paterno\":\"Ruiz\",\"id_grupo\":$GRUPO,\"foto_base64\":\"hola\"}" "foto_base64"
prueba "crear"                          201 -    POST /alumnos "{\"matricula\":\"ZT001\",\"nombre_alumno\":\"Ana\",\"apellido_paterno\":\"Ruiz\",\"apellido_materno\":\"Díaz\",\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"id_grupo\":$GRUPO,\"foto_base64\":\"$FOTO\"}" "Alumno registrado correctamente"
ALUMNO=$(json data.id)
prueba "matrícula duplicada"            400 -    POST /alumnos "{\"matricula\":\"ZT001\",\"nombre_alumno\":\"X\",\"apellido_paterno\":\"Y\",\"id_grupo\":$GRUPO}" "matrícula"
prueba "carrera/semestre no coinciden"  400 -    POST /alumnos "{\"matricula\":\"ZT009\",\"nombre_alumno\":\"X\",\"apellido_paterno\":\"Y\",\"id_carrera\":1,\"id_grupo\":$GRUPO}"
prueba "obtener (nombre_completo)"      200 -    GET  /alumnos/$ALUMNO "" '"nombre_completo":"Ruiz Díaz Ana"'
prueba "por matrícula"                  200 -    GET  /alumnos/matricula/ZT001 "" "\"id_alumno\":$ALUMNO"
prueba "matrícula que no existe"        404 -    GET  /alumnos/matricula/NOEXISTE
prueba "por grupo"                      200 -    GET  /alumnos/grupo/$GRUPO "" '"matricula":"ZT001"'
prueba "listar todos"                   200 -    GET  /alumnos
prueba "actualizar (parcial)"           200 -    PUT  /alumnos/$ALUMNO '{"nombre_alumno":"Ana María"}'
prueba "PUT vacío"                      400 -    PUT  /alumnos/$ALUMNO '{}'
prueba "importar CSV"                   201 -    POST /alumnos/importar-csv "{\"alumnos\":[{\"matricula\":\"ZT002\",\"nombre_alumno\":\"A\",\"apellido_paterno\":\"B\",\"id_grupo\":$GRUPO},{\"matricula\":\"ZT001\",\"nombre_alumno\":\"A\",\"apellido_paterno\":\"B\",\"id_grupo\":$GRUPO},{\"matricula\":\"ZT003\",\"nombre_alumno\":\"A\",\"apellido_paterno\":\"B\",\"id_grupo\":99999}]}" '"importados":1'
prueba "CSV vacío"                      400 -    POST /alumnos/importar-csv '{"alumnos":[]}'
ALUMNO2=$(curl -s "$API/alumnos/matricula/ZT002" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).id_alumno))')

# ----------------------------------------------------------------------------------------------
seccion "Maestros y usuarios"
prueba "contraseña corta"               400 -    POST /maestros '{"nombre_completo":"Maestro Prueba","nombre_usuario":"mprueba","contrasena":"abc"}'
prueba "crear maestro"                  201 -    POST /maestros '{"nombre_completo":"Maestro Prueba","apellido_paterno":"Prueba","nombre_usuario":"mprueba","contrasena":"password123"}'
MAESTRO=$(json data.id)
prueba "usuario duplicado"              400 -    POST /maestros '{"nombre_completo":"Otro","nombre_usuario":"mprueba","contrasena":"password123"}' "ya existe"
prueba "listar (sin contraseña)"        200 -    GET  /maestros
echo "$BODY" | grep -q contrasena && { FALLOS=$((FALLOS+1)); echo "${ROJO}FALLO${FIN}  /maestros expone contrasena"; } || { OK=$((OK+1)); echo "${VERDE}OK${FIN}     /maestros no incluye contrasena"; }
prueba "obtener"                        200 -    GET  /maestros/$MAESTRO "" '"tipo_usuario":"maestro"'
prueba "actualizar sin cambiar clave"   200 -    PUT  /maestros/$MAESTRO '{"nombre_completo":"Maestro Prueba G.","apellido_paterno":"Prueba","nombre_usuario":"mprueba"}'
prueba "/completo sin sesión"           401 -    GET  /maestros/$MAESTRO/completo
prueba "/completo como admin"           200 adm  GET  /maestros/$MAESTRO/completo "" '"contrasena"'
prueba "usuarios sin sesión"            401 -    GET  /usuarios
prueba "crear prefecto"                 201 adm  POST /usuarios '{"nombreCompleto":"Prefecto Prueba","nombreUsuario":"pprueba","contrasena":"password123","tipoUsuario":"prefecto"}'
PREFECTO=$(json data.id)
prueba "tipoUsuario maestro no vale"    400 adm  POST /usuarios '{"nombreCompleto":"X","nombreUsuario":"xx","contrasena":"password123","tipoUsuario":"maestro"}'
prueba "listar usuarios"                200 adm  GET  /usuarios "" '"nombreCompleto":"Prefecto Prueba"'
prueba "obtener usuario"                200 adm  GET  /usuarios/$PREFECTO
prueba "actualizar usuario"             200 adm  PUT  /usuarios/$PREFECTO '{"nombreCompleto":"Prefecto Prueba G.","nombreUsuario":"pprueba","tipoUsuario":"prefecto"}'
ADMIN_ID=$(curl -s -b "$DIR/adm" "$API/session" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).user.id))')
prueba "no borrarse a sí mismo"         400 adm  DELETE /usuarios/$ADMIN_ID "" "propio usuario"

# ----------------------------------------------------------------------------------------------
seccion "Horarios y asignaciones"
prueba "listar horarios"                200 -    GET  /horarios "" '"dia_semana":"Lunes"'
prueba "horario por id"                 200 -    GET  /horarios/1
prueba "disponibles sin parámetros"     400 -    GET  /horarios/disponibles
prueba "disponibles"                    200 -    GET  "/horarios/disponibles?id_grupo=$GRUPO&id_maestro=$MAESTRO" "" '"id_horario":1,'
prueba "materia fuera del plan"         400 -    POST /asignaciones "{\"id_maestro\":$MAESTRO,\"id_materia\":1,\"id_grupo\":$GRUPO,\"id_horario\":1}" "plan de estudios"
prueba "crear (semestre 4 no es el del grupo)" 400 - POST /asignaciones "{\"id_maestro\":$MAESTRO,\"id_materia\":$MATERIA,\"id_grupo\":$GRUPO,\"id_horario\":1}" "plan de estudios"
# El grupo está en el semestre 1: se agrega la materia también a ese semestre para poder asignarla.
prueba "materia al plan del semestre 1" 201 -    POST /plan-estudios "{\"id_carrera\":$CARRERA,\"id_semestre\":$SEM1,\"id_materia\":$MATERIA}"
prueba "crear asignación"               201 -    POST /asignaciones "{\"id_maestro\":$MAESTRO,\"id_materia\":$MATERIA,\"id_grupo\":$GRUPO,\"id_horario\":1}" "Asignación creada correctamente"
ASIG=$(json data.id)
prueba "horario ocupado"                400 -    POST /asignaciones "{\"id_maestro\":$MAESTRO,\"id_materia\":$MATERIA,\"id_grupo\":$GRUPO,\"id_horario\":1}" "El horario está ocupado por el grupo o el maestro"
prueba "obtener"                        200 -    GET  /asignaciones/$ASIG "" '"nombre_maestro":"Maestro Prueba G."'
prueba "filtrar por maestro"            200 -    GET  "/asignaciones?id_maestro=$MAESTRO" "" "\"id_asignacion\":$ASIG"
prueba "filtrar por grupo y carrera"    200 -    GET  "/asignaciones?id_grupo=$GRUPO&id_carrera=$CARRERA"
prueba "cambiar horario"                200 -    PUT  /asignaciones/$ASIG '{"id_horario":2}'
prueba "maestro con asignaciones"       400 -    DELETE /maestros/$MAESTRO "" "asignaciones de materias"
prueba "materia con asignaciones"       400 -    DELETE /materias/$MATERIA "" "asignaciones activas"

# ----------------------------------------------------------------------------------------------
seccion "Asistencias"
prueba "lista sin sesión"               401 -    GET  "/asistencias/lista-alumnos?id_asignacion=$ASIG"
prueba "login maestro de prueba"        200 mae  POST /login '{"usuario":"mprueba","contrasena":"password123"}' '"tipoUsuario":"maestro"'
prueba "lista sin id_asignacion"        400 mae  GET  /asistencias/lista-alumnos
prueba "lista de alumnos"               200 mae  GET  "/asistencias/lista-alumnos?id_asignacion=$ASIG" "" '"matricula":"ZT001"'
prueba "otra asignación (de otro maestro)" 403 mae GET "/asistencias/lista-alumnos?id_asignacion=1"
HOY=$(date +%F)
prueba "registrar masivo"               201 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-01-12\",\"asistencias\":[{\"id_alumno\":$ALUMNO,\"estado\":\"asistencia\",\"observaciones\":null},{\"id_alumno\":$ALUMNO2,\"estado\":\"falta\",\"observaciones\":\"Sin justificar\"}]}" '"actualizadas":false'
prueba "registrar otra vez = actualiza" 201 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-01-12\",\"asistencias\":[{\"id_alumno\":$ALUMNO2,\"estado\":\"justificante\",\"observaciones\":\"Presentó receta\"}]}" '"actualizadas":true'
prueba "estado inválido"                400 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-01-12\",\"asistencias\":[{\"id_alumno\":$ALUMNO,\"estado\":\"tarde\"}]}"
prueba "fecha inválida"                 400 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-02-31\",\"asistencias\":[{\"id_alumno\":$ALUMNO,\"estado\":\"falta\"}]}"
prueba "alumno repetido"                400 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-01-12\",\"asistencias\":[{\"id_alumno\":$ALUMNO,\"estado\":\"falta\"},{\"id_alumno\":$ALUMNO,\"estado\":\"falta\"}]}"
prueba "alumno de otro grupo"           400 mae  POST /asistencias/registrar "{\"id_asignacion\":$ASIG,\"fecha\":\"2026-01-12\",\"asistencias\":[{\"id_alumno\":1,\"estado\":\"falta\"}]}" "no pertenecen"
prueba "lista con estados del día"      200 mae  GET  "/asistencias/lista-alumnos?id_asignacion=$ASIG&fecha=2026-01-12" "" '"estado":"justificante"'
prueba "consultar por asignación+fecha" 200 -    GET  "/asistencias?id_asignacion=$ASIG&fecha=2026-01-12" "" '"nombre_alumno":"Ruiz Díaz Ana María"'
prueba "consultar por grupo"            200 -    GET  "/asistencias?id_grupo=$GRUPO"
prueba "consultar por alumno"           200 -    GET  "/asistencias?id_alumno=$ALUMNO"
prueba "fecha inválida en filtro"       400 -    GET  "/asistencias?fecha=ayer"

seccion "Estadísticas"
prueba "grupo (sin id_grupo)"           400 -    GET  /estadisticas/grupo
prueba "grupo inexistente"              404 -    GET  "/estadisticas/grupo?id_grupo=99999"
prueba "estadísticas del grupo"         200 -    GET  "/estadisticas/grupo?id_grupo=$GRUPO" "" '"porcentaje":100'
prueba "con rango de fechas"            200 -    GET  "/estadisticas/grupo?id_grupo=$GRUPO&fecha_inicio=2026-01-01&fecha_fin=2026-01-31"

# ----------------------------------------------------------------------------------------------
seccion "Portal de prefectos"
prueba "sin sesión"                     401 -    GET  /prefectos/dashboard
prueba "maestro no entra"               403 mae  GET  /prefectos/dashboard
req adm PUT /usuarios/$PREFECTO '{"nombreCompleto":"Prefecto Prueba","nombreUsuario":"pprueba","contrasena":"password123","tipoUsuario":"prefecto"}'
prueba "login prefecto"                 200 pre  POST /login '{"usuario":"pprueba","contrasena":"password123"}' '"tipoUsuario":"prefecto"'
prueba "dashboard"                      200 pre  GET  /prefectos/dashboard "" '"metricas"'
prueba "dashboard por fecha y carrera"  200 pre  GET  "/prefectos/dashboard?fecha=2026-01-12&id_carrera=$CARRERA" "" '"presentes_hoy":1'
prueba "dashboard fecha inválida"       400 pre  GET  "/prefectos/dashboard?fecha=ayer"
prueba "alumnos problemáticos"          200 pre  GET  "/prefectos/alumnos-problematicos?periodo=365&minimo_faltas=0"
prueba "periodo inválido"               400 pre  GET  "/prefectos/alumnos-problematicos?periodo=abc"
prueba "detalle de alumno"              200 pre  GET  /prefectos/alumno/$ALUMNO "" '"por_materia"'
prueba "detalle: alumno inexistente"    404 pre  GET  /prefectos/alumno/99999
prueba "¿atendido? (no)"                200 pre  GET  /prefectos/atencion-alumno/$ALUMNO "" '"atendido":false'
prueba "registrar atención"             201 pre  POST /prefectos/atencion-alumno "{\"id_alumno\":$ALUMNO,\"notas\":\"Se habló con el alumno\"}" "Atención registrada correctamente"
prueba "¿atendido? (sí)"                200 pre  GET  /prefectos/atencion-alumno/$ALUMNO "" '"nombre_prefecto":"Prefecto Prueba"'
prueba "alumnos atendidos"              200 pre  GET  "/prefectos/alumnos-atendidos?dias=7" "" "\"id_alumno\":$ALUMNO"
prueba "revertir atención"              200 pre  DELETE /prefectos/atencion-alumno/$ALUMNO
prueba "revertir otra vez"              404 pre  DELETE /prefectos/atencion-alumno/$ALUMNO
prueba "alumno inexistente en atención" 400 pre  POST /prefectos/atencion-alumno '{"id_alumno":99999}'
prueba "control de maestros"            200 pre  GET  "/prefectos/maestros-control" "" '"resumen"'
prueba "control con fecha"              200 pre  GET  "/prefectos/maestros-control?fecha=2026-01-12" "" '"dia_semana":"Lunes"'
prueba "detalle de maestro"             200 pre  GET  /prefectos/maestro/$MAESTRO "" '"historial_faltantes"'
prueba "detalle: no es maestro"         404 pre  GET  /prefectos/maestro/$PREFECTO
prueba "maestros problemáticos"         200 pre  GET  "/prefectos/maestros-problematicos?umbral=100"
prueba "histórico"                      200 pre  GET  "/prefectos/maestros-historico?fechaDesde=2026-01-01&fechaHasta=2026-01-31&idMaestro=$MAESTRO" "" '"registros_completos"'
prueba "histórico: rango inválido"      400 pre  GET  "/prefectos/maestros-historico?fechaDesde=2026-02-01&fechaHasta=2026-01-01"
prueba "tendencia"                      200 pre  GET  "/prefectos/tendencia?dias=30"
prueba "ranking de grupos"              200 pre  GET  "/prefectos/ranking-grupos?limite=3&periodo=30" "" '"mejores"'
prueba "alertas"                        200 pre  GET  /prefectos/alertas "" '"grupos_perfectos"'
prueba "grupos excelentes"              200 pre  GET  /prefectos/grupos-excelentes
prueba "grupos críticos"                200 pre  GET  /prefectos/grupos-criticos

# ----------------------------------------------------------------------------------------------
seccion "Seguridad"
prueba "ruta que no existe"             404 -    GET  /no-existe "" "Ruta no encontrada"
prueba "JSON mal formado"               400 -    POST /carreras '{"nombre_carrera":'
req - GET "/alumnos/matricula/x%27%20OR%20%271%27=%271"; CODE_INY=$CODE
[ "$CODE_INY" = "404" ] && { OK=$((OK+1)); echo "${VERDE}OK${FIN}     inyección SQL en matrícula: no devuelve datos (404)"; } || { FALLOS=$((FALLOS+1)); echo "${ROJO}FALLO${FIN}  inyección SQL devolvió $CODE_INY"; }
cabeceras=$(curl -sI "$BASE/health")
echo "$cabeceras" | grep -qi 'x-content-type-options: nosniff' && { OK=$((OK+1)); echo "${VERDE}OK${FIN}     cabeceras de seguridad (helmet)"; } || { FALLOS=$((FALLOS+1)); echo "${ROJO}FALLO${FIN}  faltan cabeceras de seguridad"; }
echo "$cabeceras" | grep -qi 'x-powered-by' && { FALLOS=$((FALLOS+1)); echo "${ROJO}FALLO${FIN}  expone x-powered-by"; } || { OK=$((OK+1)); echo "${VERDE}OK${FIN}     no expone x-powered-by"; }
cookie=$(curl -si -X POST -H 'Content-Type: application/json' -d "{\"usuario\":\"$ADMIN_USER\",\"contrasena\":\"$ADMIN_PASS\"}" "$API/login" | grep -i '^set-cookie')
echo "$cookie" | grep -qi 'httponly' && { OK=$((OK+1)); echo "${VERDE}OK${FIN}     cookie de sesión HttpOnly"; } || { FALLOS=$((FALLOS+1)); echo "${ROJO}FALLO${FIN}  la cookie no es HttpOnly"; }
prueba "logout"                         200 pre  POST /logout "" "Sesión cerrada correctamente"
prueba "tras logout ya no hay sesión"   401 pre  GET  /prefectos/dashboard

# ----------------------------------------------------------------------------------------------
seccion "Eliminaciones (y limpieza)"
prueba "alumno con asistencias"         400 -    DELETE /alumnos/$ALUMNO "" '"totalAsistencias":1'
prueba "asignación con asistencias"     400 -    DELETE /asignaciones/$ASIG "" '"tieneAsistencias":true'
prueba "grupo con alumnos"              400 -    DELETE /grupos/$GRUPO "" "alumnos asignados"
prueba "alumno forzado"                 200 -    DELETE "/alumnos/$ALUMNO?forzar=true"
prueba "alumno 2 forzado"               200 -    DELETE "/alumnos/$ALUMNO2?forzar=true"
prueba "asignación forzada"             200 -    DELETE "/asignaciones/$ASIG?forzar=true"
prueba "grupo"                          200 -    DELETE /grupos/$GRUPO
prueba "maestro"                        200 -    DELETE /maestros/$MAESTRO
prueba "usuario prefecto"               200 adm  DELETE /usuarios/$PREFECTO "" '"usuario_eliminado"'
prueba "carrera con registros"          400 -    DELETE /carreras/$CARRERA "" "registros relacionados"
prueba "materia"                        200 -    DELETE /materias/$MATERIA
prueba "semestre con registros"         200 -    DELETE /semestres/$SEM4
for s in $(curl -s "$API/semestres/carrera/$CARRERA" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>JSON.parse(s).forEach(x=>console.log(x.id_semestre)))'); do curl -s -o /dev/null -X DELETE "$API/semestres/$s"; done
prueba "carrera"                        200 -    DELETE /carreras/$CARRERA
prueba "cerrar sesión admin"            200 adm  POST /logout

printf '\n%s\n' "=============================================="
printf 'Resultado: %s%s correctas%s, %s%s con fallo%s\n' "$VERDE" "$OK" "$FIN" "$ROJO" "$FALLOS" "$FIN"
[ "$FALLOS" -eq 0 ]
