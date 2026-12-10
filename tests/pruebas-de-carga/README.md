# Pruebas de carga (k6)

Feature 014. Cubren RNF-CAR-01, 02 y 03 y las metas de tiempo RNF-REN-01 y 02. Corren con la imagen oficial `grafana/k6` de Docker: no hay que instalar k6.

| Escenario | Qué comprueba | Falla si |
|---|---|---|
| `misma-hora.js` | 100 clientes separan el mismo turno en el mismo instante | No hay exactamente 1 reserva y 99 respuestas "ocupado" |
| `mezcla.js` | Uso real: 9 de cada 10 miran el complejo y la disponibilidad, 1 separa y cancela | Errores ≥ 1 %, checks < 99 % y, en los perfiles reales, lecturas p95 > 300 ms o escrituras p95 > 800 ms |

Perfiles de `mezcla.js` (`PERFIL=`):

| Perfil | Usuarios | Duración | Dónde |
|---|---|---|---|
| `humo` (por defecto) | 20 | 70 s | Local: solo valida que todo responda bien |
| `carga` | 2,000 | 20 min | Staging de la demo (Workers Paid, Hyperdrive) |
| `sostenida` | 500 | 63 min | Staging de la demo |

## Preparar (una vez)

1. Agrega `CLAVE_CARGA=` con una contraseña larga a `apps/api/.dev.vars`.
2. `npm run preparar-carga -- 100` crea el complejo de prueba `carga` (base `pfprueba_carga`, 2 canchas, 8:00 a 23:00, Yape activo) y las cuentas `carga-001@pfprueba.pe`… Repetirlo no cambia nada. Solo contra la base de desarrollo.
3. Levanta el back: `npm run dev -w @pichangaflow/api`.

## Limpiar (al terminar)

`npm run preparar-carga -- --limpiar` borra el complejo `carga`, la base `pfprueba_carga`, las cuentas `carga-*` y sus sesiones. La imagen de k6 se quita con `docker rmi grafana/k6`.

## Correr (PowerShell, desde la raíz)

```powershell
$clave = (Select-String '^CLAVE_CARGA=' apps/api/.dev.vars).Line.Split('=',2)[1]
docker run --rm -v "${PWD}/tests/pruebas-de-carga:/pruebas" -e COMPLEJO=carga.localhost:3000 -e CLAVE_CARGA=$clave grafana/k6 run /pruebas/misma-hora.js
docker run --rm -v "${PWD}/tests/pruebas-de-carga:/pruebas" -e COMPLEJO=carga.localhost:3000 -e CLAVE_CARGA=$clave grafana/k6 run /pruebas/mezcla.js
```

Otras variables: `BASE_URL` (por defecto el back local, `http://host.docker.internal:8787`), `CLIENTES`, `FECHA=AAAA-MM-DD` y `PERFIL`. Contra staging: `BASE_URL=https://carga.<dominio-de-staging>` y sin `COMPLEJO`. Cada escenario cancela al final las separaciones que creó, así que se puede repetir.

## Resultados

| Fecha | Escenario | Dónde | Resultado |
|---|---|---|---|
| 2026-12-09 | `misma-hora.js`, 100 clientes | Local (back en `wrangler dev`, Neon de desarrollo) | ✅ 1 reserva creada, 99 "ocupado", 0 inesperadas; limpieza correcta |
| 2026-12-09 | `mezcla.js`, perfil humo (20 usuarios) | Local | ✅ 0 % de errores, 100 % de checks (308). Tiempos no representativos: cada petición local viaja a Neon en São Paulo sin Hyperdrive (lecturas p95 ≈ 3.7 s) |

Pendiente para la demo: correr los perfiles `carga` y `sostenida` contra staging, con Workers Paid y Hyperdrive, y guardar aquí sus resultados.
