# Implementation Plan: Pruebas de carga

**Branch**: `014-pruebas-de-carga` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

1. **Preparación**: script `apps/api/scripts/preparar-carga.ts` que crea N clientes de prueba en la base de control y el complejo de prueba `carga` (idempotente, `on conflict do nothing`) con la contraseña de `CLAVE_CARGA`.
2. **k6**: `tests/pruebas-de-carga/comun.js` (dirección, host del complejo, ingreso, turnos libres), `misma-hora.js` y `mezcla.js`. El host del complejo viaja en `X-Forwarded-Host`, que el back acepta en local (`CONFIAR_HOST_REENVIADO`).
3. **Limpieza**: el `teardown` de cada escenario cancela las separaciones que quedaron, así se puede repetir.

## Technical Context

**Language/Version**: JavaScript de k6; TypeScript para la preparación
**Primary Dependencies**: imagen Docker `grafana/k6`; nada nuevo en npm.
**Storage**: sin cambios; solo filas de `usuario` con correo `@pfprueba.pe`.
**Testing**: los umbrales de k6 son la prueba; el script de preparación se revisa con tipos y lint.
**Target Platform**: local (`wrangler dev`) hoy; staging de la demo después.
**Performance Goals**: lecturas p95 ≤ 300 ms, escrituras p95 ≤ 800 ms, errores < 1 %.
**Constraints**: no gastar: en local solo el perfil humo; los perfiles grandes requieren la infraestructura de la demo.
**Scale/Scope**: 1 script, 3 archivos de k6, 1 README.

## Constitution Check

- Pruebas: cubre la prueba de carga que exige la constitución antes de la demo. ✅
- Costos: nada pagado hasta la demo. ✅
- Seguridad: sin contraseñas en el repositorio; las cuentas de prueba usan un dominio reservado. ✅

## Project Structure

```text
apps/api/scripts/preparar-carga.ts     cuentas de cliente de prueba
tests/pruebas-de-carga/comun.js        configuración, ingreso y turnos libres
tests/pruebas-de-carga/misma-hora.js   RNF-CAR-02
tests/pruebas-de-carga/mezcla.js       RNF-CAR-01, 03, RNF-REN-01 y 02
tests/pruebas-de-carga/README.md       cómo correrlas y resultados
```
