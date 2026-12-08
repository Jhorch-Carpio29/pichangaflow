# Implementation Plan: Eventos y cochera

**Branch**: `008-eventos-y-cochera` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-eventos-y-cochera/spec.md`

## Summary

Un evento es un alquiler por días que, al aprobarse, aparta sus días insertando reservas de origen "evento" por cada cancha: la misma restricción de la 006 impide cualquier cruce. Sus pagos entran al turno de caja de quien cobra (007) y la tarea programada de cada minuto vence los adelantos impagos y finaliza los eventos pasados. Los conciertos generan entradas con código aleatorio que el garitero valida con una sola operación atómica. La cochera cuenta vehículos adentro con un candado sobre su configuración y cobra la salida en el turno del garitero. Todo cambio llega en vivo por la sala de la empresa.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Se suma `qrcode` en el front, cargada solo en la pantalla de descarga de entradas. El escáner reutiliza el de la tienda (007) con formato QR

**Storage**: `pf_<subdominio>`: migración 5 (evento, pagos, entradas, registro de ingreso, cochera y estadías; cambios a cancha, política, reserva, devolución, movimiento de caja y comprobante)

**Testing**: Vitest con dobles (total, adelanto, devolución, monto de cochera, transiciones de estado, validación de entradas), integración con PostgreSQL real (10 aprobaciones simultáneas, 20 validaciones simultáneas de la misma entrada, cochera llena con ingresos simultáneos, RLS de las tablas nuevas), Playwright con axe (solicitud, aprobación con choques, pago, entradas, puerta, cochera) y cada rol contra cada ruta

**Target Platform**: Cloudflare Workers con Durable Objects; local con `wrangler dev`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Validar una entrada con p95 ≤ 500 ms (SC-004); avisos en vivo en menos de 1 s (RNF-REN-04)

**Constraints**: Montos en céntimos; cobros, ingresos de cochera y generación de entradas idempotentes; pagos, movimientos y registros de ingreso solo inserción

**Scale/Scope**: 27 rutas y 9 pantallas (solicitar evento, mis eventos, eventos, detalle de evento, entradas, aforo, puerta, cochera y configuración de cochera), más el color morado en disponibilidad y la búsqueda en reservas de hoy

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código. Se actualiza `base-de-datos.md` (código de entrada guardado, tarifa por día, pago de evento) |
| II. Cada empresa, aislada | Sí | Tablas nuevas con RLS forzada en la base de cada empresa; los avisos van por la sala de la empresa y no llevan datos personales |
| III. Arquitectura limpia | Sí | Total, adelanto, devolución, cochera y transiciones en el dominio; puertos para eventos, entradas y cochera |
| IV. Las cuatro pruebas | Sí | Unitarias, integración con concurrencia real, end-to-end con axe y cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Días protegidos por el `EXCLUDE` de reservas; pagos con candado y sin pasar el saldo; entrada de un solo uso con `update … where estado = 'valida'`; cochera con candado; todo en el turno de caja y auditado |
| VI. Seguridad y privacidad | Sí | Códigos de 80 bits no adivinables; el garitero no ve montos de reservas ni datos de pago; el cliente solo ve sus eventos |
| VII. Gasto mínimo | Sí | Sin servicios nuevos: QR y archivo de entradas en el navegador; correo actual; tarea programada existente |
| VIII. Paneles claros | Sí | Puerta y cochera pensadas para el celular, con resultado a pantalla completa en verde o rojo; días de evento en morado |

Resultado: pasa.

## Project Structure

```text
db/migrations/tenant/            Migración 5

packages/shared/src/eventos/     Esquemas de evento, pagos, entradas y puerta
packages/shared/src/cochera/     Esquemas de configuración y estadías

apps/api/src/
├── domain/eventos/              Total, adelanto, devolución, transiciones y validación de entradas
├── domain/cochera/              Monto de la estadía y placa
├── application/
│   ├── puertos/eventos.ts, puertos/cochera.ts
│   └── casos-de-uso/eventos/, cochera/
├── infrastructure/base-de-datos/  Repositorios de eventos y cochera; tarea programada amplía la de la 006
└── interface/http/rutas/        eventos, entradas, puerta y cochera

apps/web/src/
├── app/complejo/[subdominio]/
│   ├── cuenta/eventos/, cuenta/eventos/solicitar/
│   └── panel/eventos/, eventos/solicitudes/, eventos/[id]/, escaner/, cochera/
└── modulos/eventos/, modulos/puerta/, modulos/cochera/
```

**Structure Decision**: Las opciones del menú ya existen para cada rol ("Calendario de eventos", "Solicitudes", "Cochera", "Escáner de entradas", "Solicitar evento", "Mis eventos"). La tarifa por día se edita en "Horarios y tarifas" y la del complejo en "Políticas"; la configuración de la cochera en `/panel/cochera` para el admin y la operación en la misma ruta para el garitero. "Reservas de hoy" reutiliza la agenda con búsqueda y sin acciones.

## Tareas manuales

Ninguna: no hay servicios ni secretos nuevos.

## Complexity Tracking

Sin violaciones.
