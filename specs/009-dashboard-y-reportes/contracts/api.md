# Contrato: API de dashboard y reportes

Se suma a [la API de la 008](../../008-eventos-y-cochera/contracts/api.md). Errores con `{ codigo, mensaje }`. Todas las rutas van en la dirección del complejo, piden sesión y son **solo del Admin de empresa (AE)**: los demás roles reciben 403 y sin sesión 401.

| Ruta | Éxito | Errores |
|---|---|---|
| `GET /api/reportes/hoy` | 200 con el resumen del día | — |
| `GET /api/reportes/ingresos?desde=&hasta=&agrupar=&canchaId=&medio=&usuarioId=` | 200 con los periodos (incluidos los de cero) y el total | 422 rango inválido o de más de 366 días |
| `GET /api/reportes/ocupacion?desde=&hasta=&canchaId=` | 200 con las celdas día de la semana × hora | 422 |
| `GET /api/reportes/rankings?desde=&hasta=&canchaId=&medio=&usuarioId=` | 200 con canchas y productos más vendidos | 422 |
| `GET /api/reportes/clientes?buscar=&orden=&pagina=` | 200 con `{ filas, total, pagina }` (`orden`: `reservas` · `gasto` · `ultimaVisita` · `inasistencias`, de mayor a menor) | 422 |
| `GET /api/auditoria?desde=&hasta=&usuarioId=&accion=&antesDe=` | 200 con `{ filas, hayMas, personas }` (`personas`: quiénes aparecen, para el filtro) | 422 |

Un filtro que no aplica a un reporte se ignora (por ejemplo, `medio` en la ocupación). El CSV y la impresión no tienen rutas propias: se arman en el navegador con estas respuestas.
