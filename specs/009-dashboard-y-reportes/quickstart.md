# Quickstart: Dashboard y reportes

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 7) y `npm run dev`.
- Un complejo con 2 canchas abiertas de 08:00 a 22:00, productos con stock mínimo, un cajero con turno abierto y un admin.

## Escenarios

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Como cajero, cobrar en mostrador una reserva de 2 h (S/ 100) en la cancha 1 y vender S/ 10 en efectivo | El dashboard del admin muestra la cancha 1 al 14 %, reservas S/ 100, tienda S/ 10, total S/ 110, sin recargar |
| 2 | Un cliente sube una captura de Yape | "Pagos por verificar" sube a 1 en vivo; al confirmarla suma a reservas y a Yape |
| 3 | Bajar un producto a su stock mínimo | Aparece en "Stock bajo" con enlace a Inventario |
| 4 | En Reportes, últimos 30 días agrupado por semana | Barras por semana (las vacías en cero) cuya suma es el total |
| 5 | Filtrar por Yape | Solo lo cobrado en Yape; se ve el filtro activo |
| 6 | Descargar el CSV y abrirlo en Excel | Mismas cifras, tildes bien, montos con 2 decimales |
| 7 | Imprimir | Página con complejo, rango y filtros, sin menú |
| 8 | Elegir del 2026-01-01 al 2027-06-01 | Pide un rango de 366 días o menos |
| 9 | Abrir Clientes y ordenar por inasistencias | El cliente que faltó sale primero con su número |
| 10 | Rechazar un pago como cajero y abrir Auditoría filtrando por ese cajero | Se ve "Rechazó un pago" con fecha, hora y motivo |
| 11 | Como cajero o garitero abrir `/api/reportes/hoy` o `/api/auditoria` | 403 |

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
