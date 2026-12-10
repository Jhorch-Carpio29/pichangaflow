# Implementation Plan: Correo, colas y respaldo

**Branch**: `017-correo-colas-respaldo` | **Spec**: [spec.md](spec.md)

## Summary

Los correos pasan por Cloudflare Queues y el back responde sin esperar a Resend. Un workflow de GitHub Actions respalda cada base en R2 todos los días y prueba que cada copia se restaura. Todo es gratis.

## Technical Context

- **Cloudflare Queues** (plan Free: 10 000 operaciones al día, unos 3 300 correos; Resend gratis permite 100 al día, así que sobra). El mismo Worker del back produce y consume.
- **Respaldo**: `pg_dump -Fc` con la imagen `postgres:17` (la versión de Neon), subido con `wrangler r2 object put` usando el token que ya publica. Restauración en un servicio `postgres:17` del propio job: no toca Neon ni crea bases allí.
- **Retención**: regla de ciclo de vida del bucket (30 días), en el panel.

## Diseño

| Pieza | Archivo | Qué hace |
|---|---|---|
| `CorreoEnCola` | `apps/api/src/infrastructure/correo/cola-correos.ts` | Implementa `EnviadorCorreos`: deja el correo en la cola |
| `entregarCorreos` | mismo archivo | Consumidor: envía cada mensaje con Resend; si falla, `retry` en 60 s |
| Conexión | `abrir-dependencias.ts`, `entorno.ts`, `index.ts` | Con `CORREOS` usa la cola; el Worker exporta `queue` |
| `wrangler.jsonc` | `apps/api` | Productor y consumidor de `pichangaflow-correos` (solo producción) |
| Respaldo | `.github/workflows/respaldo.yml` y `infra/respaldo.sh` | Copia, restaura, compara y sube a R2 |

## Constitution Check

- Capas: la cola es un adaptador más del puerto `EnviadorCorreos`; los casos de uso no cambian.
- Seguridad: el respaldo usa los secretos que ya existen en GitHub; el bucket es privado.
- Bases: solo se crean bases `pfprueba_` y solo en el Postgres temporal del job.
- Costo: Queues, R2 (10 GB) y Actions dentro de lo gratis.
