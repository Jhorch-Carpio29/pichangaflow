# Implementation Plan: Borde y caché

**Branch**: `016-borde-y-cache` | **Spec**: [spec.md](spec.md)

## Summary

Se agregan las dos cachés de la arquitectura que faltaban (3: memoria del Worker y Cache API) y se deja documentado el borde. Sin tablas nuevas ni servicios de pago.

## Technical Context

- **Memoria del Worker**: un `Map` del módulo, con vencimiento y tope de entradas. Vive mientras el Worker siga caliente; cada centro de datos tiene la suya.
- **Cache API** (`caches.default`): caché del centro de datos de Cloudflare, gratis. Una respuesta de un Worker no pasa por las reglas del CDN, por eso se guarda desde el código.
- **Reglas del panel**: HTTPS, HSTS, WAF, Bot Fight Mode, Tiered Cache, Brotli, HTTP/3 y Early Hints se activan en el panel de la zona (guía en `infra/README.md`, sección 16).

## Diseño

| Pieza | Archivo | Qué hace |
|---|---|---|
| `MemoriaConVencimiento` | `apps/api/src/infrastructure/cache/memoria.ts` | Guarda valores con vencimiento y tope |
| `EmpresasConMemoria` | `apps/api/src/infrastructure/cache/empresas-con-memoria.ts` | Envuelve el repositorio de empresas: recuerda `buscarPorSubdominio` 15 s y olvida al crear, editar, cambiar estado o marca |
| `desdeElBorde` | `apps/api/src/interface/http/cache-borde.ts` | Busca la respuesta en `caches.default`; si no está, la crea, la guarda solo si es 200 y marca `x-cache` |
| Rutas | `archivos.ts`, `publico.ts` | Usan `desdeElBorde` con 1 año y 30 s |
| HSTS | `apps/web/next.config.ts`, `app.ts` | Un año con subdominios en front y back |

## Constitution Check

- Principio V (frescura): nada con sesión, precio final, pago, stock ni reserva entra a caché.
- Costo: todo es gratis (Cache API y memoria no se cobran).
- Pruebas: unitarias de la memoria, del repositorio con memoria y del helper del borde con una caché falsa.
