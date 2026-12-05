# Quickstart: Caja y tienda

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 4) y `npm run dev`.
- Un complejo con canchas, horario y tarifas (005), un cajero y un admin. Para probar dos cajas a la vez, usa una ventana de incógnito.

## Escenarios

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | El cajero entra a "Tienda" sin turno | Se le pide abrir su turno |
| 2 | Abrir turno con S/ 100 y registrar un egreso de S/ 20 "Hielo" | El efectivo esperado es S/ 80 |
| 3 | "Nueva reserva": DNI nuevo, nombre y celular; elegir un turno libre de S/ 90 y cobrar con S/ 100 | Vuelto S/ 10, reserva pagada y el turno rojo en el mapa público sin recargar |
| 4 | Emitir el comprobante con DNI y enviarlo por WhatsApp | Comprobante numerado con la leyenda "no válido para SUNAT" y el mensaje escrito |
| 5 | Como admin, crear "Agua 625 ml" (código 7750001, stock 3, mínimo 2) | Aparece en el inventario con su valor |
| 6 | En la tienda, escanear o digitar 7750001 dos veces y cobrar en Yape | Stock 1, aviso de stock bajo en la tienda y en el inventario |
| 7 | Con dos cajas, intentar vender 1 agua en cada una a la vez | Solo una venta se completa; la otra ve "sin stock" |
| 8 | Como admin, anular la venta del paso 6 con motivo | Stock vuelve y el Yape esperado baja |
| 9 | Cancelar desde la agenda una reserva pagada dentro del plazo y marcar su devolución hecha en efectivo | El efectivo esperado baja en el monto devuelto |
| 10 | Marcar inasistencia de una reserva pagada antes y después de 15 minutos del inicio | Antes no deja; después queda "no se presentó" |
| 11 | Cerrar el turno contando S/ 5 menos en efectivo | Diferencia −S/ 5.00 guardada; el admin la ve en "Cierres de caja" |
| 12 | Como garitero o cliente, abrir `/api/caja/turno` o `/api/productos` | 403 |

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
