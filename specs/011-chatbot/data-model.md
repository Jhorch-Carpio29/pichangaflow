# Data Model: Chatbot con IA

## Base de control — migración 5

### uso_chatbot

| Campo | Tipo | Regla |
|---|---|---|
| empresa_id | uuid → empresa | |
| quien | text | `u:<usuario>`, `ip:<huella>` o `*` (total del complejo) |
| fecha | date | Día de Lima |
| mensajes | integer | ≥ 0 |

Clave primaria `(empresa_id, quien, fecha)`. Las filas de más de 90 días se pueden borrar.

## Base de cada empresa — migración 9

### conocimiento

| Campo | Tipo | Regla |
|---|---|---|
| id | uuid | |
| empresa_id | uuid | `empresa_de_la_conexion()`, RLS |
| titulo | text | 1 a 100 caracteres |
| texto | text | 1 a 1 500 caracteres |
| creado_en, actualizado_en | timestamptz | |

Máximo 30 fichas por empresa (se valida al crear).

## Límites

| Límite | Valor |
|---|---|
| Mensajes por persona al día | 30 |
| Mensajes por complejo al día | 300 |
| Mensajes enviados a la IA | últimos 10, de hasta 500 caracteres |
| Días de disponibilidad por pregunta | 3 |
