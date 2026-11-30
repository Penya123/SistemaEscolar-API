package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/go-sql-driver/mysql"
)

type table struct {
	name    string   // nombre real de la tabla en MySQL
	pk      string   // llave primaria
	cols    []string // columnas que se pueden escribir (y filtrar con ?columna=valor)
	listSel string   // columnas del listado ("" = *)
	oneSel  string   // columnas al pedir un registro ("" = *)
}

var tables = map[string]table{
	"carreras":      {name: "Carreras", pk: "id_carrera", cols: []string{"nombre_carrera", "codigo_carrera", "activo"}},
	"semestres":     {name: "Semestres", pk: "id_semestre", cols: []string{"id_carrera", "numero_semestre", "nombre_semestre"}},
	"materias":      {name: "Materias", pk: "id_materia", cols: []string{"id_carrera", "nombre_materia", "codigo_materia", "tipo_materia"}},
	"plan-estudios": {name: "PlanEstudios", pk: "id_plan", cols: []string{"id_carrera", "id_semestre", "id_materia"}},
	"horarios":      {name: "Horarios", pk: "id_horario", cols: []string{"dia_semana", "bloque", "hora_inicio", "hora_fin"}},
	"grupos":        {name: "Grupos", pk: "id_grupo", cols: []string{"id_carrera", "id_semestre", "nombre_grupo", "turno", "periodo", "anio", "activo"}},
	"asignaciones":  {name: "Asignaciones", pk: "id_asignacion", cols: []string{"id_grupo", "id_materia", "id_maestro", "id_horario"}},
	"asistencias":   {name: "Asistencias", pk: "id_asistencia", cols: []string{"id_alumno", "id_asignacion", "fecha", "estado", "hora_registro", "observaciones"}},
	"atenciones":    {name: "Atenciones_Alumnos", pk: "id_atencion", cols: []string{"id_alumno", "id_prefecto", "fecha_atencion", "notas"}},
	"maestros": {
		name: "Maestros", pk: "id_maestro",
		cols:    []string{"nombre_usuario", "contrasena", "tipo_usuario", "nombre_completo", "apellido_paterno", "apellido_materno", "activo"},
		listSel: "id_maestro, nombre_usuario, tipo_usuario, nombre_completo, apellido_paterno, apellido_materno, activo, created_at",
		oneSel:  "id_maestro, nombre_usuario, tipo_usuario, nombre_completo, apellido_paterno, apellido_materno, activo, created_at",
	},
	"alumnos": {
		name: "Alumnos", pk: "id_alumno",
		cols:    []string{"matricula", "nombre_alumno", "apellido_paterno", "apellido_materno", "id_carrera", "id_semestre", "id_grupo", "foto_base64", "activo"},
		listSel: "id_alumno, matricula, nombre_alumno, apellido_paterno, apellido_materno, id_carrera, id_semestre, id_grupo, activo, created_at", // sin la foto
	},
}

var db *sql.DB

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?clientFoundRows=true&charset=utf8mb4",
		env("DB_USER", "root"), env("DB_PASS", ""), env("DB_HOST", "127.0.0.1"),
		env("DB_PORT", "3306"), env("DB_NAME", "SistemaAsistenciaEscolar"))

	var err error
	if db, err = sql.Open("mysql", dsn); err != nil {
		log.Fatal(err)
	}
	if err = db.Ping(); err != nil {
		log.Fatalf("no se pudo conectar a MySQL: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/{tabla}", listRows)
	mux.HandleFunc("GET /api/{tabla}/{id}", getRow)
	mux.HandleFunc("POST /api/{tabla}", createRow)
	mux.HandleFunc("PUT /api/{tabla}/{id}", updateRow)
	mux.HandleFunc("DELETE /api/{tabla}/{id}", deleteRow)

	addr := ":" + env("PORT", "8080")
	log.Printf("API en http://localhost%s/api/{tabla}", addr)
	log.Fatal(http.ListenAndServe(addr, cors(mux)))
}

// ---------- handlers ----------

