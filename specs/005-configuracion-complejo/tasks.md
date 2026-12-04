# Tasks: Configuración del complejo y canchas

**Tests**: Obligatorios por el principio IV de la constitución.

`[MANUAL]` marca una tarea que hace el equipo en un panel. El sistema solo da los pasos.

## Phase 1: Setup

- [X] T001 Actualizar `.specify/memory/base-de-datos.md` (feriado nacional en control, `dia_especial`, `politica`, `medio_pago`, `auditoria` de empresa, `logo_clave`) y `.specify/memory/arquitectura.md` (imágenes de R2 servidas por el back en `/api/archivos/*`)
- [X] T002 [P] Agregar R2 `ARCHIVOS`, KV `CONFIG` y el Cron Trigger diario en `apps/api/wrangler.jsonc` (local y `env.production`) y sus tipos en `apps/api/src/infrastructure/config/entorno.ts`
- [X] T003 [P] Instalar `leaflet` y `@types/leaflet` en `apps/web/package.json`

## Phase 2: Base común (bloquea todas las historias)

- [X] T004 Crear la migración 3 de control (`empresa.logo_clave`, `feriado_nacional`) en `db/migrations/control/index.ts` y ampliar `apps/api/src/infrastructure/base-de-datos/esquema-control.ts`
- [X] T005 Crear la migración 2 de empresa con todas las tablas de `data-model.md`, RLS forzada y auditoría de solo inserción en `db/migrations/tenant/index.ts`
- [X] T006 [P] Crear el esquema Drizzle de la base de empresa en `apps/api/src/infrastructure/base-de-datos/esquema-empresa.ts`
- [X] T007 Crear la conexión de empresa que abre `pf_<subdominio>` y fija `app.empresa_id` por transacción en `apps/api/src/infrastructure/base-de-datos/conexion-empresa.ts`
- [X] T008 Crear los puertos `RepositorioComplejo`, `AlmacenArchivos`, `CachePublica` y `FuenteFeriados` en `apps/api/src/application/puertos/complejo.ts` y sumarlos a `apps/api/src/application/dependencias.ts`
- [X] T009 [P] Crear el adaptador de R2 (claves con el id de la empresa, validación de tipo real por sus primeros bytes y tamaño) en `apps/api/src/infrastructure/archivos/almacen-r2.ts`
- [X] T010 [P] Crear el adaptador de KV en `apps/api/src/infrastructure/cache/cache-kv.ts`
- [X] T011 Conectar puertos y adaptadores en `apps/api/src/infrastructure/abrir-dependencias.ts` y la ruta pública `GET /api/archivos/*` con caché de un año en `apps/api/src/interface/http/rutas/archivos.ts`
- [X] T012 [P] Crear esquemas zod compartidos de la configuración en `packages/shared/src/complejo/`
- [X] T013 [P] Crear el componente de subida que reduce a 1600 px y convierte a WebP en `apps/web/src/modulos/complejo/subir-imagen.ts` y `boton-imagen.tsx`
- [X] T014 Usar las opciones del grupo "Complejo" que ya tenía `apps/web/src/config/menus.ts` (Mi complejo, Canchas y plano, Horarios y tarifas, Feriados y bloqueos, Políticas, Medios de pago). Las vistas de solo lectura del Cajero y del Garitero llegan con US2 y US3
- [X] T015 [P] Pruebas de integración de las migraciones y de la RLS de las tablas nuevas en `tests/pruebas-de-integracion/complejo.test.ts`

## Phase 3: User Story 1 - Identidad del complejo (P1) 🎯 MVP

**Prueba independiente**: subir logo y color, guardar el perfil y ver la marca en el ingreso y en un correo.

