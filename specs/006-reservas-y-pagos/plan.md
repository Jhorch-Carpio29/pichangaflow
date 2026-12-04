# Implementation Plan: Reservas y pagos

**Branch**: `006-reservas-y-pagos` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-reservas-y-pagos/spec.md`

## Summary

El cliente ve la disponibilidad sin cuenta, separa uno o varios turnos seguidos, paga con el QR del complejo y sube la captura; el cajero la verifica. La disponibilidad reutiliza `calcularTurnos` de la 005, ahora con las reservas activas. Dos candados impiden la sobreventa: Upstash Redis frena al segundo usuario y la restricción `EXCLUDE` de PostgreSQL es la verdad final. Un Durable Object por empresa avisa en vivo cada cambio, y un Cron Trigger vence cada minuto las separaciones sin captura.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Se suma `@upstash/redis` en el back

**Storage**: `pf_<subdominio>`: migración 3 (reserva con `EXCLUDE`, pago, devolución e historial). R2 `pichangaflow-archivos` en la carpeta privada `capturas/`. Upstash Redis para candados y la caché de disponibilidad

**Testing**: Vitest con dobles (máquina de estados, reglas de separación, casos de uso), integración con PostgreSQL real (incluida la prueba de 50 separaciones simultáneas), Playwright con axe (separar, pagar, verificar, mis reservas y en vivo entre dos pestañas)

**Target Platform**: Cloudflare Workers con Durable Objects y Cron Triggers; local con `wrangler dev`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Separar y subir captura con p95 ≤ 800 ms (RNF-REN-02); avisos en vivo en menos de 1 s (RNF-REN-04)

**Constraints**: Avisos en vivo sin datos personales; capturas privadas; montos en céntimos; confirmaciones idempotentes

**Scale/Scope**: 13 rutas, 1 WebSocket, 1 tarea programada nueva y 5 pantallas (disponibilidad pública, pago, mis reservas, pagos por verificar y agenda del día)

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código. `base-de-datos.md` ya define Reserva, Pago y Devolución; se suma el historial |
| II. Cada empresa, aislada | Sí | Tablas con RLS; una sala en vivo por empresa; claves de Redis y R2 con el id de la empresa |
| III. Arquitectura limpia | Sí | Máquina de estados y reglas en el dominio; puertos para reservas, candados, avisos en vivo y caché |
| IV. Las cuatro pruebas | Sí | Unitarias, integración con concurrencia real, end-to-end con axe y la de cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Redis `SET NX` + `EXCLUDE USING gist`; céntimos; confirmaciones idempotentes; historial de cada cambio |
| VI. Seguridad y privacidad | Sí | Capturas solo para el dueño, el cajero y el admin; avisos en vivo sin datos personales |
| VII. Gasto mínimo | Sí | Upstash Free, Durable Objects y Cron Triggers dentro del plan gratis |
| VIII. Paneles claros | Sí | "Pagos por verificar" y "Agenda del día" del cajero; "Mis reservas" del cliente |

Resultado: pasa.

## Project Structure

```text
db/migrations/tenant/            Migración 3

apps/api/src/
├── domain/reservas/             Estados, reglas para separar, cancelar y reprogramar
├── application/
│   ├── puertos/reservas.ts      Reservas, candados, sala en vivo, caché de disponibilidad
│   └── casos-de-uso/reservas/   Disponibilidad, separar, pagar, verificar, mis reservas, vencer
├── infrastructure/
│   ├── base-de-datos/           Repositorio de reservas
│   ├── redis/                   Candados y caché con Upstash
│   └── en-vivo/                 Durable Object `SalaEmpresa` y su adaptador
└── interface/http/rutas/        reservas, pagos, agenda, disponibilidad y en-vivo

apps/web/src/
├── app/complejo/[subdominio]/
│   ├── reservar/                Separa al volver de ingresar
│   ├── cuenta/reservas/         Mis reservas y pago de una reserva
│   └── panel/pagos, panel/agenda
└── modulos/reservas/            Disponibilidad, pago, mis reservas, verificación y conexión en vivo
```

**Structure Decision**: La disponibilidad pública vive en la página del complejo (005) y reemplaza el aviso "Muy pronto podrás reservar". El plano en modo lectura de la 005 se vuelve el mapa en vivo.

## Tareas manuales

- Crear una base gratuita en Upstash Redis y cargar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` como secretos del back (en local son opcionales).

## Complexity Tracking

Sin violaciones.
