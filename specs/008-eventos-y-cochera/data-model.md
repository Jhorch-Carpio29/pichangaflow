# Data Model: Eventos y cochera

Base de cada empresa, migración 5. Toda tabla lleva `empresa_id`, RLS forzada y permisos para `pf_empresa`. Montos en céntimos; fechas con zona horaria.

## Cambios a tablas existentes

| Tabla | Cambio |
|---|---|
| `cancha` | Nuevo `tarifa_dia` (nulo = no se alquila por día, `> 0`) |
| `politica` | Nuevo `tarifa_complejo_dia` (nulo = no se alquila el complejo completo) |
| `reserva` | Nuevo `evento_id`; las de `origen = 'evento'` tienen `usuario_id` nulo y `monto = 0` |
| `devolucion` | `reserva_id` opcional; nuevo `evento_id` (exactamente uno de los dos) |
| `movimiento_caja` | Tipos nuevos `evento` y `cochera`; nuevos `evento_id` y `estadia_id` |
| `comprobante` | Nuevo `pago_evento_id` (comprobante del adelanto o del saldo) |

## Tablas nuevas

| Tabla | Campos | Reglas |
|---|---|---|
| `evento` | `id`, `tipo` (`campeonato`, `concierto`, `corporativo`, `celebracion`, `otro`), `usuario_id`, `cliente_mostrador_id`, `cliente_nombre`, `cliente_correo`, `contacto_nombre`, `contacto_celular`, `primer_dia`, `ultimo_dia` (fechas de Lima), `complejo_completo`, `asistentes`, `aforo`, `comentario`, `total_calculado`, `total`, `motivo_ajuste`, `adelanto`, `pagado`, `estado`, `motivo`, `vence_en`, `aprobado_por`, `aprobado_en`, `creado_por`, `creado_en` | `ultimo_dia >= primer_dia`; `aforo` solo en conciertos; `0 <= pagado <= total`; un cliente con cuenta o de mostrador |
| `evento_cancha` | `evento_id`, `cancha_id`, `tarifa_dia` (copia) | Vacía si es complejo completo |
| `pago_evento` | `id` (lo genera el navegador), `evento_id`, `turno_id`, `medio` (`efectivo`, `yape`, `plin`), `monto` (> 0), `recibido`, `numero_operacion`, `creado_por`, `creado_en` | Solo inserción |
| `tipo_entrada` | `id`, `evento_id`, `nombre`, `cantidad` (> 0) | Nombre único por evento; Σ cantidad ≤ aforo |
| `entrada` | `id`, `tipo_entrada_id`, `evento_id`, `codigo` (16 caracteres), `estado` (`valida`, `usada`, `anulada`), `usada_por`, `usada_en`, `motivo_anulacion`, `anulada_por`, `anulada_en` | `codigo` único |
| `registro_ingreso` | `id`, `entrada_id` (nulo si el código no existe), `codigo`, `resultado` (`valida`, `no_existe`, `otro_evento`, `otra_fecha`, `usada`, `anulada`), `garitero_id`, `creado_en` | Solo inserción |
| `cochera` | `espacios` (≥ 0), `tarifa_hora` (≥ 0), `horas_gratis` (≥ 0), `activa` | Una fila; `espacios` no baja de los ocupados |
| `estadia_cochera` | `id` (lo genera el navegador), `placa` (mayúsculas, sin espacios), `tipo` (`auto`, `moto`, `otro`), `reserva_id`, `ingreso`, `ingreso_por`, `salida`, `salida_por`, `minutos`, `monto`, `medio`, `turno_id` | Una sola estadía abierta por placa (único parcial `where salida is null`) |

## Estados

```text
evento:   solicitado ──aprobar──▶ aprobado ──adelanto pagado──▶ confirmado ──último día pasó──▶ finalizado
          solicitado ──rechazar──▶ rechazado
          aprobado ──vence el plazo o lo cancela el admin──▶ cancelado
          confirmado ──lo cancela el admin──▶ cancelado
          (registrado desde el panel: nace aprobado)
entrada:  valida ──escaneo──▶ usada
          valida ──anular──▶ anulada
estadía:  adentro ──salida──▶ salió
```

## Cálculos

```text
total_calculado = Σ días × (complejo_completo ? tarifa_complejo_dia : Σ tarifa_dia de sus canchas)
adelanto        = ceil(total × adelantoEventoPct / 100)        (al aprobar)
vence_en        = aprobado_en + plazoAdelantoDias días
saldo           = total − pagado
devolución      = faltan > cancelacionHoras para el primer día ? pagado : max(0, pagado − adelanto)
cochera.monto   = max(0, ceil(minutos / 60) − (reserva ? horas_gratis : 0)) × tarifa_hora
```

## Avisos en vivo nuevos

| Aviso | Cuándo |
|---|---|
| `{ tipo: "eventos" }` | Solicitud, aprobación, rechazo, pago, cancelación, vencimiento o fin |
| `{ tipo: "aforo", eventoId }` | Entradas generadas, anuladas o usadas |
| `{ tipo: "cochera" }` | Configuración, ingreso o salida |
| `{ tipo: "disponibilidad" }` (006) | Al apartar o liberar los días de un evento |
