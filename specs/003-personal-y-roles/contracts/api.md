# Contrato: API de cuentas y personal

Se suma a [la API de la 002](../../002-empresas-subdominios/contracts/api.md). Los errores siguen el formato `{ codigo, mensaje }`.

## Acceso (en `admin.` y en cada complejo)

| Ruta | Sesión | Éxito |
|---|---|---|
| `POST /api/acceso/ingresar` | No | 200 con `{ nombre, correo, rol }` y cookie |
| `GET /api/acceso/sesion` | Sí | 200 con `{ nombre, correo, rol, correoConfirmado }` |
| `POST /api/acceso/salir` | Sí | 204 |
| `POST /api/acceso/salir-de-todo` | Sí | 204 |
| `POST /api/acceso/recuperar` | No | 202, aunque el correo no exista |
| `GET /api/acceso/enlace?token=` | No | 200 con `{ tipo, correo }` · 410 si venció o se usó |
| `POST /api/acceso/enlace` | No | 200 con `{ token, clave? }`: acepta invitación, confirma o restablece |

## Cuentas de cliente (solo en un complejo)

| Ruta | Éxito |
|---|---|
| `POST /api/cuentas` | 202 con `{ nombre, correo, clave, aceptaDatos }`, aunque el correo exista |

## Personal (solo Admin de empresa, en su complejo)

| Ruta | Éxito | Errores |
|---|---|---|
| `GET /api/personal` | 200 con la lista | 403 |
| `POST /api/personal` | 201 con `{ nombre, correo, dni?, rol }` | 409 ya es personal |
| `POST /api/personal/:id/desactivar` | 200 | 409 si es uno mismo |
| `POST /api/personal/:id/reactivar` | 200 | 404 |
| `POST /api/personal/:id/reenviar` | 200 | 409 si ya activó su cuenta |

## Admin de empresa (solo Admin Global)

| Ruta | Éxito |
|---|---|
| `POST /api/empresas/:id/invitar-admin` | 200 con `{ nombre, correo }` |
