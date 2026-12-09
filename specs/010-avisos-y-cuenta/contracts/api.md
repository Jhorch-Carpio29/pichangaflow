# Contrato de la API: Avisos y cuenta del cliente

Todas las rutas piden sesión y responden `cache-control: no-store`. Los errores usan `{ codigo, mensaje }` como en las features anteriores.

## Avisos (cualquier rol de la empresa del subdominio)

| Método y ruta | Cuerpo / consulta | Respuesta |
|---|---|---|
| `GET /api/avisos` | `?antesDe=<id>` | `{ avisos: [{ id, tipo, texto, enlace, creadoEn, leido }], hayMas }` (20) |
| `GET /api/avisos/sin-leer` | | `{ total }` (máximo 100) |
| `POST /api/avisos/{id}/leido` | | 204 |
| `POST /api/avisos/leidos` | | 204 (marca todo lo visible hasta ahora) |

Mensaje en vivo nuevo: `{ tipo: "avisos", para: "caja" | "admin" | <uuid> }`.

## Cuenta del cliente (cualquier usuario con sesión; las rutas no dependen del subdominio)

| Método y ruta | Cuerpo / consulta | Respuesta |
|---|---|---|
| `GET /api/cuenta/perfil` | | `{ nombre, dni, celular, correo, correoPendiente }` |
| `PUT /api/cuenta/perfil` | `{ nombre, dni?, celular? }` | perfil (422 `datos_invalidos`) |
| `POST /api/cuenta/correo` | `{ correo }` | 202 (409 `correo_en_uso`) |
| (confirmación del correo) | | Se usa la página `/enlace?token=…` con el tipo `cambio_correo`: `POST /api/acceso/enlace` cambia el correo y cierra las sesiones (409 `correo_en_uso` si otro lo tomó antes) |
| `PUT /api/cuenta/clave` | `{ actual, nueva }` | 204 (403 `clave_incorrecta`) |
| `GET /api/cuenta/historial` | `?empresaId&anio&antesDe=<inicio>\|<id>` | `{ filas: [{ id, empresa: { id, nombre, subdominio, disponible }, cancha, inicio, fin, monto, estado, medio }], siguiente, faltan: [nombres] }` |
| `GET /api/cuenta/complejos` | | `[{ id, nombre, subdominio, logoUrl, favorito }]` |
| `PUT` / `DELETE /api/cuenta/favoritos/{empresaId}` | | 204 |
| `GET /api/cuenta/mis-datos` | | JSON descargable (`content-disposition: attachment`) |
| `POST /api/cuenta/eliminar` | `{ clave }` | 204, o 409 `tiene_pendientes` con `{ pendientes: [...] }`, o 409 `es_personal` |
