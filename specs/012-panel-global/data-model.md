# Data Model: Panel global (base de control, migración 6)

| Tabla / cambio | Columnas | Notas |
|---|---|---|
| `plan` (+) | `precio_mensual integer not null default 0` | Céntimos. Básico S/ 99, Profesional S/ 199 al migrar. |
| `empresa` (+) | `pagada_hasta date` | Nulo = sin pagos. |
| `actividad_diaria` | `empresa_id` FK, `fecha date`, `reservas int`, `ventas int` (céntimos); PK (`empresa_id`, `fecha`) | Índice por `fecha`. Se suma con `on conflict do update`. |
| `pago_suscripcion` | `id uuid`, `empresa_id` FK, `monto int ≥ 0`, `meses int 1..12`, `medio text`, `nota text`, `desde date`, `hasta date`, `registrado_por` FK usuario, `creado_en` | Solo inserción. Índice por empresa. |
| `aviso_suscripcion` | `empresa_id`, `vence date`; PK ambos | Evita repetir el correo del mismo vencimiento. |
| `conocimiento_global` | `id uuid`, `titulo`, `texto`, `creado_en`, `actualizado_en` | Máximo 30 (lo valida el caso de uso). |
| `uso_chatbot_global` | `quien text`, `fecha date`, `mensajes int`; PK (`quien`, `fecha`) | 30 por persona al día. |

## Reglas

- **Vencimiento**: `desde = max(pagada_hasta, hoy)`; `hasta = desde + meses` (mismo día del mes o el último del mes).
- **Estado**: sin `pagada_hasta` → `sin_pagos`; `< hoy` → `vencida`; `≤ hoy + 7` → `por_vencer`; si no, `al_dia`.
- **Límite de personal**: personal activo (admins, cajeros y gariteros activos) `<` `max_personal` para invitar o reactivar.
