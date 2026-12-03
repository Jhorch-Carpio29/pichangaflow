# Implementation Plan: Despliegue en Cloudflare

**Branch**: `004-despliegue-cloudflare` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-despliegue-cloudflare/spec.md`

## Summary

Publicar el front con OpenNext y el back con Wrangler en `pichangaflow.online`, conectar Hyperdrive a la base de control, enviar correos reales con Resend, proteger los formularios con Turnstile y automatizar la publicación desde GitHub Actions. Las decisiones están en [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 5 · Node.js 24

**Primary Dependencies**: `@opennextjs/cloudflare` 1.20, Wrangler 4

**Storage**: Hyperdrive → `pf_control`; conexión directa a las bases de empresa

**Testing**: Las pruebas existentes, más pruebas del adaptador de correo y de Turnstile con dobles, y una prueba de humo contra el sitio publicado

**Target Platform**: Cloudflare Workers (plan Free fuera de la demo)

**Project Type**: Aplicación web en monorepo

**Performance Goals**: LCP ≤ 2.5 s en 4G · publicación ≤ 15 min

**Constraints**: Worker del front ≤ 3 MiB comprimido · 100,000 consultas al día en Hyperdrive Free · sin secretos en el repositorio

**Scale/Scope**: 2 Workers, 4 rutas, 3 secretos por Worker, 1 trabajo nuevo de CI

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | `arquitectura.md` y `tecnologias.md` se actualizan antes del código |
| II. Cada empresa, aislada | Sí | La empresa se sigue reconociendo por el `Host` real. Se apaga la confianza en el host reenviado |
| III. Arquitectura limpia | Sí | Correo y Turnstile entran por puertos con adaptadores |
| IV. Las cuatro pruebas | Sí | Se suma una prueba de humo después de cada publicación |
| V. Reservas y dinero | No aplica | — |
| VI. Seguridad y privacidad | Sí | HTTPS, HSTS, WAF, límite de peticiones, Turnstile, Access y secretos |
| VII. Gasto mínimo | Sí | Todo en planes gratis. Solo el dominio cuesta |
| VIII. Paneles claros | Sí | Sin cambios de interfaz, salvo el widget de Turnstile |

Resultado: pasa.

## Project Structure

```text
apps/web/
├── open-next.config.ts
└── wrangler.jsonc               Worker del front y sus rutas

apps/api/
├── wrangler.jsonc               Rutas /api/*, Hyperdrive y variables
└── src/
    ├── application/puertos/     Verificador anti-bots
    └── infrastructure/
        ├── correo/              Adaptador de Resend y plantilla de la marca
        └── seguridad/           Verificación de Turnstile

.github/workflows/ci.yml         Trabajo "publicar"
infra/README.md                  Pasos manuales en Cloudflare, Neon, Resend y GitHub
```

**Structure Decision**: Lo que se configura en paneles queda documentado en `infra/README.md`, paso por paso, para poder repetirlo.

## Complexity Tracking

Sin violaciones.
