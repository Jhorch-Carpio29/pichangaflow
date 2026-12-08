# Quickstart: Eventos y cochera

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 5) y `npm run dev`.
- Un complejo con 2 canchas, horario y tarifas (005), un cliente, un cajero, un garitero y un admin. Para probar dos gariteros a la vez, usa una ventana de incógnito.

## Escenarios

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Como admin, poner la cancha 1 a S/ 400 por día y el complejo a S/ 1 000 por día | La cancha 2 no se ofrece para eventos |
| 2 | Como cliente, solicitar un campeonato de 2 días en la cancha 1 | Ve total S/ 800; el admin ve la solicitud en vivo |
| 3 | Con una reserva pagada en esos días, abrir la solicitud | Se ve el choque y no deja aprobar |
| 4 | Cancelar la reserva desde la agenda y aprobar | Cliente recibe correo con adelanto S/ 400 y plazo; los días salen morados en el mapa público sin recargar y no se pueden reservar |
| 5 | Como cajero, cobrar S/ 400 en Yape | Evento CONFIRMADO; "Mis eventos" muestra pagado S/ 400 y saldo S/ 400; el Yape esperado del turno sube |
| 6 | Registrar desde el panel un evento sin pagarlo y esperar el plazo (o adelantar el reloj) | Pasa a CANCELADO y sus días se liberan |
| 7 | Cancelar el evento confirmado con más horas de la política | Devolución pendiente de S/ 400 en caja |
| 8 | Registrar un concierto con aforo 300, cobrar el adelanto y generar 200 General y 50 VIP | Descarga de 250 entradas; no deja generar más de 300 |
| 9 | Como garitero el día del concierto, escanear una entrada | "Válida · General"; el aforo sube en vivo para el admin |
| 10 | Escanear la misma entrada en dos celulares a la vez | Solo una ve "Válida"; la otra "Ya usada" con la hora |
| 11 | Anular una entrada y escanearla | "Rechazada · anulada" |
| 12 | Como garitero, buscar por DNI en "Reservas de hoy" | Aparece la reserva con su estado |
| 13 | Configurar la cochera con 20 espacios, S/ 3 por hora y 2 horas gratis; con el turno del garitero abierto, ingresar ABC-123 | 19 libres |
| 14 | Darle salida a las 2 h 10 min sin reserva y cobrar en efectivo | S/ 9 y entra al turno del garitero |
| 15 | Como cliente o cajero abrir `/api/puerta/validar`; como garitero abrir `/api/ventas` | 403 |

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