func listRows(w http.ResponseWriter, r *http.Request) {
	t, ok := lookup(w, r)
	if !ok {
		return
	}
	// Filtros: cualquier columna como query param, ej. /api/alumnos?id_grupo=1
	var where []string
	var args []any
	for _, c := range append([]string{t.pk}, t.cols...) {
		if v := r.URL.Query().Get(c); v != "" {
			where = append(where, c+" = ?")
			args = append(args, v)
		}
	}
	q := "SELECT " + sel(t.listSel) + " FROM " + t.name
	if len(where) > 0 {
		q += " WHERE " + strings.Join(where, " AND ")
	}
	rows, err := queryMaps(q+" ORDER BY "+t.pk, args...)
	if err != nil {
		fail(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

func getRow(w http.ResponseWriter, r *http.Request) {
	t, ok := lookup(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	one(w, t, id, http.StatusOK)
}

func createRow(w http.ResponseWriter, r *http.Request) {
	t, ok := lookup(w, r)
	if !ok {
		return
	}
	cols, vals, ok := body(w, r, t)
	if !ok {
		return
	}
	q := "INSERT INTO " + t.name + " (" + strings.Join(cols, ", ") + ") VALUES (" +
		strings.TrimSuffix(strings.Repeat("?, ", len(cols)), ", ") + ")"
	res, err := db.Exec(q, vals...)
	if err != nil {
		fail(w, err)
		return
	}
	id, _ := res.LastInsertId()
	one(w, t, int(id), http.StatusCreated)
}

// PUT actualiza solo las columnas que vengan en el JSON.
func updateRow(w http.ResponseWriter, r *http.Request) {
	t, ok := lookup(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	cols, vals, ok := body(w, r, t)
	if !ok {
		return
	}
	res, err := db.Exec("UPDATE "+t.name+" SET "+strings.Join(cols, " = ?, ")+" = ? WHERE "+t.pk+" = ?", append(vals, id)...)
	if err != nil {
		fail(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "no encontrado"})
		return
	}
	one(w, t, id, http.StatusOK)
}

func deleteRow(w http.ResponseWriter, r *http.Request) {
	t, ok := lookup(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	res, err := db.Exec("DELETE FROM "+t.name+" WHERE "+t.pk+" = ?", id)
	if err != nil {
		fail(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "no encontrado"})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---------- helpers ----------

func lookup(w http.ResponseWriter, r *http.Request) (table, bool) {
	t, ok := tables[r.PathValue("tabla")]
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "tabla desconocida"})
	}
	return t, ok
}

func pathID(w http.ResponseWriter, r *http.Request) (int, bool) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return 0, false
	}
	return id, true
}

func sel(s string) string {
	if s == "" {
		return "*"
	}
	return s
}

// one responde con un solo registro (por llave primaria).
func one(w http.ResponseWriter, t table, id, status int) {
	rows, err := queryMaps("SELECT "+sel(t.oneSel)+" FROM "+t.name+" WHERE "+t.pk+" = ?", id)
	if err != nil {
		fail(w, err)
		return
	}
	if len(rows) == 0 {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "no encontrado"})
		return
	}
	writeJSON(w, status, rows[0])
}

// body lee el JSON y devuelve solo columnas permitidas, en orden estable.
func body(w http.ResponseWriter, r *http.Request, t table) (cols []string, vals []any, ok bool) {
	var in map[string]any
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 10<<20))
	dec.UseNumber()
	if err := dec.Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido: " + err.Error()})
		return nil, nil, false
	}
	for k := range in {
		if !slices.Contains(t.cols, k) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "columna no permitida: " + k})
			return nil, nil, false
		}
	}
	for _, c := range t.cols {
		if v, has := in[c]; has {
			cols = append(cols, c)
			vals = append(vals, v)
		}
	}
	if len(cols) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "el JSON no trae columnas"})
		return nil, nil, false
	}
	return cols, vals, true
}

// queryMaps ejecuta un SELECT y devuelve cada fila como objeto JSON.
func queryMaps(q string, args ...any) ([]map[string]any, error) {
	rows, err := db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	names, _ := rows.Columns()
	types, _ := rows.ColumnTypes()

	out := []map[string]any{}
	for rows.Next() {
		vals := make([]sql.NullString, len(names))
		ptrs := make([]any, len(names))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		row := map[string]any{}
		for i, n := range names {
			switch {
			case !vals[i].Valid:
				row[n] = nil
			case strings.Contains(types[i].DatabaseTypeName(), "INT") || types[i].DatabaseTypeName() == "YEAR":
				num, _ := strconv.ParseInt(vals[i].String, 10, 64)
				row[n] = num
			default:
				row[n] = vals[i].String
			}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// fail traduce errores de MySQL a un código HTTP y muestra el mensaje original de la base de datos.
func fail(w http.ResponseWriter, err error) {
	var me *mysql.MySQLError
	if errors.As(err, &me) {
		status := http.StatusBadRequest
		switch me.Number {
		case 1062, 1451: // UNIQUE duplicado / registro con dependientes
			status = http.StatusConflict
		case 1054, 1064, 1146: // errores nuestros, no del cliente
			status = http.StatusInternalServerError
		}
		writeJSON(w, status, map[string]any{"error": me.Message, "mysql_code": me.Number})
		return
	}
	log.Printf("error: %v", err)
	writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "error interno"})
}

func cors(next http.Handler) http.Handler {
	origin := env("CORS_ORIGIN", "*")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions { // preflight: responder y no pasar a las rutas
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
