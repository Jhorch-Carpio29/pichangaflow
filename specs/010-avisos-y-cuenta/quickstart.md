# Quickstart: Avisos y cuenta del cliente

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. Correr `npm run migrar` (control 4, empresa 8) y `npm run dev`.
- Dos complejos, un cajero, un admin y un cliente con reservas en ambos.

## Escenarios

| # | Pasos | Resultado esperado | Prueba automática |
|---|---|---|---|
| 1 | Con el cajero en Agenda, el cliente sube una captura | La campana del cajero muestra 1 en menos de 2 s; el aviso lleva a Pagos por verificar | `avisos.test.ts` (unit) · e2e campana en vivo |
| 2 | El cajero rechaza el pago | El cliente ve el aviso con el motivo; un segundo cajero sigue viendo su propio contador | `avisos.test.ts` (unit) · integración: lectura por persona |
| 3 | "Marcar todo como leído" | El contador vuelve a 0 en las dos pestañas | `avisos.test.ts` (unit) · e2e "Marcar todo" |
| 4 | El cliente cambia su celular en Mi perfil | Se ve en todos los complejos | `cuenta.test.ts` (unit) · e2e Mi perfil |
| 5 | Cambia su correo | No cambia hasta abrir el enlace del correo nuevo | `cuenta.test.ts` (unit) · e2e correo pendiente |
| 6 | Abre Historial | Ve las reservas de los dos complejos; filtra por uno | `cuenta.test.ts` (unit) · e2e Historial · integración cursor |
| 7 | Una reserva pagada empieza en 1 h 50 min; la tarea corre 3 veces | Un solo correo y un solo aviso | `avisos.test.ts` (unit) · integración: dos ejecuciones a la vez |
| 8 | El complejo cancela una reserva pagada | El cliente recibe correo con la devolución | `mis-reservas.test.ts` / `gestion-reservas.test.ts` (unit) |
| 9 | Descargar mis datos | JSON con perfil y reservas de los dos complejos | `cuenta.test.ts` (unit) · `rutas-avisos-y-cuenta.test.ts` |
| 10 | Eliminar la cuenta con una reserva futura | Se le pide cancelarla primero | `cuenta.test.ts` (unit) · `rutas-avisos-y-cuenta.test.ts` (409) · e2e Privacidad |
| 11 | Eliminar la cuenta sin pendientes | No puede ingresar; el complejo ve "Cliente eliminado" y los reportes no cambian | `cuenta.test.ts` (unit) · integración: anonimizar y eliminar |
| 12 | Marcar el complejo A como favorito y abrir Historial en B | A aparece en favoritos | `cuenta.test.ts` (unit) · e2e Historial (corazón) |
| 13 | Un garitero abre `/api/avisos` de otro complejo, o un cliente abre avisos de caja | No los ve | `avisos.test.ts` (unit) · integración RLS · matriz de rutas |

## Pruebas

```powershell
npm run verificar
```

```powershell
npm run test:unit
```

```powershell
npx vitest run --project integracion --no-file-parallelism
```

```powershell
npx playwright test
```
