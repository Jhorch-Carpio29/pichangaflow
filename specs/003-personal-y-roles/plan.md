# Implementation Plan: Personal, clientes y roles

**Branch**: `003-personal-y-roles` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-personal-y-roles/spec.md`

## Summary

Generalizar el acceso de la 002 a los 5 roles. La sesión guarda la dirección donde nació. El rol se calcula en cada petición a partir del usuario, su membresía y el subdominio. Las invitaciones, confirmaciones y recuperaciones comparten un solo mecanismo de tokens de un solo uso, y los correos salen por un puerto con adaptador de consola en local.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las de la 002. No se agregan nuevas

**Storage**: `pf_control`: migración 2 con membresía, token de acceso y nuevos campos de usuario y sesión

**Testing**: Vitest con dobles, integración con PostgreSQL real y Playwright con axe

**Target Platform**: Local con `*.localhost`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Validar la sesión con una sola consulta por petición

**Constraints**: Contraseñas y tokens nunca en registros, salvo el enlace del envío local (RNF-PRI-04)

**Scale/Scope**: 11 rutas nuevas y 9 pantallas

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec y plan antes del código. `base-de-datos.md` ya lista Membresía y Token de acceso |
| II. Cada empresa, aislada | Sí | El rol vale solo en el subdominio de su empresa y la cookie no cruza direcciones |
| III. Arquitectura limpia | Sí | Puertos nuevos: tokens de acceso, membresías y correo |
| IV. Las cuatro pruebas | Sí | Unitarias, integración y end-to-end, con la prueba de cada rol contra cada ruta |
| V. Reservas y dinero | No aplica | — |
| VI. Seguridad y privacidad | Sí | Tokens con hash, mensajes que no revelan cuentas, consentimiento y cierre inmediato |
| VII. Gasto mínimo | Sí | Sin servicios nuevos |
| VIII. Paneles claros | Sí | Misma plantilla y menús por rol |

Resultado: pasa.

## Project Structure

```text
db/migrations/control/           Migración 2

apps/api/src/
├── domain/acceso/               Roles, permisos y vigencias
├── application/
│   ├── puertos/                 Tokens de acceso, membresías y correo
│   └── casos-de-uso/
│       ├── acceso/              Ingreso, registro, enlaces y sesiones
│       └── personal/            Invitar, listar y desactivar
├── infrastructure/
│   ├── base-de-datos/           Repositorios nuevos
│   └── correo/                  Adaptador de consola
└── interface/http/rutas/        acceso, cuentas y personal

apps/web/src/
├── app/complejo/[subdominio]/   ingresar, registrarse, recuperar, enlace, panel y cuenta
├── app/global/                  recuperar y enlace del Admin Global
└── modulos/
    ├── acceso/                  Formularios compartidos y panel por rol
    └── personal/                Lista e invitación
```

**Structure Decision**: Los formularios de acceso se escriben una sola vez y se usan en el panel global y en cada complejo.

## Complexity Tracking

Sin violaciones.
