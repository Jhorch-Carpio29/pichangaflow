# Data Model: Empresas y subdominios

## Base de control

| Tabla | Campos principales | Reglas |
|---|---|---|
| `usuario` | `id`, `correo`, `hash_clave`, `nombre`, `es_admin_global`, `creado_en` | Correo único y en minúsculas |
| `sesion` | `hash_token`, `usuario_id`, `vence_en`, `creado_en` | Dura 12 h. Se borra al cerrar sesión |
| `intento_ingreso` | `id`, `correo`, `ip`, `creado_en` | Se cuentan los de los últimos 15 min |
| `plan` | `id`, `nombre`, `max_canchas`, `max_personal` | Se carga con planes iniciales |
| `empresa` | `id`, `nombre`, `ruc`, `subdominio`, `estado`, `plan_id`, `nombre_base`, `color_marca`, `creado_en` | Subdominio y RUC únicos |
| `version_migracion` | `empresa_id`, `version`, `aplicada_en` | Una fila por empresa y versión |
| `auditoria_global` | `id`, `usuario_id`, `accion`, `antes`, `despues`, `ip`, `creado_en` | Solo inserción, protegida con un disparador |

## Estados de una empresa

| Desde | Hacia | Cuándo |
|---|---|---|
| — | `preparando` | Se guarda el alta |
| `preparando` | `activa` | La base quedó lista |
| `preparando` | `con_error` | Falló la preparación |
| `con_error` | `activa` | El reintento funcionó |
| `activa` | `suspendida` | El Admin Global la suspende |
| `suspendida` | `activa` | El Admin Global la reactiva |

## Base de cada empresa

| Tabla | Campos | Reglas |
|---|---|---|
| `complejo` | `id`, `empresa_id`, `nombre` | RLS forzado por `app.empresa_id`. Es la primera tabla; la 004 la amplía |
