# Quickstart: Eventos y cochera

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. `npm run migrar` (empresa 5) y `npm run dev`.
- Un complejo con 2 canchas, horario y tarifas (005), un cliente, un cajero, un garitero y un admin. Para probar dos gariteros a la vez, usa una ventana de incógnito.

## Escenarios

| # | Pasos | Resultado esperado | Prueba automática |
|---|---|---|---|
| 1 | Como admin, poner la cancha 1 a S/ 400 por día y el complejo a S/ 1 000 por día | La cancha 2, sin tarifa, se ofrece con "precio a acordar" y total "Por definir" | `eventos.test.ts` › "solo el admin las fija…" y "una cancha sin tarifa por día se pide con el total por definir…"; e2e `eventos.spec.ts` › "sin tarifa por día el admin registra…" |
| 2 | Como cliente, solicitar un campeonato de 2 días en la cancha 1 | Ve total S/ 800 y "Esos días están libres"; el admin ve la solicitud en vivo | `eventos.test.ts` › "campeonato de 2 días en la cancha Uno: total S/ 800…"; e2e › "el cliente solicita dos días de dos canchas…" |
| 3 | Con una reserva pagada en esos días, abrir la solicitud | Se ve el choque y no deja aprobar | `eventos.test.ts` › "con una reserva activa en esos días no se aprueba…"; e2e › "el detalle no deja aprobar con choques…"; integración › "los choques muestran reservas, eventos, días cerrados y bloqueos" |
| 4 | Cancelar la reserva desde la agenda y aprobar | Cliente recibe correo con adelanto S/ 400 y plazo; los días salen morados y no se pueden reservar | `eventos.test.ts` › "…al cancelarla se aprueba, aparta los días y avisa al cliente"; integración › "10 aprobaciones a la vez… solo una aparta (SC-002)" |
| 5 | Como cajero, cobrar S/ 400 en Yape | Evento CONFIRMADO; "Mis eventos" muestra pagado S/ 400 y saldo S/ 400; el Yape esperado del turno sube | `pagos-eventos.test.ts` › "con el adelanto de S/ 400 en Yape queda confirmado…"; e2e › "caja cobra el adelanto en Yape…" y "el cliente ve sus eventos…" |
| 6 | Registrar desde el panel un evento sin pagarlo y esperar el plazo | Pasa a CANCELADO y sus días se liberan | `pagos-eventos.test.ts` › "sin adelanto pasado el plazo se cancela solo…"; integración › "el adelanto vencido cancela, libera los días…" |
| 7 | Cancelar el evento confirmado con más horas de la política | Devolución pendiente de S/ 400 en caja | `pagos-eventos.test.ts` › "con tiempo se devuelve todo lo pagado…"; e2e › "el admin cancela un evento pagado…" |
| 8 | Registrar un concierto con aforo 300, cobrar el adelanto y generar 200 General y 50 VIP | Descarga de 250 entradas; no deja generar más de 300; el organizador las imprime desde "Mis eventos" | `entradas.test.ts` › "200 General y 50 VIP…" y "se suman al mismo tipo y nunca pasan el aforo"; e2e › "en un concierto confirmado el admin genera entradas…" y "quien organiza un concierto confirmado imprime sus entradas…" |
| 9 | Como garitero el día del concierto, escanear una entrada | "Válida · General"; el aforo sube en vivo para el admin | `puerta.test.ts` › "una VIP válida entra y queda usada…"; e2e `puerta.spec.ts` › "digita un código: Válida · VIP en grande…" |
| 10 | Escanear la misma entrada en dos celulares a la vez | Solo una ve "Válida"; la otra "Ya usada" con la hora | integración › "20 validaciones a la vez de la misma entrada: solo una entra (SC-003)…" |
| 11 | Anular una entrada y escanearla | "Rechazada · anulada" | `puerta.test.ts` › "rechaza las anuladas, las de otra fecha y las de otro evento" |
| 12 | Como garitero, buscar por DNI en "Reservas de hoy" | Aparece la reserva con su estado | `puerta.test.ts` › "busca por DNI o nombre…"; e2e › "en reservas de hoy busca por DNI…" |
| 13 | Configurar la cochera con 20 espacios, S/ 3 por hora y 2 horas gratis; con el turno del garitero abierto, ingresar ABC-123 | 19 libres | `cochera.test.ts` › "20 espacios a S/ 3: ABC-123 entra, quedan 19…"; e2e `cochera.spec.ts` › "el admin abre la cochera…" y "el garitero registra ABC-123…"; integración › "con la cochera casi llena, 6 ingresos a la vez…" |
| 14 | Darle salida a las 2 h 10 min sin reserva y cobrar en efectivo | S/ 9 y entra al turno del garitero | `cochera.test.ts` › "…sale a las 2 h 10 min y paga S/ 9 en efectivo" y "con una reserva pagada de hoy descuenta las horas gratis…"; e2e › "con cobro y sin turno abierto, pide abrir el turno…" |
| 15 | Como cliente o cajero abrir `/api/puerta/validar`; como garitero abrir `/api/ventas` | 403 | `rutas-eventos-y-cochera.test.ts` y `rutas-caja-y-tienda.test.ts` (cada rol contra cada ruta, SC-006) |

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
