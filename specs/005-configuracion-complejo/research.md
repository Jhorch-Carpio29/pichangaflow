# Research: Configuración del complejo y canchas

## 1 · Dónde se guarda cada dato

- **Decision**: El logo y el color van en la base de control (tabla `empresa`), junto al nombre. Todo lo demás (perfil, canchas, horario, tarifas, cierres, bloqueos, políticas y medios de pago) va en la base de cada empresa.
- **Rationale**: El ingreso, el menú y los correos ya leen la empresa desde la base de control. Así la marca sale en la misma consulta, sin abrir la base de la empresa.
- **Alternatives considered**: Todo en la base de la empresa. Se descartó porque el ingreso tendría que abrir dos bases.

## 2 · Feriados nacionales

- **Decision**: Los feriados del Perú se guardan **una sola vez** en la base de control (`feriado_nacional`). Cada empresa guarda solo sus decisiones: qué feriado cierra y sus fechas propias de cierre (`dia_especial`). Se actualiza `base-de-datos.md`.
- **Rationale**: Son iguales para todas las empresas. Copiarlos en cada base multiplica el trabajo y los errores.
- **Carga**: Un Cron Trigger diario del back pide a Nager.Date el año actual y el siguiente si faltan, e inserta sin duplicar (`on conflict do nothing`). Si falla, el día siguiente lo vuelve a intentar.

## 3 · Imágenes

- **Decision**: Un bucket R2 `pichangaflow-archivos`. Las claves empiezan con el id de la empresa (`<empresa>/logo/…`, `<empresa>/fotos/…`, `<empresa>/canchas/…`, `<empresa>/pagos/qr-…`). El back las sirve en `GET /api/archivos/*` con caché larga, porque cada archivo tiene un nombre nuevo.
- **Reducción**: El navegador reduce cada foto a 1600 px como máximo y la convierte a WebP antes de subirla. El back valida tipo real (por sus primeros bytes) y tamaño.
- **Rationale**: Sin dominio público para el bucket ni servicio de imágenes de pago. En local, `wrangler dev` simula R2.
- **Alternatives considered**: Cloudflare Images (cuota y otra configuración); bucket público con dominio propio (expone claves de otras carpetas).

## 4 · Caché de lo público

- **Decision**: Un espacio de Workers KV `pichangaflow-config`. La clave `empresa:<id>:publico` guarda el perfil público, las canchas activas, el horario y las tarifas ya armadas. Cada cambio del admin la reescribe.
- **Rationale**: La página pública no abre la base de la empresa en cada visita. KV tarda unos 60 s en propagarse, lo que cumple FR-019.

## 5 · Conexión a la base de la empresa

- **Decision**: Conexión directa a `pf_<subdominio>`, como en el alta. Cada consulta corre en una transacción que fija `app.empresa_id` para que actúe la RLS.
- **Rationale**: Hyperdrive necesita una configuración por base. Se revisará cuando haya más empresas o en la prueba de carga.

## 6 · Cálculo de turnos

- **Decision**: Una función pura del dominio recibe fecha, horario, duración, tarifas, feriados, cierres y bloqueos, y devuelve los turnos con precio y estado. La hora es la de Lima (UTC−5, sin horario de verano).
- **Rationale**: Se prueba al 100 % sin base de datos y la reutilizan las reservas.
- **Reglas**: Un horario que cruza la medianoche sigue en el día siguiente. El último turno incompleto no se ofrece. El orden de prioridad es: cerrado > bloqueado > sin precio > disponible.

## 7 · Precios

- **Decision**: En céntimos enteros. El precio de feriado es un precio por cancha.

## 8 · Plano

- **Decision**: Un SVG propio con coordenadas de 0 a 100. Las canchas se mueven con puntero (ratón o toque) y con flechas del teclado; R las gira 90°.
- **Rationale**: Sin librería extra y accesible. El mismo componente, en modo lectura, será el mapa en vivo de las reservas.

## 9 · Mapa de ubicación

- **Decision**: Leaflet con mapas de OpenStreetMap, cargado solo en el navegador. "Cómo llegar" abre `https://www.google.com/maps/dir/?api=1&destination=lat,lng`.
- **Rationale**: No pide tarjeta ni clave (ver `tecnologias.md`).

## 10 · Color de marca

- **Decision**: Una función del dominio oscurece el color hasta lograr contraste 4.5:1 con texto blanco (WCAG AA) y avisa si lo cambió.

## 11 · Límite del plan

- **Decision**: Crear una cancha respeta el máximo de canchas del plan de la empresa.

## 12 · Rol sin BYPASSRLS (hallazgo al implementar)

- **Problema**: El dueño de cada base en Neon (`neondb_owner`) tiene `BYPASSRLS`: la RLS no lo frena, aunque esté forzada. La prueba de integración lo detectó contra la rama `desarrollo`.
- **Decision**: La migración 2 de empresa crea el rol `pf_empresa` (sin login y sin `BYPASSRLS`) con permisos sobre las tablas. Cada consulta del back a una base de empresa corre con `set local role pf_empresa` y `app.empresa_id` fijado.
- **Rationale**: Así la segunda barrera funciona de verdad. La primera (una base por empresa) siempre funcionó.
