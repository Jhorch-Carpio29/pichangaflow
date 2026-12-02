# Contrato: API de acceso y empresas

Los errores responden `{ "codigo": "...", "mensaje": "..." }`. El mensaje siempre se puede mostrar al usuario.

## Acceso

| Ruta | Sesión | Éxito | Errores |
|---|---|---|---|
| `POST /api/acceso/ingresar` | No | 200 y cookie `pf_sesion` | 401 credenciales · 429 bloqueado |
| `POST /api/acceso/salir` | Sí | 204 y cookie borrada | — |
| `GET /api/acceso/sesion` | Sí | 200 con `{ nombre, correo }` | 401 |

## Empresas (solo Admin Global, desde `admin.`)

| Ruta | Éxito | Errores |
|---|---|---|
| `GET /api/empresas?buscar=` | 200 con la lista | 401 |
| `GET /api/planes` | 200 con la lista | 401 |
| `POST /api/empresas` | 201 con la empresa | 409 duplicado · 422 datos |
| `GET /api/empresas/:id` | 200 | 404 |
| `PATCH /api/empresas/:id` | 200 | 404 · 409 · 422 |
| `POST /api/empresas/:id/reintentar` | 200 | 404 · 409 |
| `POST /api/empresas/:id/suspender` | 200 | 404 · 409 |
| `POST /api/empresas/:id/reactivar` | 200 | 404 · 409 |

## Empresa por subdominio

`GET /api/empresa-actual` · público

| Código | Cuándo | Cuerpo |
|---|---|---|
| 200 | Activa | `{ nombre, subdominio, colorMarca }` |
| 403 | Suspendida | `{ codigo: "empresa_suspendida", mensaje }` |
| 404 | No existe | `{ codigo: "empresa_no_encontrada", mensaje }` |
| 503 | Falla la base de control | `{ codigo: "servicio_no_disponible", mensaje }` |
