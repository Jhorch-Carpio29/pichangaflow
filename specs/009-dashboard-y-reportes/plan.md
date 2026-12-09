# Implementation Plan: Dashboard y reportes

**Branch**: `009-dashboard-y-reportes` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-dashboard-y-reportes/spec.md`

## Summary

Todo se lee de las tablas que ya existen en la base de cada empresa. Las sumas y los agrupamientos los hace PostgreSQL con consultas de agregación (por día, semana o mes en hora de Lima), apoyadas en índices nuevos sobre las fechas: el Worker solo recibe las filas resumidas. Un "ingreso" es un movimiento de caja que no sea ingreso o egreso manual, más un pago en línea confirmado (que no pasa por caja). El dashboard se recarga solo con los avisos en vivo que ya existen. Los gráficos son SVG propios, sin librerías nuevas. El CSV se arma en el navegador con los mismos datos de la pantalla, y la impresión usa estilos de impresión. Además se completa la auditoría con las acciones que aún no se anotaban: confirmar o rechazar un pago, cancelar una reserva, cambiar tarifas y políticas, y cerrar un turno de caja.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Sin librerías de gráficos: barras y mapa de calor en SVG propio, accesibles y livianos (RNF-REN-08)

**Storage**: `pf_<subdominio>`: migración 7 (solo índices: `movimiento_caja (creado_en)`, `pago (verificado_en) where estado = 'confirmado'`, `venta (creada_en)`, `auditoria (creado_en desc)`, `auditoria (usuario_id, creado_en desc)`, `reserva (usuario_id, cliente_mostrador_id)` para clientes). Los nombres del personal salen de la base de control (membresías de la empresa)

**Testing**: Vitest con dobles (agrupar por periodo, rellenar periodos en cero, ocupación con feriados y bloqueos, rangos inválidos, filtros), integración con PostgreSQL real (sumas exactas contra los turnos de caja, hora de Lima en el borde de medianoche, devoluciones y anulaciones, RLS entre dos empresas, tiempo de un reporte de 366 días con datos sembrados), Playwright con axe (dashboard en vivo, reportes con filtros y CSV, clientes, auditoría) y cada rol contra cada ruta

**Target Platform**: Cloudflare Workers; local con `wrangler dev`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Reporte de 366 días con p95 < 1 s (SC-003); dashboard con p95 ≤ 300 ms (RNF-REN-01); avisos en menos de 1 s (RNF-REN-04)

**Constraints**: Solo lectura salvo las inserciones nuevas de auditoría; montos en céntimos; fechas en `America/Lima`; rango máximo 366 días; listas paginadas de 50 en 50

**Scale/Scope**: 6 rutas y 4 pantallas (Dashboard, Reportes, Clientes, Auditoría)

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código. Se actualiza `base-de-datos.md` (índices y acciones de auditoría) |
| II. Cada empresa, aislada | Sí | Consultas dentro de `enEmpresa` con RLS; los nombres del personal se filtran por la membresía de esa empresa |
| III. Arquitectura limpia | Sí | Periodos, rangos, ocupación y textos de auditoría en el dominio; puerto `RepositorioReportes`; consultas SQL solo en infraestructura |
| IV. Las cuatro pruebas | Sí | Unitarias, integración con datos sembrados, end-to-end con axe y cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Una sola regla de "ingreso" en un lugar, probada contra los turnos de caja; nada se modifica |
| VI. Seguridad y privacidad | Sí | Solo el admin; la auditoría no guarda contraseñas ni capturas; el CSV se genera en el navegador del admin |
| VII. Gasto mínimo | Sí | Sin servicios ni librerías nuevas; sin copiar datos a un almacén aparte |
| VIII. Paneles claros | Sí | Tarjetas con enlace a la pantalla que resuelve cada pendiente; gráficos con valor exacto al pasar o tocar |

Resultado: pasa.

## Project Structure

```text
db/migrations/tenant/            Migración 7: índices

packages/shared/src/reportes/    Esquemas de filtros, resumen del día, ingresos, ocupación, rankings, clientes y auditoría

apps/api/src/
├── domain/reportes/             Rango válido, periodos (día, semana lunes-domingo, mes) y relleno en cero, ocupación, nombre de cada acción
├── application/
│   ├── puertos/reportes.ts
│   └── casos-de-uso/reportes/   verHoy, verIngresos, verOcupacion, verRankings, listarClientes, listarAuditoria
├── infrastructure/base-de-datos/repositorio-reportes.ts   Consultas de agregación
│   (y auditoría nueva en los repositorios de reservas, tarifas, políticas y caja)
└── interface/http/rutas/reportes.ts

apps/web/src/
├── app/complejo/[subdominio]/panel/page.tsx, reportes/, clientes/, auditoria/
├── components/graficos/         Barras y mapa de calor en SVG
└── modulos/reportes/            Dashboard, reportes, clientes, auditoría, CSV e impresión
```

**Structure Decision**: Las opciones ya están en el menú del admin ("Dashboard", "Reportes", "Clientes", "Cierres de caja", "Auditoría"); hoy tres de ellas caen en "Próximamente". `/panel` deja de ser "Próximamente" y pasa a ser el dashboard. "Chatbot" sigue en el menú hasta su feature, donde se cambia por el botón flotante.

## Tareas manuales

Ninguna: no hay servicios ni secretos nuevos. La migración 7 la aplica el CI con `npm run migrar`.

## Complexity Tracking

Sin violaciones.
