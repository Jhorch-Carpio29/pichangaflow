# Feature Specification: Borde y caché

**Feature Branch**: `016-borde-y-cache`
**Created**: 2026-12-10
**Status**: Draft
**Input**: "Primero configurar bien la caché, el CDN y el borde de Cloudflare, y al final la prueba de carga."

**Requisitos que cubre**: arquitectura §1 (pasos 1 y 3), §3 (cachés 2 y 3), §9 (capa de borde); RNF-REN (tiempos de respuesta) y RNF-SEG (HTTPS y protección del borde). Rúbrica: 10 (DNS y CDN) y 11 (caché).

**Ya hecho antes**: caché 1 (navegador: archivos con nombre nuevo en cada despliegue), caché 4 (KV con la vista pública del complejo, se borra cuando el admin cambia algo) y caché 5 (Redis con la disponibilidad de 1–2 s y el candado al separar). SSL Full (strict), Turnstile y una regla de límite por IP.

**Fuera de alcance**: colas, correo y respaldo (017), prueba de carga (018), Load Balancer, réplica y Cloudflare Access (019, de pago).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El complejo se reconoce sin ir a la base en cada petición (Priority: P1)

Cada petición del front al back dice de qué complejo es por su subdominio. Hoy eso se busca en la base de control cada vez. Con muchos usuarios, esa consulta repetida es la que más carga la base.

**Independent Test**: dos peticiones seguidas al mismo subdominio hacen una sola consulta a la base.

**Acceptance Scenarios**:

1. **Given** una petición a `canchas.pichangaflow.online`, **When** llega otra en los 15 s siguientes al mismo Worker, **Then** la empresa sale de la memoria, sin consultar la base.
2. **Given** que el Admin Global suspende una empresa, **When** pasan como mucho 15 s, **Then** ningún Worker la sigue atendiendo; en el mismo Worker que la suspendió, al instante.
3. **Given** un subdominio que no existe, **When** se repite, **Then** también se recuerda unos segundos (nadie puede tumbar la base pidiendo subdominios inventados).

---

### User Story 2 - Imágenes y página pública servidas desde el borde (Priority: P1)

Los logos, fotos y QR, y la vista pública del complejo, se guardan en la caché del centro de datos de Cloudflare más cercano. La siguiente visita no llega ni a R2 ni a KV.

**Independent Test**: pedir dos veces la misma foto: la primera responde `x-cache: MISS` y la segunda `x-cache: HIT`.

**Acceptance Scenarios**:

1. **Given** una imagen ya pedida, **When** otro usuario del mismo lugar la pide, **Then** sale de la caché del borde con `x-cache: HIT` y dura un año (su nombre cambia si se reemplaza).
2. **Given** la vista pública del complejo, **When** se pide varias veces en 30 s, **Then** sale del borde; tras un cambio del admin, se ve en 30 s como máximo.
3. **Given** cualquier respuesta con sesión, precio final, pago, stock o reserva, **When** se pide, **Then** nunca se guarda en caché (principio V).

---

### User Story 3 - El borde protege y acelera (Priority: P2)

El dominio queda configurado en el panel de Cloudflare con lo gratis que protege y acelera: HTTPS siempre, HSTS, TLS 1.3, WAF administrado, Bot Fight Mode, Tiered Cache, Brotli, HTTP/3 y Early Hints, con la guía paso a paso.

**Independent Test**: las respuestas del front y del back traen `Strict-Transport-Security`, y `http://` redirige a `https://`.

**Acceptance Scenarios**:

1. **Given** cualquier página, **When** se carga, **Then** trae HSTS de un año con subdominios.
2. **Given** un robot que pide rutas de ataque conocidas (`/wp-admin`, `.php`, `.env`), **When** llega al borde, **Then** se bloquea antes de llegar a los Workers.

### Edge Cases

- En pruebas locales y en Node no existe la caché del borde: el código funciona igual, sin guardar.
- Una imagen que no existe (404) no se guarda en caché.
- La memoria del Worker se limita a 500 empresas para no crecer sin fin.

## Requirements *(mandatory)*

- **FR-001**: El back recuerda la empresa de cada subdominio 15 s en la memoria del Worker, incluso cuando no existe, y la olvida al cambiarla.
- **FR-002**: Las imágenes (`/api/archivos/*`) se guardan en la caché del borde un año.
- **FR-003**: La vista pública (`/api/publico/complejo`) se guarda en el borde 30 s por subdominio.
- **FR-004**: Las respuestas cacheables dicen `x-cache: HIT` o `MISS`; las demás no se guardan nunca.
- **FR-005**: Front y back envían HSTS de un año con subdominios.
- **FR-006**: `infra/README.md` explica cómo dejar el borde configurado en el panel.

## Success Criteria *(mandatory)*

- **SC-001**: La segunda petición al mismo subdominio no consulta la base de control.
- **SC-002**: La segunda petición de una imagen o de la vista pública responde `x-cache: HIT`.
- **SC-003**: Las pruebas de siempre siguen en verde y la cobertura no baja.
