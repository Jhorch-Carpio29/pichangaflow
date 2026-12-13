# Implementation Plan: Prueba de carga en vivo

**Branch**: `018-prueba-de-carga` | **Spec**: [spec.md](spec.md)

## Summary

Script de preparación y limpieza (Node, en `apps/api/scripts`), escenario de k6 con su panel web y una guía para que el equipo la corra y la mire en vivo. Sin cambios en el back.

## Technical Context

- **k6** con `K6_WEB_DASHBOARD=true`: panel en `localhost:5665` y exportación a HTML.
- **Sesiones**: el ingreso exige Turnstile, así que el script crea la sesión directamente (misma huella SHA-256 que usa el back) y guarda los tokens en `tests/pruebas-de-carga/sesiones.json` (ignorado por git).
- **Presupuesto** (planes gratis): 1 min → 50, 1 min → 200, 1 min → 500, 2 min en 500, 1 min → 0, con 2–4 s de pausa entre acciones: unas 60 000 peticiones.

## Diseño

| Pieza | Archivo | Qué hace |
|---|---|---|
| Preparar y limpiar | `apps/api/scripts/carga.ts` | Clientes `carga-N@carga.pichangaflow.test` confirmados, con sesión de 1 día; limpieza de usuarios, sesiones y reservas |
| Escenario | `tests/pruebas-de-carga/reservas.js` | Disponibilidad de un día (rota entre 7) y separación del primer turno libre; métricas propias y corte al 10 % de errores |
| Guía | `tests/pruebas-de-carga/README.md` | Pasos, qué mirar en vivo y cómo leer el resultado |

## Constitution Check

- Datos reales: el script solo actúa sobre subdominios `carga…` y usuarios `@carga.pichangaflow.test`.
- Costo: dentro de lo gratis; la prueba se corre cerca de las 18:00 de Lima (la cuota se reinicia a las 19:00).
- Seguridad: los tokens no se suben; el límite por IP se vuelve a prender al terminar.
