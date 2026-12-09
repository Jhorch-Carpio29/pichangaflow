# Quickstart: Dashboard y reportes

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 7) y `npm run dev`.
- Un complejo con 2 canchas abiertas de 08:00 a 22:00, productos con stock mínimo, un cajero con turno abierto y un admin.

## Escenarios

| # | Pasos | Resultado esperado | Prueba automática |
|---|---|---|---|
| 1 | Como cajero, cobrar en mostrador una reserva de 2 h (S/ 120) en la cancha 1 y vender S/ 10 en efectivo | El dashboard del admin muestra la cancha 1 al 13 %, reservas y tienda por separado y el total, sin recargar | `reportes.test.ts` › "una reserva de 2 h hoy deja la cancha Uno al 13 %…"; e2e `reportes.spec.ts` › "el dashboard muestra el día y sube solo…" |
| 2 | Un cliente sube una captura de Yape y caja la confirma | "Pagos por verificar" cambia en vivo; al confirmarla suma a reservas y a Yape | integración `reportes.test.ts` › "los ingresos cuentan caja y pagos en línea por día de Lima…" |
| 3 | Bajar un producto a su stock mínimo | Aparece en "Stock bajo" con enlace a Inventario | integración › "los productos más vendidos no cuentan las ventas anuladas; el dashboard ve stock bajo…" |
| 4 | En Reportes, últimos 30 días agrupado por semana | Barras por semana (las vacías en cero) cuya suma es el total | `reportes.test.ts` › "agrupa por semana con las semanas vacías en cero…"; `reglas-reportes.test.ts` › periodos |
| 5 | Filtrar por Yape | Solo lo cobrado en Yape; se ve el filtro activo | integración › "filtra por medio, persona y cancha"; e2e › "reportes: agrupa por semana, filtra por Yape…" |
| 6 | Descargar el CSV y abrirlo en Excel | Mismas cifras, tildes bien, montos con 2 decimales | `web/csv.test.ts`; e2e › "…descarga el CSV…" |
| 7 | Imprimir | Página con complejo, rango y filtros, sin menú | e2e › "…y deja imprimir" |
| 8 | Elegir del 2026-01-01 al 2027-06-01 | Pide un rango de 366 días o menos | `reglas-reportes.test.ts` › "rechaza el inicio después del fin y más de 366 días" |
| 9 | Abrir Clientes y ordenar por inasistencias | El cliente que faltó sale primero con su número | integración › "los clientes frecuentes suman reservas, gasto e inasistencias…"; e2e › "clientes frecuentes…" |
| 10 | Rechazar un pago como cajero y abrir Auditoría filtrando por ese cajero | Se ve "Rechazó un pago" con fecha, hora y motivo | integración › "rechazar un pago y cancelar una reserva quedan en la auditoría…"; e2e › "auditoría: filtra por persona…" |
| 11 | Como cajero o garitero abrir `/api/reportes/hoy` o `/api/auditoria` | 403 | `rutas-reportes.test.ts` (cada rol contra cada ruta, SC-006) |
| 12 | Un año con 20 000 reservas y 50 000 ventas | Cada reporte en menos de 1 s | integración › "un año con 20 000 reservas y 50 000 ventas se resume en menos de 1 s (SC-003)" |

## Pruebas

```powershell
npm run verificar
```

```powershell
npm run test:unit
```

```powershell
npm run test:integracion
```

```powershell
npm run test:e2e
```
