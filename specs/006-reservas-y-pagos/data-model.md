# Data Model: Reservas y pagos

Base de cada empresa, migración 3. Toda tabla lleva `empresa_id`, RLS forzada y permisos para `pf_empresa`. Montos en céntimos; fechas con zona horaria.

## Tablas

| Tabla | Campos | Reglas |
|---|---|---|
| `reserva` | `id`, `cancha_id`, `rango` (`tstzrange`), `turnos` (1–4), `monto`, `estado`, `vence_en`, `usuario_id`, `cliente_nombre`, `cliente_correo`, `cliente_celular`, `motivo`, `reprogramada_desde`, `diferencia_por_cobrar`, `origen` (`web`), `creada_en` | `EXCLUDE USING gist (cancha_id WITH =, rango WITH &&) WHERE (estado IN ('separada', 'por_verificar', 'pagada'))` |
| `pago` | `id`, `reserva_id`, `medio` (`yape`, `plin`), `monto`, `captura_clave`, `numero_operacion`, `estado` (`por_verificar`, `confirmado`, `rechazado`), `verificado_por`, `verificado_en`, `creado_en` | Un pago por verificar por reserva |
| `devolucion` | `id`, `reserva_id`, `monto`, `estado` (`pendiente`, `hecha`), `motivo`, `creada_en` | Solo para reservas pagadas canceladas dentro del plazo |
| `reserva_historial` | `id`, `reserva_id`, `de`, `a`, `usuario_id` (o nulo si fue el sistema), `motivo`, `creado_en` | Solo inserción |

## Estados de una reserva

```text
separada ──captura──▶ por_verificar ──confirmar──▶ pagada ──cancelar──▶ cancelada
    │                       │                         │
    ├──vence──▶ vencida     └──rechazar──▶ cancelada  └──reprogramar──▶ pagada (otro horario, una vez)
    └──cancelar──▶ cancelada
```

`separada`, `por_verificar` y `pagada` ocupan el horario. `vencida` y `cancelada` lo liberan y son finales.

## Turno (amplía el de la 005)

| Estado nuevo | Cuándo |
|---|---|
| `en_proceso` | Hay una reserva separada (vigente) o por verificar |
| `reservado` | Hay una reserva pagada |

## Redis (caché y candados, siempre con vencimiento)

| Clave | Valor | Vence |
|---|---|---|
| `candado:<empresa>:<cancha>:<inicio ISO>` | id de la reserva en curso | Tiempo de separación |
| `disponibilidad:<empresa>:<fecha>` | Turnos del día armados | 2 s |
