# Research: Reservas y pagos

## 1 · Dos candados contra la sobreventa (principio V)

- **Decision**: Al separar, primero un candado en **Upstash Redis** (`SET NX` con vencimiento igual al tiempo de separación) por cada turno; luego la reserva se guarda en PostgreSQL, donde una restricción `EXCLUDE USING gist (cancha_id WITH =, rango WITH &&)` solo para reservas activas hace imposible guardar dos cruzadas.
- **Rationale**: Redis frena al segundo usuario en milisegundos sin tocar la base; `EXCLUDE` es la verdad final aunque Redis falle (RNF-DIS-03). Si Redis no responde, se sigue solo con la base.
- **Detalle**: `EXCLUDE` necesita la extensión `btree_gist` (confiable en PostgreSQL 13+, se crea en la migración).

## 2 · Vencimiento de la separación

- **Decision**: La reserva separada guarda `vence_en`. Antes de cada separación, en la misma transacción, se vencen las separaciones de esa cancha que ya pasaron su hora; además, un Cron Trigger cada minuto vence las de todas las empresas y avisa en vivo.
- **Rationale**: El vencimiento en la misma transacción es exacto (un turno vencido se puede volver a separar al instante); el cron cumple "a más tardar 1 minuto" para que el mapa se actualice solo (SC-003).
- **Alternatives considered**: Solo el cron (hasta 1 minuto de turno "fantasma"); colas con retraso (más piezas sin necesidad).

## 3 · Tiempo real

- **Decision**: Un **Durable Object** por empresa (`SalaEmpresa`, `idFromName(empresaId)`) con la API de WebSocket con hibernación. Los navegadores se conectan a `GET /api/en-vivo`; el back le publica un aviso mínimo tras cada cambio: `{ tipo: "disponibilidad" | "pagos" | "reserva", fecha, reservaId? }`.
- **Rationale**: Nativo de Cloudflare y en el plan gratis. Los avisos **no llevan datos personales**: la página pública también escucha. Al recibir un aviso, cada pantalla vuelve a pedir lo que muestra (con su sesión y sus permisos).
- **Reconexión**: Si se corta, el navegador reintenta con espera creciente y, al volver, recarga lo que muestra (RF-NOT-02).
- **Local**: `wrangler dev` corre el Durable Object. Como el proxy de Next no reenvía WebSocket, en local el navegador se conecta directo al back en el puerto 8787 (`ws://<complejo>.localhost:8787/api/en-vivo`).

## 4 · Disponibilidad con reservas

- **Decision**: `calcularTurnos` (005) recibe además las reservas activas del día y marca los turnos `en_proceso` (separada o por verificar) o `reservado` (pagada). La disponibilidad pública sale de la base principal con una caché de 1–2 s en Redis por empresa y fecha, que se borra al separar, pagar, rechazar, vencer o cancelar.
- **Rationale**: Una sola función de reglas para todos; la caché corta protege la base en horas punta sin mostrar datos viejos.

## 5 · Capturas privadas

- **Decision**: Las capturas van a R2 en `<empresa>/capturas/…`, carpeta que `/api/archivos/*` **no** sirve. Se ven por `GET /api/reservas/:id/captura`, que valida sesión y rol (dueño de la reserva, cajero o admin de esa empresa) y responde con `cache-control: private, no-store`.
- **Rationale**: Cumple RNF-SEG-09 (solo quien debe la ve) sin claves S3 extra; un enlace firmado de R2 pediría credenciales adicionales.

## 6 · Precios y montos

- **Decision**: El monto se fija al separar con `calcularTurnos` y se guarda en céntimos; un cambio de tarifa después no lo altera.

## 7 · Idempotencia

- **Decision**: Confirmar o rechazar solo actúa si la reserva sigue "por verificar" (`update … where estado = 'por_verificar'`); repetir el clic no hace nada y responde lo mismo.

## 8 · Cliente de la reserva

- **Decision**: La reserva guarda el `usuario_id` de la base de control y una copia de nombre, correo y celular, para que el cajero vea la lista sin cruzar bases.

## 9 · Volver al turno tras ingresar (RF-RES-12)

- **Decision**: El botón "Separar" lleva a `/reservar?cancha=…&inicio=…&turnos=…`. Sin sesión, esa ruta manda a `/ingresar?volver=<misma dirección>` (ya existe el parámetro `volver`); con sesión, separa y abre el pago.

## 10 · Correos

- **Decision**: Confirmación y rechazo con la plantilla y la marca del complejo (ya existen). El comprobante interno llega con caja.
