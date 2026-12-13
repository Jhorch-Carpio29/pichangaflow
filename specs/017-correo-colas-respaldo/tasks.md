# Tasks: Correo, colas y respaldo

**Input**: [spec.md](spec.md) y [plan.md](plan.md)

## Fase 1 · Cola de correos (US1)

- [x] T001 [US1] `CorreoEnCola` y `entregarCorreos` en `apps/api/src/infrastructure/correo/cola-correos.ts`
- [x] T002 [US1] Binding `CORREOS` en `entorno.ts`, `abrir-dependencias.ts`, `index.ts` y `apps/api/wrangler.jsonc`
- [x] T003 [P] [US1] Pruebas unitarias en `tests/pruebas-unitarias/api/cola-correos.test.ts`

## Fase 2 · Respaldo (US2 y US3)

- [x] T004 [US2] `infra/respaldo.sh`: lista las bases, `pg_dump`, restaura en `pfprueba_…` y compara
- [x] T005 [US2] `.github/workflows/respaldo.yml`: diario a las 08:00 UTC y a mano; sube a R2

## Fase 3 · Guía (US4)

- [x] T006 Sección 17 de `infra/README.md`: cola, bucket, regla de 30 días, DMARC, prueba de correo real y restauración a mano
- [x] T007 Actualizar `.specify/memory/arquitectura.md` (cola y respaldo como quedaron)

## Fase 4 · Cierre

- [x] T008 Verificar, pruebas unitarias y e2e, commit y push
- [ ] T009 [MANUAL] Crear la cola y el bucket ANTES de unir el PR; luego lanzar el respaldo a mano y probar un correo real
