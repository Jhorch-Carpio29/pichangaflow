# infra

Pasos manuales para publicar PichangaFlow en `pichangaflow.online`. Se hacen una sola vez, en este orden. Ninguna clave se pega en el repositorio ni en el chat.

| # | Dónde | Qué |
|---|---|---|
| 1 | Cloudflare › DNS | Registros comodín |
| 2 | Cloudflare › SSL/TLS | HTTPS obligatorio y HSTS |
| 3 | Cloudflare › Security | Límite de peticiones a la API |
| 4 | Cloudflare › Hyperdrive | Pool de la base de control |
| 5 | Resend | Dominio verificado y clave |
| 6 | Cloudflare › Turnstile | Widget anti-bots |
| 7 | Terminal | Secretos de los Workers |
| 8 | GitHub | Secretos y variables del despliegue |
| 9 | Cloudflare Zero Trust | Segunda puerta del panel global |
| 10 | UptimeRobot y Web Analytics | Monitoreo |
| 16 | Cloudflare › zona | Borde: seguridad, velocidad y caché (feature 016) |
| 17 | Cloudflare, GitHub y Gmail | Cola de correos, respaldo diario y DMARC (feature 017) |

## 1 · Registros DNS

Cloudflare › `pichangaflow.online` › **DNS** › **Records** › **Add record**. Crea dos registros:

| Type | Name | IPv6 address | Proxy status |
|---|---|---|---|
| AAAA | `@` | `100::` | Proxied (nube naranja) |
| AAAA | `*` | `100::` | Proxied (nube naranja) |

`100::` es una dirección vacía: el tráfico lo responden los Workers mediante sus rutas. El registro `*` hace que cada empresa nueva funcione sin tocar el DNS.

## 2 · SSL/TLS

- **SSL/TLS › Overview**: modo **Full (strict)**.
- **SSL/TLS › Edge Certificates**:
  - **Always Use HTTPS**: activado.
  - **Minimum TLS Version**: TLS 1.2.
  - **Automatic HTTPS Rewrites**: activado.
  - **HTTP Strict Transport Security (HSTS)**: activar con `Max Age` de 6 meses e **Include subdomains**. No marques **Preload** todavía.

## 3 · Límite de peticiones

**Security › WAF › Rate limiting rules › Create rule**:

| Campo | Valor |
|---|---|
| Rule name | `Límite de la API` |
| If incoming requests match | `URI Path` · `starts with` · `/api/` |
| Characteristics | IP |
| Period | 10 seconds |
| Requests | 17 (≈ 100 por minuto, RNF-SEG-05) |
| Action | Block, 10 seconds |

**Bot Fight Mode** queda apagado por ahora: bloquea la prueba de humo que GitHub Actions hace tras cada publicación. Los formularios ya están protegidos con Turnstile.

## 4 · Hyperdrive para la base de control

1. En Neon, pulsa **Connect**, elige la base `pf_control` y **desactiva Connection pooling**. Hyperdrive necesita la conexión directa.
2. Cloudflare › **Storage & databases › Hyperdrive › Create configuration**:
   - **Name**: `pf-control`.
   - Pega la cadena de conexión de Neon.
   - **Caching**: desactivado. La frescura de los datos la controla el sistema.
3. Copia el **ID** de la configuración. No es secreto: pégalo en `apps/api/wrangler.jsonc`, en lugar de `PENDIENTE_ID_DE_HYPERDRIVE`, o envíaselo a quien programa.

## 5 · Resend

1. **Domains › Add domain**: `pichangaflow.online`.
2. Resend muestra registros DNS (MX y TXT para un subdominio de envío, y DKIM). Usa la conexión automática con Cloudflare si la ofrece. Si no, crea cada registro en Cloudflare › DNS como **DNS only** (nube gris).
3. Pulsa **Verify** y espera el estado **Verified**.
4. **API Keys › Create API key**:
   - **Name**: `pichangaflow-produccion`.
   - **Permission**: Sending access.
   - **Domain**: `pichangaflow.online`.
5. Copia la clave, que se muestra una sola vez. Se usa en el paso 7.

## 6 · Turnstile

Cloudflare › **Turnstile › Add widget**:

