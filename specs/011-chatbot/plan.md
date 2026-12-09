# Implementation Plan: Chatbot con IA

**Branch**: `011-chatbot` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/011-chatbot/spec.md`

## Summary

El chat vive en un botón flotante de robot (abajo a la derecha) en la página del complejo y en el panel del cliente. Cada mensaje va a `POST /api/chatbot`, que:

1. Cuenta el mensaje en `uso_chatbot` (base de control) con un solo `insert ... on conflict ... returning`: 30 por persona al día y 300 por complejo. Si se pasa, responde 429 sin llamar a la IA.
2. Arma el contexto solo con datos públicos de esa empresa: vista pública (ya en KV), tarifas, políticas, base de conocimiento y la disponibilidad de hasta 3 días que el dominio detecta en la pregunta ("mañana", "el sábado", "15/12").
3. Llama a Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) con `stream: true` y reenvía el texto al navegador mientras llega.

La base de conocimiento es una tabla corta en la base de la empresa (máximo 30 fichas) que el admin edita en "Base de conocimiento". Cabe completa en el contexto: no se usa Vectorize por ahora.

## Technical Context

**Language/Version**: TypeScript 5 estricto · Node.js 24 o superior

**Primary Dependencies**: Las actuales. Workers AI por el binding `AI` (sin librería). AI Gateway opcional con la variable `AI_GATEWAY`.

**Storage**:
- Control, migración 5: `uso_chatbot (empresa_id, quien, fecha, mensajes)`.
- Empresa, migración 9: `conocimiento (id, titulo, texto, creado_en, actualizado_en)` con RLS.

**Testing**:
- Vitest con un asistente falso: fechas mencionadas, contexto sin datos personales, límite 30/300, rutas y streaming.
- Integración con PostgreSQL real: conteo atómico del uso con pedidos a la vez, RLS de `conocimiento`.
- Playwright con axe: botón flotante, chat con respuesta por partes, límite, base de conocimiento del admin.
- Cada rol contra cada ruta.

**Target Platform**: Cloudflare Workers; local con `wrangler dev` (sin binding `AI`, el chat responde que el asistente no está configurado)

**Project Type**: Aplicación web en monorepo

**Performance Goals**: primera palabra ≤ 3 s (SC-001); armar el contexto < 300 ms (lecturas en caché y una sola transacción)

**Constraints**:
- El contexto no lleva DNI, teléfonos ni nombres de clientes (RNF-PRI-05).
- Solo datos de la empresa del subdominio.
- Tope de gasto: 300 mensajes al día por complejo, dentro de la cuota gratis (unos 120 neuronas por mensaje).

**Scale/Scope**: 5 rutas, botón flotante con chat y una pantalla del admin

## Constitution Check

| Principio | Cumple | Cómo |
|---|---|---|
| I. Primero la especificación | Sí | Spec, plan y contrato antes del código; se actualiza `base-de-datos.md` |
| II. Cada empresa, aislada | Sí | El contexto se arma solo con la empresa del subdominio; `conocimiento` con RLS |
| III. Arquitectura limpia | Sí | Fechas, reglas del límite e instrucciones en el dominio; puertos `Asistente`, `RepositorioConocimiento` y `UsoChatbot` |
| IV. Las cuatro pruebas | Sí | Unitarias, integración, e2e con axe y matriz de roles |
| V. Reservas y dinero | Sí | Solo lectura: el chat nunca reserva; ofrece el enlace |
| VI. Seguridad y privacidad | Sí | Sin datos personales en el contexto; instrucciones contra inyección; límite por persona |
| VII. Gasto mínimo | Sí | Workers AI en su cuota gratis; tope diario por complejo; sin Vectorize |
| VIII. Paneles claros | Sí | Botón flotante, aviso de IA y botón de WhatsApp siempre a mano |

Resultado: pasa.

## Project Structure

```text
db/migrations/control/           Migración 5 (uso_chatbot)
db/migrations/tenant/            Migración 9 (conocimiento)

packages/shared/src/chatbot/     Mensaje, pedido, ficha de conocimiento, límites

apps/api/src/
├── domain/chatbot/              Fechas mencionadas, límites, instrucciones y contexto en texto
├── application/
│   ├── puertos/chatbot.ts       Asistente, RepositorioConocimiento, UsoChatbot
│   └── casos-de-uso/chatbot/    preguntar, conocimiento (CRUD)
├── infrastructure/
│   ├── ia/asistente-workers-ai.ts   Workers AI con streaming (y SinAsistente)
│   └── base-de-datos/repositorio-conocimiento.ts, uso-chatbot.ts
└── interface/http/rutas/chatbot.ts

apps/web/src/modulos/chatbot/    Botón flotante, ventana de chat, pantalla de conocimiento
```

**Structure Decision**: Se sigue la estructura actual por capas y módulos.
