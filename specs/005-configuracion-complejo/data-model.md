# Data Model: Configuración del complejo y canchas

Precios en céntimos. Horas en hora de Lima. Toda tabla de empresa lleva `empresa_id` y la política RLS `aislamiento_empresa`.

## Base de control · migración 3

| Tabla | Cambio |
|---|---|
| `empresa` | Suma `logo_clave` (texto, opcional). `color_marca` ya existe |
| `feriado_nacional` | Nueva: `fecha` (clave), `nombre`, `cargado_en` |

## Base de la empresa · migración 2

| Tabla | Campos | Reglas |
|---|---|---|
| `complejo` (ya existe, una fila) | suma `descripcion`, `direccion`, `latitud`, `longitud`, `telefono`, `whatsapp`, `horario_atencion`, `servicios` (lista), `duracion_turno` | `duracion_turno` en 60 o 90; latitud y longitud dentro del Perú |
| `foto_complejo` | `id`, `clave`, `orden` | Hasta 8 |
| `cancha` | `id`, `nombre`, `deporte`, `superficie`, `techada`, `capacidad`, `estado`, `plano_x`, `plano_y`, `plano_giro`, `precio_feriado` | Nombre único; estado `activa`, `mantenimiento` o `inactiva`; x e y de 0 a 100; giro 0, 90, 180 o 270 |
| `foto_cancha` | `id`, `cancha_id`, `clave`, `orden` | Hasta 4 por cancha |
| `horario_operacion` | `dia_semana` (1 = lunes … 7 = domingo), `abre`, `apertura`, `cierre` | Una fila por día; si `cierre` ≤ `apertura`, cruza la medianoche |
| `tarifa` | `id`, `cancha_id`, `dias` (lista 1–7), `desde`, `hasta`, `precio` | Sin cruces en la misma cancha y día; `precio` > 0 |
| `dia_especial` | `fecha`, `tipo` (`feriado_cerrado` o `cierre_propio`), `motivo` | Un feriado sin fila abre con precio de feriado |
| `bloqueo` | `id`, `cancha_id` (vacío = todo el complejo), `rango` (`tstzrange`), `motivo`, `creado_por` | Fin después del inicio |
| `politica` (una fila) | `separacion_min` (5), `aviso_pago_min` (30), `anticipacion_min_horas` (0), `anticipacion_max_dias` (30), `cancelacion_horas` (24), `adelanto_evento_pct` (50), `plazo_adelanto_dias` (3) | Mínima < máxima; porcentaje de 0 a 100 |
| `medio_pago` | `tipo` (`yape`, `plin`, `culqi`), `qr_clave`, `numero`, `titular`, `activo` | Uno por tipo; `numero` de 9 dígitos; Culqi solo en la demo |
| `auditoria` | `id`, `usuario_id`, `accion`, `antes`, `despues`, `creado_en` | Solo inserción, como la global |

## Turno (calculado, no se guarda)

| Campo | Valor |
|---|---|
| `cancha_id`, `inicio`, `fin` | Rango del turno |
| `precio` | Céntimos o vacío |
| `estado` | `disponible`, `sin_precio`, `cerrado`, `bloqueado` o `mantenimiento` |
| `motivo` | Del bloqueo o del cierre |

## Estados de una cancha

```text
activa ⇄ mantenimiento
activa / mantenimiento → inactiva → activa
```

`inactiva` no se muestra al público ni genera turnos. `mantenimiento` se ve en gris y sus turnos salen como `mantenimiento`.
