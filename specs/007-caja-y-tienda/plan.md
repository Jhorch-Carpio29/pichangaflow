# Implementation Plan: Caja y tienda

**Branch**: `007-caja-y-tienda` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/007-caja-y-tienda/spec.md`

## Summary

El cajero abre un turno de caja y todo cobro (reserva en mostrador, diferencia de reprogramación, venta de la tienda) queda como un movimiento de ese turno; al cerrar, lo esperado sale de sumar los movimientos. La reserva en mostrador reutiliza las reglas y candados de la 006 y nace pagada. La tienda descuenta stock con una sola operación que falla si no alcanza. Cada cobro puede emitir un comprobante interno numerado para imprimir, enviar por correo o por WhatsApp. Los cambios de stock y de caja llegan en vivo por la sala de la empresa.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Se suma `@zxing/browser` en el front, cargada solo al abrir la cámara cuando el navegador no tiene `BarcodeDetector`

**Storage**: `pf_<subdominio>`: migración 4 (cliente de mostrador, turno y movimientos de caja, productos, inventario, ventas y comprobantes; cambios a reserva y devolución). R2 `pichangaflow-archivos` en `productos/` para las fotos

**Testing**: Vitest con dobles (cierre de caja, vuelto, stock, idempotencia, reglas de inasistencia), integración con PostgreSQL real (20 ventas simultáneas de la última unidad, un solo turno abierto, RLS de las tablas nuevas), Playwright con axe (turno, mostrador, tienda con escáner simulado, inventario, cierre) y cada rol contra cada ruta

**Target Platform**: Cloudflare Workers con Durable Objects; local con `wrangler dev`

**Project Type**: Aplicación web en monorepo

**Performance Goals**: Cobrar con p95 ≤ 800 ms (RNF-REN-02); avisos en vivo en menos de 1 s (RNF-REN-04)

**Constraints**: Montos en céntimos; cobros idempotentes; movimientos de caja e inventario solo inserción; turnos cerrados inmutables

**Scale/Scope**: 30 rutas y 8 pantallas (turno de caja, movimientos, nueva reserva, comprobante, tienda, productos, inventario y cierres de caja), más acciones nuevas en la agenda del día

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código. `base-de-datos.md` ya define turno, movimientos, producto, venta y comprobante; se suma el cliente de mostrador |
| II. Cada empresa, aislada | Sí | Tablas nuevas con RLS forzada en la base de cada empresa; avisos por la sala de la empresa |
| III. Arquitectura limpia | Sí | Cierre, vuelto, stock e inasistencia en el dominio; puertos para caja, productos, ventas y comprobantes |
| IV. Las cuatro pruebas | Sí | Unitarias, integración con concurrencia real, end-to-end con axe y cada rol contra cada ruta |
| V. Reservas y dinero | Sí | Céntimos; movimientos solo inserción; un turno abierto por persona; stock con `update … where stock >= n`; cobros idempotentes con id del navegador; auditoría de cada operación |
| VI. Seguridad y privacidad | Sí | Caja y tienda solo para cajero y admin; el DNI del cliente solo lo ve el personal; avisos sin datos personales |
| VII. Gasto mínimo | Sí | Sin servicios nuevos: comprobante con impresión del navegador, correo actual y `wa.me`; escáner con la API del navegador |
| VIII. Paneles claros | Sí | Pantallas pensadas para el celular del cajero, con totales grandes, vuelto visible y stock bajo resaltado |

Resultado: pasa.

## Project Structure

```text
db/migrations/tenant/            Migración 4

packages/shared/src/caja/        Esquemas de turno, movimientos, mostrador y comprobante
packages/shared/src/tienda/      Esquemas de producto, inventario y venta

apps/api/src/
├── domain/caja/                 Cierre (esperado y diferencia), vuelto, reglas de inasistencia
├── domain/tienda/               Validaciones de producto, carrito y stock
├── application/
│   ├── puertos/caja.ts          Turnos, movimientos, clientes de mostrador y comprobantes
│   ├── puertos/tienda.ts        Productos, inventario y ventas
│   └── casos-de-uso/caja/, tienda/
├── infrastructure/base-de-datos/  Repositorios de caja y tienda
└── interface/http/rutas/        caja, mostrador, comprobantes, productos, inventario y ventas

apps/web/src/
├── app/complejo/[subdominio]/panel/
│   ├── turno/, movimientos/, reservas/nueva/, comprobantes/[numero]/
│   ├── tienda/, productos/, inventario/, cierres/
└── modulos/caja/, modulos/tienda/
```

**Structure Decision**: Las rutas de pantalla ya existen en el menú de cada rol (`/panel/turno`, `/panel/tienda`, `/panel/reservas/nueva`, `/panel/productos`, `/panel/inventario`, `/panel/cierres`); se suman "Tienda" y "Turno de caja" al menú del admin. La agenda del día (006) gana las acciones cancelar, reprogramar, inasistencia y WhatsApp para el personal.

## Tareas manuales

Ninguna: no hay servicios ni secretos nuevos.

## Complexity Tracking

Sin violaciones.
