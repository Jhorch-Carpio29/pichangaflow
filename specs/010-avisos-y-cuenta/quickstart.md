# Quickstart: Avisos y cuenta del cliente

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon. Correr `npm run migrar` (control 4, empresa 8) y `npm run dev`.
- Dos complejos, un cajero, un admin y un cliente con reservas en ambos.

## Escenarios

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Con el cajero en Agenda, el cliente sube una captura | La campana del cajero muestra 1 en menos de 2 s; el aviso lleva a Pagos por verificar |
| 2 | El cajero rechaza el pago | El cliente ve el aviso con el motivo; un segundo cajero sigue viendo su propio contador |
| 3 | "Marcar todo como leído" | El contador vuelve a 0 en las dos pestañas |
| 4 | El cliente cambia su celular en Mi perfil | Se ve en todos los complejos |
| 5 | Cambia su correo | No cambia hasta abrir el enlace del correo nuevo |
| 6 | Abre Historial | Ve las reservas de los dos complejos; filtra por uno |
| 7 | Una reserva pagada empieza en 1 h 50 min; la tarea corre 3 veces | Un solo correo y un solo aviso |
| 8 | El complejo cancela una reserva pagada | El cliente recibe correo con la devolución |
| 9 | Descargar mis datos | JSON con perfil y reservas de los dos complejos |
| 10 | Eliminar la cuenta con una reserva futura | Se le pide cancelarla primero |
| 11 | Eliminar la cuenta sin pendientes | No puede ingresar; el complejo ve "Cliente eliminado" y los reportes no cambian |
| 12 | Marcar el complejo A como favorito y abrir Historial en B | A aparece en favoritos |
| 13 | Un garitero abre `/api/avisos` de otro complejo, o un cliente abre avisos de caja | No los ve |

## Pruebas

```powershell
npm run verificar
```

```powershell
npm run test:unit
```

```powershell
npx playwright test
```