- **Widget name**: `PichangaFlow`.
- **Hostname**: `pichangaflow.online`. Cubre también los subdominios.
- **Widget mode**: Managed.

Guarda la **Site Key**, que es pública, y la **Secret Key**, que es secreta.

## 7 · Secretos de los Workers

En una terminal, en la raíz del proyecto:

```bash
npx wrangler login
```

Luego carga cada secreto. El comando pide el valor y no lo muestra:

```bash
cd apps/api
npx wrangler secret put DATABASE_URL --env production
npx wrangler secret put RESEND_API_KEY --env production
npx wrangler secret put TURNSTILE_SECRET_KEY --env production
```

`DATABASE_URL` es la conexión **directa** de Neon a `pf_control`, la misma del paso 4. Sirve para crear y migrar las bases de empresa.

## 8 · GitHub

**Cloudflare › My Profile › API Tokens › Create Token › Edit Cloudflare Workers**. Limita **Zone Resources** a `pichangaflow.online` y agrega el permiso **Account · Hyperdrive · Read**.

Luego, en GitHub › el repositorio › **Settings › Secrets and variables › Actions**:

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | El token recién creado |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | El identificador de la cuenta (aparece en la dirección del panel de Cloudflare) |
| Secret | `DATABASE_URL` | La conexión directa de Neon a `pf_control` |
| Variable | `TURNSTILE_SITE_KEY` | La Site Key del paso 6 |
| Variable | `PUBLICAR` | `si`. Activa la publicación automática al unir a `main` |

## 9 · Cloudflare Access para el panel global

**Zero Trust › Access › Applications › Add an application › Self-hosted**:

- **Domain**: `admin.pichangaflow.online`.
- **Policy**: Allow · Include · Emails · tu correo.
- **Login method**: One-time PIN.

Si Zero Trust pide un medio de pago para el plan gratis, deja este paso para la demo: el panel ya tiene su propio ingreso.

## 10 · Monitoreo

- **UptimeRobot** › New monitor › HTTP(s) › `https://pichangaflow.online/api/salud` › cada 5 minutos, con alerta a tu correo.
- **Cloudflare › Analytics & Logs › Web Analytics** › agregar `pichangaflow.online`.

## 11 · Imágenes y copia pública (feature 005)

- **Storage & databases › Workers KV › Create instance** › `pichangaflow-config`. Copia el **Namespace ID** en `env.production.kv_namespaces` de `apps/api/wrangler.jsonc`.
- **Storage & databases › R2 Object Storage** › activar la suscripción (base $0; pide un medio de pago y solo cobra lo que pase del límite gratis del mes) › **Create bucket** › `pichangaflow-archivos`, ubicación Automatic, clase Standard. **Sin** acceso público ni dominio propio: el back sirve las imágenes en `/api/archivos/*`.
- **Alertas de gasto** (paso 12).

## 12 · Alertas de uso de R2

**Notifications › Add › Usage Based Billing**, una alerta por cada producto, a la mitad del límite gratis:

| Producto | Avisar al pasar |
|---|---|
| R2 Storage | 5 GB |
| R2 Class A Operations | 500 000 |
| R2 Class B Operations | 5 000 000 |

## 13 · Redis para separar turnos (feature 006)

Redis frena en milisegundos al segundo cliente que pide el mismo turno. Es opcional: sin él, la base de datos decide igual.

- **console.upstash.com › Redis › Create Database** › nombre `pichangaflow`, región **São Paulo (sa-east-1)**, sin regiones de lectura, plan **Free**. No pide tarjeta.
- En **Conectar › REST** están la URL y el token. Cárgalos como secretos (el comando pide el valor y no lo muestra):

```bash
npx wrangler secret put UPSTASH_REDIS_REST_URL -c apps/api/wrangler.jsonc --env production
npx wrangler secret put UPSTASH_REDIS_REST_TOKEN -c apps/api/wrangler.jsonc --env production
```

- Pega el valor **sin comillas**. Si la URL no es válida, el back sigue funcionando sin Redis y lo anota en el registro.
- Para comprobarlo: en **Upstash › Data Browser** aparecen claves `candado:…` y `disponibilidad:…` mientras alguien separa o mira el mapa; `npx wrangler tail -c apps/api/wrangler.jsonc --env production` no debe mostrar errores de Redis.

