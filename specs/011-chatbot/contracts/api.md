# Contrato HTTP: Chatbot

Todas las rutas son del subdominio del complejo.

| Ruta | Quién | Cuerpo | Respuesta |
|---|---|---|---|
| `POST /api/chatbot` | Cualquiera (con o sin sesión) | `{ mensajes: [{ rol: "usuario" \| "asistente", texto }] }` (1 a 10, el último del usuario, ≤ 500 caracteres) | `200 text/plain` por partes (streaming). 429 `limite_chatbot` con `{ codigo, mensaje, whatsapp }`. 503 `asistente_no_disponible` |
| `GET /api/chatbot/inicio` | Cualquiera | | `{ nombre, whatsapp, ejemplos: [3 preguntas], restantes }` |
| `GET /api/conocimiento` | Admin | | `[{ id, titulo, texto, actualizadoEn }]` |
| `POST /api/conocimiento` | Admin | `{ titulo, texto }` | 201 ficha (409 `limite_fichas`) |
| `PUT /api/conocimiento/{id}` | Admin | `{ titulo, texto }` | ficha (404) |
| `DELETE /api/conocimiento/{id}` | Admin | | 204 |

El streaming es texto plano en UTF-8: el navegador lo muestra a medida que llega.
