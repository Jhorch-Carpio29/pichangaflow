# Implementation Plan: Panel global de la plataforma

**Branch**: `012-panel-global` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

Todo lo del Admin Global vive en la base de control, así el panel no abre la base de ninguna empresa (RNF-CAR):

1. **Actividad**: al crear una reserva (en línea o en mostrador) o cobrar una venta, el caso de uso suma 1 reserva o el monto en `actividad_diaria` de control con un `insert ... on conflict do update` (un solo viaje). Si falla, se registra en el log y la operación sigue.
2. **Panel global**: una consulta agrupa `actividad_diaria` y `uso_chatbot` (fila `*` por empresa) por hoy y por mes; otra trae las altas fallidas de 7 días de `auditoria_global`.
3. **Auditoría**: lectura paginada por `id` descendente con filtros, unida a `usuario` para el nombre.
4. **Planes y suscripciones**: `plan` gana `precio_mensual`; `empresa` gana `pagada_hasta`; tabla `pago_suscripcion`. El aviso de 7 días corre en la tarea diaria existente (`0 11 * * *`).
5. **Conocimiento general**: tabla `conocimiento_global` en control; el chatbot de cada complejo la suma al contexto. El robot del panel global usa el mismo asistente con un contexto del rol `admin_global` y su propio límite en `uso_chatbot_global`.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior
**Primary Dependencies**: Las actuales; nada nuevo.
**Storage**: control, migración 6 (ver [data-model.md](data-model.md)).
**Testing**: Vitest (reglas de meses y estado de suscripción, contexto global sin datos de personas, matriz de roles en todas las rutas nuevas, límite de personal); integración con PostgreSQL (contador atómico con pedidos a la vez, pago que corre el vencimiento); Playwright con axe (panel, auditoría, planes y pagos, conocimiento general, robot global).
**Target Platform**: Cloudflare Workers + Neon
**Project Type**: Aplicación web en monorepo
**Performance Goals**: panel global < 1 s con 200 empresas (SC-001): dos consultas agrupadas con índices por fecha.
**Constraints**: ninguna petición recorre las bases de las empresas; la cuenta de actividad nunca hace fallar una reserva o venta.
**Scale/Scope**: 5 pantallas del panel global (4 nuevas, 1 renovada) y ~14 rutas.

## Constitution Check

- Capas: dominio (meses, estado de suscripción, contexto global) → aplicación (casos de uso y puertos) → infraestructura (Postgres) → interfaz (rutas). Revisado con depcruise. ✅
- Multiempresa: datos globales solo en control; nada nuevo en las bases de empresa. ✅
- Seguridad: todas las rutas con `exigirSesion(["admin_global"])`; auditoría de cada cambio. ✅
- Calidad: pruebas por rol, cobertura ≥ 90 %, e2e con axe. ✅
- Costo: sin servicios nuevos; el robot global usa la misma cuota de Workers AI con límite propio. ✅

## Project Structure

```text
db/migrations/control/index.ts                 # v6 panel_global
packages/shared/src/plataforma/index.ts        # esquemas de panel, auditoría, planes, pagos
apps/api/src/domain/plataforma/plataforma.ts   # meses, estado de suscripción
apps/api/src/application/puertos/plataforma.ts
apps/api/src/application/casos-de-uso/plataforma/  # panel, auditoria, planes, suscripciones, conocimiento
apps/api/src/infrastructure/base-de-datos/repositorio-plataforma.ts
apps/api/src/interface/http/rutas/plataforma.ts
apps/web/src/modulos/plataforma/               # pantallas del panel global
```