- [X] T016 [P] [US1] Pruebas del contraste y de los casos de perfil y marca en `tests/pruebas-unitarias/api/perfil-complejo.test.ts`
- [X] T017 [P] [US1] Crear la regla de contraste 4.5:1 (`ajustarContraste` en `packages/shared/src/empresa/index.ts`, para usarla también en la vista previa) y la validación de imágenes en `apps/api/src/domain/complejo/imagenes.ts`
- [X] T018 [US1] Crear los casos de uso de perfil, marca, logo y fotos (máximo 8, con auditoría y reescritura de la caché pública) en `apps/api/src/application/casos-de-uso/complejo/perfil.ts`
- [X] T019 [US1] Crear el repositorio del perfil en `apps/api/src/infrastructure/base-de-datos/repositorio-complejo.ts` y guardar el logo en `repositorios-empresas.ts`
- [X] T020 [US1] Crear las rutas de perfil, marca, logo y fotos en `apps/api/src/interface/http/rutas/complejo.ts` y sumar `logoUrl` a `apps/api/src/interface/http/rutas/empresa-actual.ts`
- [X] T021 [US1] Mostrar el logo en lugar de las iniciales en `apps/web/src/components/marca/logo-empresa.tsx`, en el menú y en `apps/api/src/infrastructure/correo/plantilla.ts`
- [X] T022 [US1] Crear la pantalla de perfil y marca con vista previa, fotos ordenables y mapa con Leaflet en `apps/web/src/modulos/complejo/perfil/` y `apps/web/src/app/complejo/[subdominio]/panel/complejo/page.tsx`

## Phase 4: User Story 2 - Canchas y plano (P1)

**Prueba independiente**: crear 3 canchas, ubicarlas en el plano, recargar y verlas en su lugar.

- [X] T023 [P] [US2] Pruebas de canchas (nombre único, límite del plan, estados, máximo 4 fotos) en `tests/pruebas-unitarias/api/canchas.test.ts`
- [X] T024 [P] [US2] Crear la entidad cancha y sus estados en `apps/api/src/domain/complejo/cancha.ts`
- [X] T025 [US2] Crear los casos de uso de canchas, fotos y plano en `apps/api/src/application/casos-de-uso/complejo/canchas.ts`
- [X] T026 [US2] Crear el repositorio de canchas, plano y fotos en `apps/api/src/infrastructure/base-de-datos/repositorio-canchas.ts`
- [X] T027 [US2] Crear las rutas de canchas y plano en `apps/api/src/interface/http/rutas/canchas.ts`
- [X] T028 [US2] Crear el plano SVG con modo edición y lectura (puntero, flechas y R para girar) en `apps/web/src/modulos/complejo/canchas/plano.tsx`
- [X] T029 [US2] Crear la lista y el formulario de canchas en `apps/web/src/modulos/complejo/canchas/` y `apps/web/src/app/complejo/[subdominio]/panel/canchas/page.tsx`

## Phase 5: User Story 3 - Horarios y tarifas (P1)

**Prueba independiente**: lunes 08:00–23:00 con turnos de 60 min da 15 turnos y el de 19:00 cuesta S/ 90.

- [X] T030 [P] [US3] Pruebas del cálculo de turnos (medianoche, último turno incompleto, cruces, sin precio, feriado, cerrado, bloqueado, mantenimiento) en `tests/pruebas-unitarias/api/turnos.test.ts`
- [X] T031 [P] [US3] Crear la validación de franjas sin cruces en `apps/api/src/domain/complejo/tarifas.ts`
- [X] T032 [US3] Crear la función pura `calcularTurnos` en `apps/api/src/domain/complejo/turnos.ts`
- [X] T033 [US3] Crear los casos de uso de horario, tarifas, copia de tarifas y turnos en `apps/api/src/application/casos-de-uso/complejo/horario.ts`
- [X] T034 [US3] Sumar horario y tarifas al repositorio (`repositorio-horario.ts` y `repositorio-calendario.ts`, con los feriados nacionales en lectura) y crear las rutas en `apps/api/src/interface/http/rutas/horario.ts`
- [X] T035 [US3] Crear la pantalla de horario por día y tarifas por cancha con vista de turnos en `apps/web/src/modulos/complejo/horarios/` y `apps/web/src/app/complejo/[subdominio]/panel/horarios/page.tsx`

## Phase 6: User Story 4 - Feriados, cierres y bloqueos (P2)

**Prueba independiente**: cerrar un feriado y bloquear una cancha dos horas; esos turnos salen cerrados o bloqueados.

