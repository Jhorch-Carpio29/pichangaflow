# Research: Despliegue en Cloudflare

Fuentes revisadas el 2026-12-02: guía de Next.js en Workers, README de vinext, documentación de OpenNext para Cloudflare, y documentación de Hyperdrive, sockets TCP y Email Service.

## 1 · Cómo publicar el front

- **Decision**: OpenNext (`@opennextjs/cloudflare` 1.20.19), como indica `tecnologias.md`.
- **Rationale**: Soporta todas las versiones de Next 16 desde la 16.4.5, que es la que usamos, e incluye Partial Prerendering. El front usa `cacheComponents`, y vinext todavía no lo soporta por completo.
- **Alternatives considered**: vinext, que Cloudflare recomienda para proyectos nuevos pero sigue en beta y sin Cache Components completo. Se reevaluará cuando madure.
- **Risks**:
  - El soporte de `proxy.ts` en OpenNext es experimental desde la 1.20.3. Se valida con las pruebas end-to-end contra la versión publicada.
  - OpenNext no garantiza todo en Windows. La compilación de producción se hace en GitHub Actions, sobre Linux.
  - El Worker del front no puede pasar de 3 MiB comprimido en el plan Free. Se mide en cada publicación.

## 2 · Conexión a las bases

- **Decision**: Hyperdrive solo para `pf_control`. Las bases de empresa usan conexión directa por TCP con TLS.
- **Rationale**:
  - Cada configuración de Hyperdrive apunta a una base, y el plan Free permite solo 10 configuraciones por cuenta. Con una por empresa, el límite llegaría a las 9 empresas.
  - La base de control recibe todas las peticiones (empresa, sesión y rol), así que es donde más rinde.
  - La conexión directa de postgres.js a Neon ya funcionó en `wrangler dev` durante la 001 y la 002.
- **Límites Free**: 100,000 consultas al día y unas 20 conexiones al origen. Alcanzan para desarrollo. En la demo, Workers Paid los quita.
- **Cambio de documento**: `arquitectura.md` (sección 4) y `tecnologias.md` se actualizan con esta decisión.

## 3 · Rutas y subdominios

- **Decision**: Registros DNS comodín con proxy (`*` y raíz, sin origen real) y rutas de Workers: `/api/*` al back y el resto al front, en el dominio y en todos sus subdominios.
- **Rationale**: Es gratis, y las empresas nuevas funcionan sin tocar el DNS (FR-003). El certificado universal cubre la raíz y un nivel de subdominios.
- **Alternatives considered**: Custom Domains de Workers, descartados porque no admiten comodines.

## 4 · Correo

- **Decision**: Adaptador de Resend por HTTP (`fetch`), sin SDK, con la clave como secreto.
- **Rationale**: Gratis y a cualquier destinatario. El correo de Cloudflare solo envía a cualquier destinatario con Workers Paid.
- **Domain**: Resend pide registros SPF y DKIM en un subdominio de envío. Se agregan en el DNS de Cloudflare.

## 5 · Protección

- **Turnstile**: widget en registro, ingreso y recuperación, y verificación en el back. En local y en las pruebas se usan las claves de prueba que Cloudflare publica, que siempre aprueban.
- **Límite de peticiones**: el plan Free solo permite periodos de 10 segundos. La regla usa unas 17 peticiones cada 10 segundos por IP en `/api`, que equivale aproximadamente a las 100 por minuto de RNF-SEG-05.
- **Cloudflare Access**: una aplicación de Zero Trust para `admin.pichangaflow.online`, gratis hasta 50 usuarios.

## 6 · Despliegue automático

- **Decision**: Un trabajo `publicar` en GitHub Actions que corre al unir a `main`, después de las pruebas. Primero aplica las migraciones; luego publica el back y por último el front.
- **Secretos de GitHub**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` y `DATABASE_URL`.
- **Secretos de Cloudflare**: `DATABASE_URL`, `RESEND_API_KEY` y `TURNSTILE_SECRET_KEY`.

## 7 · Ajustes tras la primera prueba local

- **Cache Components desactivado.** Con OpenNext 1.20 las páginas quedaban colgadas en Workers, y OpenNext advierte que aún no lo soporta. Se quitaron `cacheComponents` y `partialPrefetching` de `next.config.ts`; el front no dependía de ellos.
- **Tamaño medido**: el Worker del front pesa 1.5 MiB comprimido, por debajo del límite Free de 3 MiB.
- **Bot Fight Mode pospuesto**: bloquearía la prueba de humo de GitHub Actions. Los formularios ya usan Turnstile y la API tiene límite de peticiones.
- **`wrangler dev` reemplaza el `Host`** por la zona de las rutas. Para probar un subdominio en local se usa `--host canchas.pichangaflow.online`. En producción llega el `Host` real.
