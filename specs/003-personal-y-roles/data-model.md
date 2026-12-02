# Data Model: Personal, clientes y roles

Migración 2 de `pf_control`.

| Tabla | Cambio | Reglas |
|---|---|---|
| `usuario` | Suma `dni`, `celular`, `correo_confirmado`, `acepto_datos_en` | `hash_clave` puede quedar vacío mientras la invitación esté pendiente |
| `sesion` | Suma `ambito` | Subdominio donde nació. `admin` para el Admin Global |
| `membresia` | Nueva: `usuario_id`, `empresa_id`, `rol`, `activa`, `creado_en` | Una por usuario y empresa. Rol: `admin_empresa`, `cajero` o `garitero` |
| `token_acceso` | Nueva: `hash_token`, `usuario_id`, `tipo`, `empresa_id`, `vence_en`, `usado_en` | Tipos: `invitacion`, `confirmacion` y `recuperacion` |

## Roles en una petición

| Dirección | Condición | Rol |
|---|---|---|
| `admin.` | Usuario con `es_admin_global` | Admin Global |
| `<subdominio>.` | Membresía activa en esa empresa | Su rol de personal |
| `<subdominio>.` | Sin membresía activa | Cliente |
