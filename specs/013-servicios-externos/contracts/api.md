# Contrato HTTP: Servicios externos

| Ruta | Quién | Respuesta |
|---|---|---|
| `GET /api/consultas/dni/{numero}` | Cualquier sesión (cliente 5 al día; personal y Admin Global 100) | `{ numero, nombres, apellidoPaterno, apellidoMaterno, nombreCompleto, direccion, distrito, provincia, departamento, fechaNacimiento, sexo, fuente }`. `?completo=si` (solo Admin de empresa) prueba Factiliza primero |
| `GET /api/consultas/ruc/{numero}` | Admin Global, Admin de empresa y cajero | `{ numero, razonSocial, direccion, estado, condicion }` |
| `GET /api/publico/clima?fecha=AAAA-MM-DD` | Público, en la dirección del complejo | `{ fecha, horas: [{ hora, temperatura, lluvia, codigo }] }` (vacío si no aplica) |

Errores: 401 sin sesión, 403 otro rol, 404 `documento_no_encontrado` (ninguna API lo conoce o no respondió), 422 número inválido, 429 `limite_consultas`.
