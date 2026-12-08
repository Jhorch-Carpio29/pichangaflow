# Quickstart: Caja y tienda

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 4) y `npm run dev`.
- Un complejo con canchas, horario y tarifas (005), un cajero y un admin. Para probar dos cajas a la vez, usa una ventana de incógnito.

## Escenarios

| # | Pasos | Resultado esperado | Prueba automática |
|---|---|---|---|
| 1 | El cajero entra a "Tienda" sin turno | Se le pide abrir su turno | e2e `turno-caja` (sin turno lleva a abrirlo) y `mostrador` (pide abrir turno) |
| 2 | Abrir turno con S/ 100 y registrar un egreso de S/ 20 "Hielo" | El efectivo esperado es S/ 80 | e2e `turno-caja` (abre con S/ 100 y anota un egreso); integración `caja-y-tienda` (movimientos por medio) |
| 3 | "Nueva reserva": DNI nuevo, nombre y celular; elegir un turno libre de S/ 90 y cobrar con S/ 100 | Vuelto S/ 10, reserva pagada y el turno rojo en el mapa público sin recargar | e2e `mostrador` (vuelto y comprobante); integración (nace pagada, turno tomado no se vende) |
| 4 | Emitir el comprobante con DNI y enviarlo por WhatsApp | Comprobante numerado con la leyenda "no válido para SUNAT" y el mensaje escrito | e2e `mostrador` (Comprobante: leyenda, correo y WhatsApp); integración (número correlativo) |
| 5 | Como admin, crear "Agua 625 ml" (código 7750001, stock 3, mínimo 2) | Aparece en el inventario con su valor | e2e `productos` (crea con stock inicial e inventario) |
| 6 | En la tienda, escanear o digitar 7750001 dos veces y cobrar en Yape | Stock 1, aviso de stock bajo en la tienda y en el inventario | e2e `tienda` (lector de código) y `anular-ventas` (stock bajo llega en vivo) |
| 7 | Con dos cajas, intentar vender 1 agua en cada una a la vez | Solo una venta se completa; la otra ve "sin stock" | e2e `caja-y-tienda` (dos cajas); integración (10 y 20 ventas a la vez de la última unidad, SC-003) |
| 8 | Como admin, anular la venta del paso 6 con motivo | Stock vuelve y el Yape esperado baja | e2e `anular-ventas`; unitaria `ventas`; integración (anular ventas) |
| 9 | Cancelar desde la agenda una reserva pagada dentro del plazo y marcar su devolución hecha en efectivo | El efectivo esperado baja en el monto devuelto | e2e `gestion-reservas` (cancela y marca devolución hecha); integración (devolución en efectivo una sola vez) |
| 10 | Marcar inasistencia de una reserva pagada antes y después de 15 minutos del inicio | Antes no deja; después queda "no se presentó" | unitaria `gestion-reservas` (15 minutos); e2e e integración (inasistencia) |
| 11 | Cerrar el turno contando S/ 5 menos en efectivo | Diferencia −S/ 5.00 guardada; el admin la ve en "Cierres de caja" | e2e `turno-caja` (cierra viendo lo que falta y Cierres de caja); integración (el cierre fija lo contado) |
| 12 | Como garitero o cliente, abrir `/api/caja/turno` o `/api/productos` | 403 | unitaria `rutas-caja-y-tienda` (cada rol contra cada ruta, SC-006) |

## Pruebas

```powershell
npm run verificar
```

```powershell
npm run test:unit
```

```powershell
npm run test:integracion
```

```powershell
npm run test:e2e
```
