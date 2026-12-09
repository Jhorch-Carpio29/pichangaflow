# Implementation Plan: Avisos y cuenta del cliente

**Branch**: `010-avisos-y-cuenta` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-avisos-y-cuenta/spec.md`

## Summary

Los avisos se guardan en la base de cada empresa (tabla `aviso`, dirigida a una persona o a un rol) y se crean en la misma transacción que el hecho que los origina. La sala en vivo ya existente reenvía un mensaje corto `{ tipo: "avisos", para }`; solo las pantallas a las que va dirigido piden de nuevo el contador, así una empresa con mil clientes conectados no se llena de pedidos. La lectura es por persona: una marca "leído hasta" para "marcar todo" y filas sueltas para cada aviso abierto.

La cuenta del cliente vive en la base de control. Se agrega el celular, el cambio de correo con enlace y la eliminación. Para no consultar todas las empresas, la base de control guarda la lista `cliente_empresa` (dónde reservó y qué marcó como favorito). Se llena al separar una reserva o pedir un evento, y una sola vez para lo ya existente desde `npm run migrar`. El historial y la descarga de datos consultan en paralelo solo esas empresas.

El recordatorio usa la tarea de cada minuto. Una sola sentencia `update ... returning` marca y devuelve las reservas a recordar, así dos ejecuciones nunca mandan dos correos.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Sin librerías nuevas

**Storage**:
- Control, migración 4: `usuario.celular`, `usuario.eliminado_en`, `token_acceso` acepta el tipo `cambio_correo` con `dato` (el correo nuevo) y la tabla `cliente_empresa`.
- Empresa, migración 8: tablas `aviso`, `aviso_lectura` y `aviso_marca`, columna `reserva.recordatorio_para` e índices.

**Testing**:
- Vitest con dobles: destinos de cada aviso, contador, permisos de lectura, perfil, correo pendiente, reglas de eliminación y ventana del recordatorio.
- Integración con PostgreSQL real:
  - aviso en la misma transacción;
  - RLS entre dos empresas;
  - recordatorio sin duplicados con dos ejecuciones a la vez;
  - historial de 3 empresas;
  - eliminación que anonimiza sin cambiar los totales;
  - llenado de `cliente_empresa`.
- Playwright con axe: campana en vivo, Mi perfil, Historial, Privacidad y favorito.
- Cada rol contra cada ruta.

**Target Platform**: Cloudflare Workers; local con `wrangler dev`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: aviso visible en menos de 2 s (SC-001); campana con p95 < 1 s con 10 000 avisos (SC-002); historial de 10 empresas en menos de 2 s (SC-003)

**Constraints**:
- Ningún pedido consulta todas las empresas.
- Los mensajes en vivo no llevan datos personales.
- Los correos y avisos que fallan no deshacen la operación.
- Los avisos se guardan 90 días.

**Scale/Scope**: unas 12 rutas, la campana en el encabezado y 3 pantallas del cliente (Mi perfil, Historial y Privacidad), más el corazón de favorito

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código. Se actualiza `base-de-datos.md` |
| II. Cada empresa, aislada | Sí | Los avisos viven en la base de la empresa, con RLS; el historial abre cada base con su propia conexión y su `enEmpresa` |
| III. Arquitectura limpia | Sí | Destinos, ventana del recordatorio y reglas de eliminación en el dominio; puertos `RepositorioAvisos` y `CuentaCliente`; SQL solo en infraestructura |
| IV. Las cuatro pruebas | Sí | Unitarias, integración, end-to-end con axe y cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Eliminar una cuenta no toca montos ni estados; no se puede eliminar con reservas activas a futuro |
| VI. Seguridad y privacidad | Sí | Ley 29733: descarga y eliminación; la eliminación pide contraseña; el cambio de correo se confirma; se cierran las sesiones |
| VII. Gasto mínimo | Sí | Sin servicios nuevos; usa la sala, la tarea programada y Resend que ya existen |
| VIII. Paneles claros | Sí | Campana con contador y enlace a la pantalla que resuelve cada aviso |

Resultado: pasa.

## Project Structure

```text
db/migrations/control/           Migración 4
db/migrations/tenant/            Migración 8

packages/shared/src/avisos/      Esquemas de aviso, página de avisos y contador
packages/shared/src/cuenta/      Perfil, cambio de correo y contraseña, historial, eliminación y favoritos

apps/api/src/
├── domain/avisos/               Quién ve cada destino, textos y enlaces de cada tipo, ventana del recordatorio
├── domain/cuenta/               Validación del perfil y reglas de eliminación
├── application/
│   ├── puertos/avisos.ts, cuenta.ts
│   └── casos-de-uso/avisos/     listar, contar, marcar, recordar, limpiar
│       casos-de-uso/cuenta/     perfil, correo, clave, historial, mis datos, eliminar, favoritos
├── infrastructure/base-de-datos/repositorio-avisos.ts, repositorio-cuenta.ts
│   (y avisos nuevos en los repositorios de reservas, pagos, eventos y productos)
├── interface/http/rutas/avisos.ts, cuenta.ts
└── interface/programadas.ts     Recordatorios cada minuto y limpieza diaria

apps/api/scripts/migrar.ts       Llena `cliente_empresa` con lo ya existente

apps/web/src/
├── components/plantilla/        Campana en el encabezado
├── modulos/avisos/              Campana, lista y contador en vivo
├── modulos/cuenta/              Mi perfil, Historial, Privacidad y favorito
└── app/complejo/[subdominio]/cuenta/perfil, historial, privacidad, correo/confirmar
```

**Structure Decision**: las opciones Mi perfil, Historial y Privacidad ya están en el menú del cliente; hoy caen en "Próximamente". La campana va en el encabezado de la plantilla del panel, para todos los roles de empresa.

## Tareas manuales

Ninguna: sin servicios ni secretos nuevos. Las migraciones y el llenado los aplica el CI con `npm run migrar`.

## Complexity Tracking

Sin violaciones.
