# Tasks: Despliegue en Cloudflare

**Tests**: Obligatorios por el principio IV de la constitución.

`[MANUAL]` marca una tarea que hace el equipo en un panel. El sistema solo da los pasos.

## Phase 1: Código y configuración

- [X] T001 Actualizar la sección 4 de `.specify/memory/arquitectura.md` y `.specify/memory/tecnologias.md` con Hyperdrive solo para la base de control
- [X] T002 [P] Crear el adaptador de Resend y la plantilla de la marca en `apps/api/src/infrastructure/correo/`
- [X] T003 [P] Crear el puerto anti-bots y el adaptador de Turnstile en `apps/api/src/application/puertos/` y `apps/api/src/infrastructure/seguridad/`
- [X] T004 Pruebas de correo y Turnstile en `tests/pruebas-unitarias/api/servicios-externos.test.ts`
- [X] T005 Usar Turnstile en registro, ingreso y recuperación en el back y en `apps/web/src/modulos/acceso/`
- [X] T006 Usar Hyperdrive para la base de control y conexión directa para las empresas en `apps/api/src/infrastructure/`
- [X] T007 Configurar OpenNext en `apps/web/open-next.config.ts` y `apps/web/wrangler.jsonc`
- [X] T008 Configurar rutas, Hyperdrive y variables de producción en `apps/api/wrangler.jsonc`
- [X] T009 Agregar el trabajo `publicar` y la prueba de humo en `.github/workflows/ci.yml`

## Phase 2: Paneles

- [X] T010 [MANUAL] Cloudflare: registros DNS comodín, SSL, HSTS, WAF y límite de peticiones según `infra/README.md`
- [X] T011 [MANUAL] Cloudflare: crear Hyperdrive para `pf_control`
- [X] T012 [MANUAL] Resend: verificar `pichangaflow.online` y crear la clave
- [X] T013 [MANUAL] Cloudflare: crear el widget de Turnstile
- [X] T014 [MANUAL] Cargar secretos en Cloudflare y GitHub
- [ ] T015 [MANUAL] Cloudflare Access para `admin.pichangaflow.online` (pospuesta a la demo: pide tarjeta)
- [X] T016 [MANUAL] UptimeRobot y Web Analytics

## Phase 3: Publicar y comprobar

- [X] T017 Primera publicación y prueba de cada escenario de la spec
- [X] T018 Documentar todo en `infra/README.md`

## Pendientes para la demo

- T015: Cloudflare Access (Zero Trust) para el panel del Admin Global.
- Entorno de staging (rama de Neon + entorno de Cloudflare) para la prueba de carga con k6.
- Decidir si se activa Bot Fight Mode.
- Rama `desarrollo` de Neon para trabajo local: comprobada aislada de `production` el 2026-12-03.
