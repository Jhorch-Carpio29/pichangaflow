# Implementation Plan: Servicios externos

**Branch**: `013-servicios-externos` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

1. **Documentos**: puerto `ConsultaDocumentos` con un adaptador en cadena. Cada proveedor (Decolecta, apiperu.dev, Factiliza) traduce su respuesta al mismo formato. La cadena reparte un plazo total de 2 s con `AbortSignal.timeout` y salta al siguiente ante error, 404 o tiempo vencido.
2. **Caché y límite**: puerto `CacheExterna` sobre Workers KV con vencimiento (`expirationTtl`), y puerto `LimiteConsultas` sobre Redis (`INCR` + `EXPIRE`). En memoria para pruebas y local.
3. **Clima**: puerto `FuenteClima` con Open-Meteo (`hourly=temperature_2m,precipitation_probability,weather_code`, `timezone=America/Lima`). La ruta pública lee la ubicación de la vista pública (ya en KV) y guarda el día en caché 1 hora.
4. **Web**: `CampoDni` y `CampoRuc` consultan al completar los dígitos y llenan el campo hermano del formulario si está vacío. La barra de separar pide el clima solo si la cancha elegida no es techada.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior
**Primary Dependencies**: Las actuales; nada nuevo.
**Storage**: sin cambios en las bases. Caché en KV (`externo:dni:*` 1 día, `externo:ruc:*` 30 días, `externo:clima:*` 1 hora) y contador en Redis (`consultas:{usuario}:{fecha}`).
**Testing**: Vitest (dígito verificador del RUC, nombres con mayúscula inicial, cadena con respaldo y plazo, cada proveedor con respuestas reales de su documentación, caché, límite, descripción del clima, matriz de roles); Playwright con axe (DNI en mostrador y perfil, RUC en empresa y comprobante, clima en la barra de separar).
**Target Platform**: Cloudflare Workers
**Project Type**: Aplicación web en monorepo
**Performance Goals**: ≤ 2 s por consulta (RNF-REN-06); desde caché < 100 ms.
**Constraints**: ningún servicio externo detiene una operación; sin DNI completos en logs.
**Scale/Scope**: 3 rutas nuevas, 2 campos reutilizables en 5 formularios y el clima en la barra de separar.

## Constitution Check

- Capas: dominio (RUC, nombres, clima) → aplicación (casos de uso y puertos) → infraestructura (APIs, KV, Redis) → interfaz (rutas). ✅
- Seguridad: sesión y roles en cada ruta, límite diario contra la enumeración de DNIs, claves solo como secretos. ✅
- Disponibilidad: respaldo en cadena y entrada manual (RNF-DIS-04). ✅
- Caché: KV para respuestas externas (criterio 11 de la rúbrica). ✅
- Pruebas: unitarias ≥ 90 % y e2e con axe. ✅

## Project Structure

```text
packages/shared/src/externos/index.ts                       esquemas, esRucValido, describirClima
apps/api/src/domain/externos/documentos.ts                  nombres con mayúscula inicial
apps/api/src/application/puertos/externos.ts                ConsultaDocumentos, FuenteClima, CacheExterna, LimiteConsultas
apps/api/src/application/casos-de-uso/externos/consultas.ts consultarDni, consultarRuc, climaDelDia
apps/api/src/infrastructure/externos/                       documentos-en-cadena.ts, open-meteo.ts, cache-externa.ts
apps/api/src/interface/http/rutas/externos.ts               /api/consultas/*, /api/publico/clima
apps/web/src/modulos/externos/                              api.ts, campo-dni.tsx, campo-ruc.tsx, clima-del-turno.tsx
```
