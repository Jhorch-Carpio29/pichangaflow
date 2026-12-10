# Data Model: Servicios externos

Control, migración 7: `membresia.ficha` (jsonb, opcional) con celular, fecha de nacimiento, sexo, dirección, distrito, provincia y departamento del trabajador en ese complejo. Lo demás consultado afuera vive solo en caché (`externo:dni-completo:{numero}` para la ficha del personal):

| Clave (KV) | Valor | Vence |
|---|---|---|
| `externo:dni:{numero}` | Persona consultada (nombres, apellidos, nombre completo) | 1 día |
| `externo:ruc:{numero}` | Contribuyente (razón social, dirección, estado, condición) | 30 días |
| `externo:clima:{empresaId}:{fecha}` | Horas del día con temperatura, lluvia y código | 1 hora |

| Clave (Redis) | Valor | Vence |
|---|---|---|
| `consultas:{usuarioId}:{fecha}` | Consultas de DNI y RUC de la persona ese día | 1 día |

Un DNI o RUC "no encontrado" no se guarda, para reintentar cuando vuelva un servicio.
