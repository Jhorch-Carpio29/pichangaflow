# Quickstart: Reservas y pagos

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. Redis es opcional en local: sin `UPSTASH_REDIS_REST_URL` se usa solo la base (el candado de PostgreSQL basta).
- `npm run migrar` (empresa 3) y `npm run dev`.
- Un complejo con canchas, horario, tarifas y Yape activo (005), un cliente con correo confirmado y un cajero.

## Escenarios

| # | Pasos | Resultado esperado | Prueba automática |
|---|---|---|---|
| 1 | Sin ingresar, abrir el complejo y elegir mañana | Turnos con precio y mapa en colores | `disponibilidad.spec.ts` |
| 2 | Pulsar "Separar" en un turno sin sesión | Pide ingresar y vuelve al mismo turno | `disponibilidad.spec.ts` |
| 3 | Separar 2 turnos seguidos | Una reserva con la suma de precios y la cuenta regresiva | `separar.test.ts`, `disponibilidad.spec.ts` |
| 4 | En otro navegador mirar el mismo día | El turno se ve amarillo sin recargar | `reservas.spec.ts` |
| 5 | Subir la captura | La reserva queda "por verificar" y aparece en "Pagos por verificar" del cajero | `reservas.spec.ts` |
| 6 | El cajero confirma | La reserva queda pagada, el turno rojo y llega el correo | `reservas.spec.ts`, `verificar.test.ts` |
| 7 | Separar otra y esperar el tiempo de separación | Vence y el turno vuelve a verde | `disponibilidad.test.ts`, `mis-reservas.spec.ts` |
| 8 | Rechazar un pago con motivo | Reserva cancelada, turno libre y correo con el motivo | `verificar.test.ts`, `caja.spec.ts` |
| 9 | Cancelar una reserva pagada dentro del plazo | Cancelada con devolución pendiente | `mis-reservas.test.ts`, `mis-reservas.spec.ts` |
| 10 | Reprogramar una reserva pagada | Cambia de horario; no se puede reprogramar de nuevo | `mis-reservas.test.ts`, `mis-reservas.spec.ts` |
| 11 | Abrir la captura de otro cliente | 404 | `rutas-reservas.test.ts` |
| 12 | El admin bloquea un turno de hoy con el mapa abierto en otra ventana | El turno se ve gris sin recargar | `calendario.test.ts` |
| 13 | Cortar la conexión (modo avión) y volver | La pantalla muestra el estado actual sin recargar la página | `mis-reservas.spec.ts` |

Para probar varios roles a la vez, usa una ventana de incógnito u otro perfil del navegador: la sesión es una por navegador.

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
