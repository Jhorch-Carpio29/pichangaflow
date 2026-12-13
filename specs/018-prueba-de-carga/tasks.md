# Tasks: Prueba de carga en vivo

**Input**: [spec.md](spec.md) y [plan.md](plan.md)

## Fase 1 · Preparación (US3)

- [x] T001 [US3] `apps/api/scripts/carga.ts` con `preparar` y `limpiar`, y el comando `npm run carga`
- [x] T002 [US3] Ignorar `tests/pruebas-de-carga/sesiones.json` y `resultados/` en `.gitignore`

## Fase 2 · Escenario (US1)

- [x] T003 [US1] `tests/pruebas-de-carga/reservas.js`: etapas hasta 150, métricas y umbrales

## Fase 3 · En vivo (US2)

- [x] T004 [US2] `tests/pruebas-de-carga/README.md`: preparar, correr con panel, qué mirar, limpiar

## Fase 4 · Cierre

- [x] T005 Verificar, pruebas unitarias y e2e, commit y push
- [ ] T006 [MANUAL] Crear el complejo `carga`, correr la prueba 1 en vivo y guardar el informe

## Fase 5 · Hallazgos del ensayo (10 usuarios)

- [x] T007 Medir si la disponibilidad sale de Redis (`x-cache-redis`, `server-timing`) y registrar los errores de Redis. Causa: el Worker tenía el token de solo lectura de Upstash
- [x] T008 Ejecutar la API junto a Neon y Upstash (`placement.region = aws:sa-east-1`). Causa: Smart Placement la llevaba a Frankfurt y cada consulta tardaba ~6 s
