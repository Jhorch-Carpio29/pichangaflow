# Tasks: Borde y caché

**Input**: [spec.md](spec.md) y [plan.md](plan.md)

## Fase 1 · Memoria del Worker (US1)

- [ ] T001 [US1] `MemoriaConVencimiento` con vencimiento y tope en `apps/api/src/infrastructure/cache/memoria.ts`
- [ ] T002 [US1] `EmpresasConMemoria` en `apps/api/src/infrastructure/cache/empresas-con-memoria.ts` y usarlo en `abrir-dependencias.ts`
- [ ] T003 [P] [US1] Pruebas unitarias en `tests/pruebas-unitarias/api/cache-memoria.test.ts`

## Fase 2 · Caché del borde (US2)

- [ ] T004 [US2] `desdeElBorde` con `x-cache` en `apps/api/src/interface/http/cache-borde.ts`
- [ ] T005 [US2] Usarlo en `rutas/archivos.ts` (1 año) y `rutas/publico.ts` (30 s por subdominio)
- [ ] T006 [P] [US2] Pruebas unitarias con una caché falsa en `tests/pruebas-unitarias/api/cache-borde.test.ts`

## Fase 3 · Borde (US3)

- [ ] T007 [US3] HSTS de un año con subdominios en `apps/web/next.config.ts` y `apps/api/src/interface/http/app.ts`
- [ ] T008 [US3] Sección 16 de `infra/README.md`: HTTPS, TLS, HSTS, WAF, reglas contra rutas de ataque, Bot Fight Mode, Tiered Cache, Brotli, HTTP/3 y Early Hints
- [ ] T009 Actualizar `.specify/memory/arquitectura.md` §3 con lo que guarda cada caché de verdad

## Fase 4 · Cierre

- [ ] T010 Verificar, pruebas unitarias y e2e, commit y push
- [ ] T011 [MANUAL] Aplicar la sección 16 en el panel de Cloudflare y comprobar `x-cache` en producción
