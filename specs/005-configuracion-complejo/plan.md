# Implementation Plan: Configuración del complejo y canchas

**Branch**: `005-configuracion-complejo` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-configuracion-complejo/spec.md`

## Summary

El Admin de empresa configura su complejo desde su panel: marca, perfil, canchas en un plano, horario, tarifas, feriados, cierres, bloqueos, políticas y medios de pago. La marca vive en la base de control para que el ingreso y los correos la usen sin abrir otra base. Lo demás vive en la base de la empresa. Una función pura del dominio calcula los turnos de un día con su precio y su estado; las reservas la reutilizarán. La página pública del complejo lee una copia armada en Workers KV, y las imágenes van a R2 y se sirven desde el back.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Se suma `leaflet` (mapa de ubicación) en el front

**Storage**: `pf_control`: migración 3 (logo y feriados nacionales). `pf_<subdominio>`: migración 2 (perfil, canchas, horario, tarifas, cierres, bloqueos, políticas, medios de pago y auditoría). R2 `pichangaflow-archivos` para imágenes. KV `pichangaflow-config` para lo público

**Testing**: Vitest con dobles (dominio y casos de uso), integración con PostgreSQL real (RLS y migraciones), Playwright con axe (panel, plano y página pública)

**Target Platform**: Cloudflare Workers; local con `*.localhost` y `wrangler dev`, que simula R2, KV y el cron

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Página pública en menos de 2 s en 4G, sin abrir la base de la empresa en cada visita

**Constraints**: Logo de hasta 2 MB; fotos reducidas a 1600 px en el navegador; claves de R2 y KV con el id de la empresa; Nager.Date puede fallar sin romper nada

**Scale/Scope**: 36 rutas, 1 tarea programada y 6 pantallas del Admin de empresa más la página pública

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec y plan antes del código. Se actualiza `base-de-datos.md` (feriados nacionales en control, `dia_especial`, `politica`, `medio_pago`) y `arquitectura.md` (R2 servido por el back) antes de programar |
| II. Cada empresa, aislada | Sí | Tablas con RLS en la base de la empresa; claves de R2 y KV con el id de la empresa; solo el feriado nacional es común |
| III. Arquitectura limpia | Sí | Turnos y contraste en el dominio; puertos nuevos para configuración, archivos, caché pública y feriados |
| IV. Las cuatro pruebas | Sí | Unitarias del cálculo de turnos, integración de RLS y migraciones, end-to-end con axe y la prueba de cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Precios en céntimos enteros; el cálculo de turnos se prueba con feriados, cierres, bloqueos y medianoche |
| VI. Seguridad y privacidad | Sí | Solo AE cambia; la página pública no expone políticas, personal ni medios de pago; tipo real de cada imagen validado en el back |
| VII. Gasto mínimo | Sí | R2, KV y Cron Triggers dentro de la cuota gratis; mapa sin tarjeta; reducción de fotos en el navegador |
| VIII. Paneles claros | Sí | Grupo "Mi complejo" en el menú del Admin de empresa, con la misma plantilla |

Resultado: pasa.

## Project Structure

### Documentation (this feature)

```text
specs/005-configuracion-complejo/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md
├── contracts/api.md
└── checklists/requirements.md
```

### Source Code

```text
db/migrations/
├── control/                     Migración 3
└── tenant/                      Migración 2

apps/api/src/
├── domain/complejo/             Turnos, tarifas sin cruces, contraste, políticas
├── application/
│   ├── puertos/complejo.ts      Configuración, archivos, caché pública y feriados
│   └── casos-de-uso/complejo/   Perfil y marca, canchas, horario y tarifas,
│                                calendario, políticas y pagos, público
├── infrastructure/
│   ├── base-de-datos/           Conexión de empresa con RLS y repositorio
│   ├── archivos/                Adaptador de R2
│   ├── cache/                   Adaptador de KV
│   └── feriados/                Adaptador de Nager.Date
└── interface/
    ├── http/rutas/              complejo, canchas, calendario, pagos, público, archivos
    └── programadas.ts           Carga diaria de feriados

apps/web/src/
├── app/complejo/[subdominio]/
│   ├── page.tsx                 Página pública
│   └── panel/                   perfil, canchas, horarios, calendario, politicas
└── modulos/complejo/
    ├── perfil/                  Marca, datos, fotos y mapa
    ├── canchas/                 Lista, formulario y plano
    ├── horarios/                Horario por día y tarifas
    ├── calendario/              Feriados, cierres y bloqueos
    ├── politicas/               Políticas y medios de pago
    └── publico/                 Página del complejo

packages/shared/                 Esquemas zod compartidos de la configuración
```

**Structure Decision**: Todo el módulo vive en `complejo` tanto en el back como en el front. El plano es un solo componente con modo edición y modo lectura, para reutilizarlo en las reservas.

## Tareas manuales

- Crear el bucket R2 `pichangaflow-archivos` y el espacio KV `pichangaflow-config` en Cloudflare, y pasar el id del KV.

## Complexity Tracking

Sin violaciones.
