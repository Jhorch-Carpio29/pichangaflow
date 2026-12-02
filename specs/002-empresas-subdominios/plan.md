# Implementation Plan: Empresas y subdominios

**Branch**: `002-empresas-subdominios` | **Date**: 2026-11-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-empresas-subdominios/spec.md`

## Summary

Agregar el ingreso del Admin Global, el alta de empresas con base propia, la gestión de empresas y el reconocimiento por subdominio. El back mantiene sus cuatro capas: cada servicio externo entra por un puerto. El front separa cada módulo en `src/modulos/`.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las de la 001 más Drizzle ORM, TanStack Query y tsx (solo para comandos)

**Storage**: Neon PostgreSQL 17: `pf_control` y `pf_<subdominio>`

**Testing**: Vitest con dobles en memoria, integración con PostgreSQL real y Playwright con axe

**Target Platform**: Local con `*.localhost`. Cloudflare Workers en el despliegue

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Alta de empresa ≤ 2 min (RNF-MT-01)

**Constraints**: Sin sistema de archivos en el back · la empresa se resuelve solo por subdominio · sesión en cookie `HttpOnly`

**Scale/Scope**: 12 rutas de API, 7 pantallas y al menos 50 empresas (RNF-MT-04)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec aprobada. `base-de-datos.md` y `tecnologias.md` se actualizan antes del código |
| II. Cada empresa, aislada | Sí | Base por empresa, RLS forzado y prueba de aislamiento |
| III. Arquitectura limpia | Sí | Puertos para datos, hash y aprovisionamiento. Regla de capas en CI |
| IV. Las cuatro pruebas | Sí | Unitarias, integración y end-to-end. La carga llega con las reservas |
| V. Reservas y dinero | No aplica aún | Sin dinero en esta funcionalidad |
| VI. Seguridad y privacidad | Sí | PBKDF2, cookie segura, bloqueo de intentos, validación de rol y auditoría |
| VII. Gasto mínimo | Sí | Todo gratis, sin servicios nuevos |
| VIII. Paneles claros | Sí | Plantilla de la 001, español y accesibilidad. El tiempo real no aplica aquí |

Resultado: pasa, antes y después del diseño.

## Project Structure

### Documentation (this feature)

```text
specs/002-empresas-subdominios/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
├── contracts/api.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
db/migrations/
├── control/                     Migraciones de pf_control
└── tenant/                      Migraciones de cada empresa

packages/shared/src/
├── empresa/                     Esquemas y reglas compartidas
└── subdominio/                  Lectura del subdominio

apps/api/
├── scripts/                     migrar y crear-admin
└── src/
    ├── domain/
    │   ├── acceso/              Bloqueo y vigencia de sesión
    │   ├── empresa/             Empresa y sus estados
    │   └── errores.ts
    ├── application/
    │   ├── puertos/
    │   └── casos-de-uso/{acceso,empresas}/
    ├── infrastructure/
    │   ├── base-de-datos/       Esquema, repositorios, migrador, aprovisionador
    │   └── seguridad/           PBKDF2 y tokens
    └── interface/http/
        ├── middleware/          Sesión de admin y empresa por subdominio
        └── rutas/

apps/web/src/
├── proxy.ts                     Dirige cada subdominio a su sección
├── app/
│   ├── global/                  Panel del Admin Global
│   └── complejo/[subdominio]/   Página de cada empresa
└── modulos/
    ├── acceso/
    ├── empresas/
    └── complejo/
```

**Structure Decision**: Cada caso de uso es un archivo pequeño. Las rutas solo traducen HTTP. En el front, `components/` guarda piezas generales y `modulos/` guarda lo propio de cada área.

## Complexity Tracking

Sin violaciones.
