# Research: Empresas y subdominios

## 1 · Sesiones

- **Decision**: Token aleatorio de 256 bits en una cookie `HttpOnly`. La base guarda solo su hash SHA-256 y su vencimiento de 12 horas.
- **Rationale**: Cerrar sesión la invalida de verdad, y no hace falta otra clave secreta.
- **Alternatives considered**: Cookie firmada sin estado, descartada porque no se puede revocar sin Redis.

## 2 · Bloqueo de intentos

- **Decision**: Puerto `RegistroIntentos` con adaptador en PostgreSQL, por cuenta y por IP.
- **Rationale**: Redis aún no está configurado. Cuando llegue, solo cambia el adaptador.

## 3 · Migraciones

- **Decision**: Migraciones SQL versionadas, guardadas como módulos TypeScript en `db/migrations/`, con un migrador propio. Drizzle ORM se usa solo para consultas.
- **Rationale**: El alta corre dentro de un Worker, que no puede leer archivos ni usar el migrador de Drizzle Kit.
- **Alternatives considered**: Drizzle Kit, descartado por lo anterior.

## 4 · Crear la base

- **Decision**: Puerto `AprovisionadorBases`. El adaptador ejecuta `CREATE DATABASE` si no existe y luego aplica las migraciones. El nombre sale de `pf_` y del subdominio, cambiando `-` por `_`.
- **Rationale**: Es idempotente, así que reintentar no duplica nada.
- **Risk**: Falta confirmar en el despliegue que el rol de Neon lo permita desde un Worker. Si no, se cambia el adaptador por la API de Neon. También falta decidir cómo llega Hyperdrive a varias bases, porque cada configuración apunta a una sola. Ambos riesgos quedan aislados en el adaptador de conexiones.

## 5 · Subdominio en local

- **Decision**: `proxy.ts` lee el host y reescribe la ruta. Direcciones `*.localhost` en local.
- **Rationale**: Los navegadores resuelven `*.localhost` sin configurar nada.
- **Host en el back**: Next reenvía el host original en `x-forwarded-host`. El back solo confía en esa cabecera si `CONFIAR_HOST_REENVIADO=si`, valor que existe únicamente en `.dev.vars`. En producción usa el `Host` real.

## 6 · Datos en el front

- **Decision**: TanStack Query en los paneles, como indica `tecnologias.md`. La sesión se comprueba en el back en cada petición; el front solo decide qué pantalla mostrar.
- **Rationale**: Da caché, reintentos y estados de carga uniformes para todos los módulos.

## 7 · Colores de marca

- **Decision**: Se acepta un solo color principal si su contraste con blanco es de al menos 4.5:1.
- **Rationale**: Mantiene WCAG AA en cualquier empresa.
