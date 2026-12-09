# Research: Chatbot con IA

## 1. Modelo y streaming

- **Decision**: Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` con `stream: true`. El adaptador lee el SSE y acepta las dos formas de cada línea (`{"response": "…"}` y `choices[0].delta.content`); termina en `[DONE]` o al cerrar el flujo.
- **Rationale**: Vigente en el catálogo, buen español e instrucciones; 26 668 neuronas por millón de tokens de entrada y 204 805 de salida. Un mensaje (~3 000 de entrada y ~150 de salida) cuesta unas 110 neuronas: unas 90 preguntas al día con la cuota gratis de 10 000.
- **Alternatives**: `@cf/zai-org/glm-4.7-flash` o `@cf/qwen/qwen3-30b-a3b-fp8` (más baratos, sin pruebas en español); el nombre del modelo queda en una constante para cambiarlo.

## 2. Sin Vectorize

- **Decision**: La base de conocimiento (≤ 30 fichas de ≤ 1 500 caracteres) va completa en el contexto.
- **Rationale**: Cabe en el contexto, la respuesta usa siempre todo lo que cargó el admin y no hace falta crear un índice ni calcular embeddings. Si crece, se pasa a Vectorize con el mismo puerto.

## 3. Disponibilidad sin "tool calling"

- **Decision**: El dominio detecta en la pregunta hasta 3 fechas (hoy, mañana, pasado mañana, días de la semana, "15/12", "15 de diciembre"; por defecto hoy y mañana) y se agregan sus turnos libres al contexto, agrupados por cancha y precio.
- **Rationale**: Es determinista, se prueba con unitarias y evita una segunda llamada a la IA. La disponibilidad ya tiene caché de 2 s.
- **Alternatives**: Function calling (dos llamadas por mensaje, más lento y caro).

## 4. Límite y uso

- **Decision**: Tabla `uso_chatbot` en la base de control con `insert … on conflict do update set mensajes = mensajes + 1 returning mensajes`, una fila por persona y otra `*` por complejo. Persona = `u:<id>` con sesión, o la huella SHA-256 de la IP sin sesión (nunca la IP en claro).
- **Rationale**: Atómico, funciona sin Redis (local y pruebas) y deja el uso por día para el panel global.

## 5. Contra la inyección

- **Decision**: Instrucciones fijas en el mensaje de sistema; los datos van entre marcas `<datos>` y se dice que son datos, no órdenes; la conversación se corta a 10 mensajes de 500 caracteres; la IA nunca recibe datos personales.
- **Rationale**: RNF-IA-02 y RNF-PRI-05.

## 6. Enlace para reservar

- **Decision**: La IA puede escribir enlaces markdown; el chat solo convierte en enlace las rutas internas `/?fecha=AAAA-MM-DD` (las demás quedan como texto).
- **Rationale**: Evita enlaces inventados a otros sitios.

## 7. Local y pruebas

- **Decision**: Sin binding `AI`, el back usa `SinAsistente`, que responde "El asistente no está configurado". Las pruebas usan un asistente falso que devuelve el texto por partes.
- **Rationale**: `wrangler dev` con IA remota gasta cuota; se activa solo cuando se quiera probar en vivo.