- [X] T036 [P] [US4] Pruebas de la carga de feriados (sin duplicar, reintento ante fallo) y de bloqueos en `tests/pruebas-unitarias/api/calendario.test.ts`
- [X] T037 [P] [US4] Crear el adaptador de Nager.Date con `pedirPorRed` en `apps/api/src/infrastructure/feriados/nager-date.ts`
- [X] T038 [US4] Crear los casos de uso de feriados, cierres propios, bloqueos y la carga anual en `apps/api/src/application/casos-de-uso/complejo/calendario.ts`
- [X] T039 [US4] Crear la tarea programada en `apps/api/src/interface/programadas.ts`, exportarla en `apps/api/src/index.ts` y las rutas en `apps/api/src/interface/http/rutas/calendario.ts`
- [X] T040 [US4] Crear la pantalla de calendario con feriados, cierres y bloqueos en `apps/web/src/modulos/complejo/calendario/` y `apps/web/src/app/complejo/[subdominio]/panel/calendario/page.tsx`

## Phase 7: User Story 5 - Políticas y medios de pago (P2)

**Prueba independiente**: cambiar las políticas y activar Yape con su QR.

- [ ] T041 [P] [US5] Pruebas de políticas (valores por defecto y límites) y medios de pago (no activar sin QR) en `tests/pruebas-unitarias/api/politicas.test.ts`
- [ ] T042 [P] [US5] Crear las reglas de políticas en `apps/api/src/domain/complejo/politicas.ts`
- [ ] T043 [US5] Crear los casos de uso de políticas y medios de pago en `apps/api/src/application/casos-de-uso/complejo/politicas.ts`
- [ ] T044 [US5] Sumarlos al repositorio y crear las rutas en `apps/api/src/interface/http/rutas/politicas.ts`
- [ ] T045 [US5] Crear la pantalla de políticas y medios de pago en `apps/web/src/modulos/complejo/politicas/` y `apps/web/src/app/complejo/[subdominio]/panel/politicas/page.tsx`

## Phase 8: User Story 6 - Página pública (P3)

**Prueba independiente**: sin ingresar, abrir la dirección del complejo y ver lo configurado sin datos privados.

- [ ] T046 [P] [US6] Pruebas de la vista pública (sin datos privados, armado desde la caché) en `tests/pruebas-unitarias/api/publico.test.ts`
- [ ] T047 [US6] Crear el caso de uso que arma y guarda la vista pública en `apps/api/src/application/casos-de-uso/complejo/publico.ts` y la ruta en `apps/api/src/interface/http/rutas/publico.ts`
- [ ] T048 [US6] Crear la página pública con fotos, mapa, "cómo llegar", servicios, horario, plano en modo lectura y precio desde en `apps/web/src/modulos/complejo/publico/` y `apps/web/src/app/complejo/[subdominio]/page.tsx`

## Phase 9: Polish y despliegue

- [ ] T049 Pruebas de integración de repositorios y de cada rol contra cada ruta nueva en `tests/pruebas-de-integracion/complejo.test.ts`
- [ ] T050 Pruebas end-to-end con axe en computadora y celular en `tests/pruebas-end-to-end/complejo.spec.ts`
- [ ] T051 [MANUAL] Cloudflare: crear el bucket R2 `pichangaflow-archivos` y el espacio KV `pichangaflow-config`, y anotar el id del KV en `apps/api/wrangler.jsonc`, según `infra/README.md`
- [ ] T052 Documentar el paso manual en `infra/README.md` y revisar cada escenario de `specs/005-configuracion-complejo/quickstart.md`
- [ ] T053 Publicar y probar en `pichangaflow.online`

## Dependencies

Setup → Base común → US1 → US2 → US3 → US4 / US5 → US6 → Polish.

- US3 usa las canchas de US2. US4 usa `calcularTurnos` de US3.
- US5 solo depende de la base común y puede hacerse en paralelo con US2–US4.
- US6 lee lo que dejan US1–US3.

## Parallel Examples

- Base común: T006, T009, T010, T012 y T013 a la vez.
- Cada historia: su prueba `[P]` y su regla de dominio `[P]` a la vez, luego caso de uso → repositorio → ruta → pantalla.

## Implementation Strategy

1. **MVP**: Setup, base común y US1. El complejo ya tiene su marca.
2. US2 y US3: el complejo queda listo para recibir reservas.
3. US4, US5 y US6: calendario, cobros y vitrina pública.
4. Cada historia termina con sus pruebas en verde antes de pasar a la siguiente.
