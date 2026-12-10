# API: Panel global (todas con sesión de Admin Global)

| Método y ruta | Entrada | Salida |
|---|---|---|
| `GET /api/plataforma/panel` | — | `{ hoy, mes, empresas: {activas, suspendidas, conError, preparando}, totales: {reservasHoy, ventasHoy, reservasMes, ventasMes, mensajesHoy, mensajesMes}, porEmpresa: [...], errores: [...] }` |
| `GET /api/plataforma/auditoria` | `?accion=&desde=&hasta=&antesDe=` | `{ registros: [{id, usuario, accion, antes, despues, ip, creadoEn}], siguiente }` |
| `GET /api/planes` | — | planes con precio y límites (amplía la actual) |
| `POST /api/planes` · `PUT /api/planes/{id}` | `{nombre, precioMensual, maxCanchas, maxPersonal}` | plan |
| `GET /api/plataforma/suscripciones` | — | empresas con plan, precio, `pagadaHasta`, `estado` |
| `GET /api/plataforma/suscripciones/{empresaId}/pagos` | — | pagos de la empresa |
| `POST /api/plataforma/suscripciones/{empresaId}/pagos` | `{monto, meses, medio, nota?}` | pago con `desde` y `hasta` |
| `GET/POST /api/plataforma/conocimiento` · `PUT/DELETE /api/plataforma/conocimiento/{id}` | `{titulo, texto}` | fichas |
| `GET /api/plataforma/chatbot/inicio` · `POST /api/plataforma/chatbot` | como `/api/chatbot` | saludo del rol `admin_global`; texto por partes; 429 al límite |

Errores: 401 sin sesión o fuera de la dirección del panel global (los roles de un complejo reciben 401), 404 empresa o ficha inexistente, 409 plan duplicado o 30 fichas, 422 datos inválidos.
