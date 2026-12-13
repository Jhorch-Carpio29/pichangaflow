# Prueba de carga en vivo (feature 018)

Hasta **150 clientes** miran la disponibilidad y separan el primer turno libre **a la vez**, en el complejo de prueba `carga`. Gana uno por turno; los demás reciben "turno ocupado" (409) y prueban otro. Todo con los planes gratis.

**Cuándo:** cerca de las **18:00 de Lima**. La prueba gasta unas 20 000 de las 100 000 peticiones diarias de Workers, y la cuenta se reinicia a las 19:00. Una sola prueba completa por día.

## 1 · Preparar (una sola vez)

1. **Instalar k6** en PowerShell y abrir una terminal nueva:

   ```powershell
   winget install k6 --source winget
   ```

2. **Crear el complejo de prueba** en `admin.pichangaflow.online` › Empresas › Nueva:
   - Nombre `Complejo de Carga`, subdominio **`carga`**, el plan más grande, y tu correo como admin.
3. **Admin del complejo**: en la lista de empresas, invita como admin a tu Gmail con `+carga` antes de la `@` (por ejemplo `tucorreo+carga@gmail.com`). Llega a tu misma bandeja, pero es una cuenta nueva solo para este complejo. Crea la contraseña con el enlace del correo.
4. En **`carga.pichangaflow.online`**, ingresando con esa cuenta (como admin de ese complejo):
   - **Canchas**: crea 3 canchas.
   - **Horario y tarifas**: todos los días de 08:00 a 23:00 con precio.
   - **Pagos**: activa **Yape** con cualquier QR. Sin un medio de pago activo no se puede separar en línea.

## 2 · Antes de cada prueba

1. **Conectar la terminal a la base de producción.** `apps/api/.dev.vars` apunta a la base de desarrollo, donde no existe `carga`. En Neon › proyecto de producción › **Connect** › base `pf_control`, **sin** *Connection pooling*, copia la cadena y pégala solo en esta terminal (no se guarda en ningún archivo y se borra al cerrarla):

   ```powershell
   $oculta = Read-Host -AsSecureString "Cadena de pf_control (producción)"; $env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $oculta).Password
   ```

   Lo que pegas no se ve en pantalla (lleva la contraseña de la base). Para comprobar que se cargó sin mostrarla: `$env:DATABASE_URL.Length` debe dar más de 50. Nunca la pegues en un chat ni en una captura.

   La variable de la terminal tiene prioridad sobre `.dev.vars`. Usa esta misma terminal para todos los comandos `npm run carga`.

2. **Clientes de prueba con sesión** (no tienen contraseña; el ingreso exige Turnstile):

   ```powershell
   npm run carga -- preparar carga 150
   ```

   Crea `cliente-1…150@carga.pichangaflow.test` y guarda sus sesiones en `tests/pruebas-de-carga/sesiones.json` (no se sube a git; vencen en 1 día). Si dice "No existe el complejo", la terminal no está conectada a producción.

3. **Apagar el límite por IP**: Cloudflare › `pichangaflow.online` › **Seguridad › Reglas de seguridad** › `Límite de la API` › **Deshabilitado**. k6 sale de una sola IP y la regla lo bloquearía.

4. **Abrir las vistas en vivo** (una pestaña cada una):

   | Qué | Dónde | Qué vas a ver |
   |---|---|---|
   | Panel de k6 | `http://localhost:5665` (se abre al correr) | Usuarios, peticiones por segundo, tiempos y errores |
   | Mapa de turnos | `carga.pichangaflow.online` › Inicio o Reservas, día de mañana | Los turnos se llenan solos, sin recargar |
   | Worker | Cloudflare › Workers › `pichangaflow-api` › **Métricas** | Peticiones, errores y tiempo de CPU |
   | Redis | console.upstash.com › `pichangaflow` › **Usage** | Comandos por segundo (candados y caché) |
   | Base | console.neon.tech › **Monitoring** | Conexiones y CPU de Neon |

## 3 · Correr

Primero un ensayo corto con 10 usuarios (unas 1 000 peticiones):

```powershell
$env:USUARIOS="10"; k6 run tests/pruebas-de-carga/reservas.js
```

Si sale bien, la prueba completa (6 minutos: 25 → 75 → 150 usuarios) con panel e informe:

```powershell
New-Item -ItemType Directory -Force tests/pruebas-de-carga/resultados | Out-Null; $env:USUARIOS="150"; $env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="tests/pruebas-de-carga/resultados/informe.html"; k6 run tests/pruebas-de-carga/reservas.js
```

Si los errores del servidor pasan del 10 %, k6 se detiene solo.

## 4 · Después

1. **Volver a prender** `Límite de la API` en Cloudflare.
2. **Revisar** (en la misma terminal conectada a producción) que nunca hubo dos reservas del mismo turno:

   ```powershell
   npm run carga -- revisar carga
   ```

3. **Limpiar** clientes, sesiones y reservas de prueba:

   ```powershell
   npm run carga -- limpiar carga
   ```

## Cómo leer el resultado

| Métrica | Qué significa |
|---|---|
| `reservas_logradas` | Separaciones que ganaron su turno |
| `turno_ocupado` | Llegó tarde: otro ganó ese turno (es lo esperado, demuestra el candado) |
| `limite_del_cliente` | El cliente ya tenía 2 separaciones por pagar |
| `sin_turnos_libres` | Ese día ya no tenía turnos libres |
| `errores_del_servidor` | 5xx o sin respuesta: aquí se ve el punto de quiebre |
| `http_req_duration{accion:disponibilidad}` | Tiempo de la consulta pública (Redis 2 s) |
| `cache_redis_hit` | Porcentaje de consultas de disponibilidad que salieron de Redis sin tocar la base |
| `tiempo_de_reserva` | Tiempo de separar (candado de Redis + base) |

Anota con cuántos usuarios empezaron los errores o la lentitud: ese es el dato del informe. Lo esperado con los planes gratis es que la lectura aguante y que las reservas se pongan lentas o fallen cuando Neon llegue a su límite de conexiones directas; la mejora (pooler de Neon) se mide en una segunda prueba, otro día.