## 14 · Workers AI para el chatbot (feature 011)

El binding `AI` ya está en `wrangler.jsonc` (solo en producción) y no tiene secretos: el chatbot funciona al publicar. Usa la cuota gratis diaria de Workers AI y un tope de 300 mensajes por complejo al día.

- Opcional, para caché y registro de las llamadas: **Cloudflare › AI › AI Gateway › Create Gateway** › nombre `pichangaflow` (gratis). Luego agrega `"AI_GATEWAY": "pichangaflow"` en los `vars` de producción de `apps/api/wrangler.jsonc`.
- Para revisar el gasto: **Cloudflare › AI › Workers AI** muestra las neuronas usadas por día (la cuota gratis es de 10 000).
- En local no hay binding `AI` (siempre usaría la IA remota): el chat responde que el asistente no está disponible.

## 15 · APIs de DNI y RUC (feature 013)

Son opcionales: sin claves, el DNI y el RUC se escriben a mano y todo funciona. Con ellas, el nombre y la razón social se llenan solos. El back las prueba en este orden y salta las que no tengan clave.

1. Crea una cuenta gratis en **Decolecta** (decolecta.com), **apiperu.dev** y **Factiliza** (factiliza.com), y copia el token de cada una. Revisa la cuota gratis de cada plan.
2. Guárdalas como secretos del Worker (no van en el repositorio):

```bash
npx wrangler secret put DECOLECTA_TOKEN --env production -c apps/api/wrangler.jsonc
npx wrangler secret put APIPERU_TOKEN --env production -c apps/api/wrangler.jsonc
npx wrangler secret put FACTILIZA_TOKEN --env production -c apps/api/wrangler.jsonc
```

3. En local, ponlas en `apps/api/.dev.vars` (ese archivo no se sube).

Las respuestas se guardan en el KV `pichangaflow-config` (DNI 1 día, RUC 30 días) y cada persona tiene un límite diario en Redis (cliente 5, personal 100). El clima usa Open-Meteo, que no pide clave.

## 16 · Borde: seguridad, velocidad y caché (feature 016)

Todo es gratis y se hace en la zona `pichangaflow.online`. No cambia el código: completa lo que el back y el front ya hacen.

**Seguridad**

- **SSL/TLS › Edge Certificates**:
  - **HSTS**: sube `Max Age` a **12 meses** (el front y el back ya lo envían igual), con **Include subdomains**. Sin **Preload**.
  - **TLS 1.3**: activado. **Minimum TLS Version** sigue en TLS 1.2.
- **Security › WAF › Managed rules**: deja activo el **Cloudflare Free Managed Ruleset** (protege de ataques conocidos).
- **Security › WAF › Custom rules › Create rule** (el plan gratis permite 5):

| Campo | Valor |
|---|---|
| Rule name | `Rutas de ataque` |
| Expression (Edit expression) | `(http.request.uri.path contains "/wp-") or (http.request.uri.path contains ".php") or (http.request.uri.path contains "/.env") or (http.request.uri.path contains "/.git")` |
| Action | Block |

- **Security › Bots**: **Block AI bots** activado. **Bot Fight Mode** sigue apagado (paso 3): bloquea la prueba de humo de GitHub Actions y la prueba de carga.

**Velocidad**

- **Speed › Optimization › Protocol optimization**: **HTTP/3 (with QUIC)**, **0-RTT** y **Early Hints** activados. Brotli ya viene activo.
- **Caching › Tiered Cache**: **Smart Tiered Caching Topology** activado. Si un centro de datos no tiene la imagen, la pide a otro de Cloudflare antes que al Worker.
- **Caching › Configuration**: **Browser Cache TTL** en **Respect Existing Headers**.
- **No** crees reglas "Cache Everything" para las páginas: llevan la sesión de cada persona. Lo que se guarda lo decide el código:

| Qué | Dónde se guarda | Cuánto |
|---|---|---|
| JS, CSS e íconos del front | Workers Assets (borde) y navegador | Un año; cambian de nombre en cada despliegue |
| Logos, fotos y QR (`/api/archivos/*`) | Caché del borde (Cache API) y navegador | Un año; cambian de nombre al reemplazarse |
| Vista pública del complejo (`/api/publico/complejo`) | Caché del borde y navegador, luego KV | 30 s |
| Empresa de cada subdominio | Memoria del Worker | 15 s |

