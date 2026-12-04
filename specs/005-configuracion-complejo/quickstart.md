# Quickstart: Configuración del complejo y canchas

## Antes de empezar

- `apps/api/.dev.vars` apunta a la rama `desarrollo` de Neon.
- Migrar: `npm run migrar` (control 3 y empresa 2).
- Levantar: `npm run dev`. R2, KV y el cron se simulan en local.
- Tener un Admin de empresa en un complejo, por ejemplo `pruebalocal`.

## Escenarios

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | En `http://pruebalocal.localhost:3000/panel/complejo` subir logo, elegir color y guardar | El ingreso del complejo y el menú muestran el logo y el color |
| 2 | Elegir un color muy claro | Aviso de ajuste y color oscurecido |
| 3 | Subir un PDF como logo | Mensaje claro y nada cambia |
| 4 | Crear 3 canchas y moverlas en el plano; recargar | Siguen en su lugar |
| 5 | Mover una cancha solo con el teclado | Se mueve y se guarda |
| 6 | En `/panel/tarifas`: lunes 08:00–23:00, turnos de 60 min; tarifas S/ 60 hasta 18:00 y S/ 90 después | "Turnos del día" del lunes: 15 turnos, el de 19:00 cuesta S/ 90 |
| 7 | Guardar dos franjas que se cruzan | Error que marca el cruce |
| 8 | Marcar un feriado como cerrado | Ese día no tiene turnos |
| 9 | Bloquear la cancha 1 de 14:00 a 16:00 | Esos turnos salen bloqueados con su motivo |
| 10 | Subir el QR de Yape con número y titular y activarlo | Queda activo |
| 11 | Sin ingresar, abrir `http://pruebalocal.localhost:3000` | Perfil, fotos, mapa, canchas y precio desde; sin datos privados |
| 12 | Ingresar como Cajero y abrir `/panel/canchas` | Vuelve a su inicio; el back le deja consultar canchas, horario y turnos, pero responde 403 si intenta cambiarlos |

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

Todas pasan. La cobertura de dominio y aplicación se mantiene en 80 % o más.