**Para comprobarlo** (pide dos veces la misma foto o la vista pública; la segunda dice `x-cache: HIT`):

```bash
curl -sI https://canchas.pichangaflow.online/api/publico/complejo | grep -i -E "x-cache|strict-transport"
curl -sI https://canchas.pichangaflow.online/api/publico/complejo | grep -i x-cache
curl -sI https://canchas.pichangaflow.online/wp-login.php | head -1
```

La última debe responder `403`. En **Security › Events** aparece el bloqueo de la regla `Rutas de ataque`.

## 17 · Cola de correos, respaldo y DMARC (feature 017)

Todo es gratis. **Los pasos A y B van antes de unir el PR de la 017**: sin la cola, la publicación del back falla.

**A · Cola de correos.** Cloudflare (la cuenta, no el dominio) › **Almacenamiento y bases de datos › Queues › Crear cola** › nombre `pichangaflow-correos` (lo demás por defecto). O desde la terminal, tras `npx wrangler login`:

```bash
npx wrangler queues create pichangaflow-correos
```

El back deja cada correo en la cola y responde al instante; el mismo Worker lo envía con Resend y, si falla, lo reintenta hasta 5 veces, un minuto entre intentos. El plan gratis da 10 000 operaciones al día (unos 3 300 correos); Resend gratis permite 100 al día.

**B · Bucket de respaldos.** **R2 › Crear bucket** › `pichangaflow-respaldos`, ubicación Automatic, clase Standard, **sin** acceso público. Dentro del bucket › **Configuración › Reglas de ciclo de vida › Agregar regla**: nombre `Borrar a los 30 días`, se aplica a todo el bucket, **Eliminar objetos** después de **30 días**.

**C · Probar el respaldo.** Con el PR unido: GitHub › **Actions › Respaldo › Run workflow**. Tarda unos minutos y:

1. Copia la base de control y la de cada empresa (solo lee Neon).
2. Restaura cada copia en una base `pfprueba_…` de un Postgres temporal de GitHub y compara tablas y filas. Si no coinciden, falla y GitHub te avisa por correo.
3. Sube las copias a `pichangaflow-respaldos/AAAA-MM-DD/`.

Después corre solo todos los días a las 03:00 de Lima. Si falla con un error de permisos de R2, edita el token `CLOUDFLARE_API_TOKEN` en Cloudflare (**Perfil › Tokens de API**) y agrégale **Workers R2 Storage: Edit**.

**D · Restaurar una copia a mano** (solo si se pierde una base). Descarga el archivo desde R2 y, con Postgres 17:

```bash
createdb pfprueba_restaurada
pg_restore --no-owner --no-acl --dbname postgres://…/pfprueba_restaurada pf_canchaslima.dump
```

Revisa los datos en `pfprueba_restaurada` antes de reemplazar nada en producción.

**E · DMARC y prueba de correo real.**

1. **Resend › Domains**: `pichangaflow.online` debe decir **Verified** (paso 5).
2. Cloudflare › **DNS › Registros › Agregar registro**: tipo `TXT`, nombre `_dmarc`, contenido `v=DMARC1; p=none; adkim=r; aspf=r` (DNS only). `p=none` solo observa; cuando el paso 4 salga bien, cámbialo a `p=quarantine`.
3. En `pichangaflow.online`, pide **Olvidé mi contraseña** con tu Gmail.
4. En Gmail, abre el correo › **⋮ › Mostrar original**: **SPF**, **DKIM** y **DMARC** deben decir **PASS**, y el correo debe estar en Principal, no en Spam.
5. **Cloudflare › Queues › pichangaflow-correos** muestra los mensajes procesados.

## Publicar

Con los pasos 1 a 8 y 11 listos, unir un pull request a `main` publica todo: GitHub Actions corre las pruebas, aplica las migraciones, publica el back y el front, y hace una prueba de humo.

Para publicar a mano desde tu equipo, después de `npx wrangler login`:

```bash
npm run desplegar -w @pichangaflow/api
npm run desplegar -w @pichangaflow/web
```
