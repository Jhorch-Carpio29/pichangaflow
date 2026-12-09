import type { MensajeIA } from "../../domain/chatbot/chatbot";
import type { Asistente } from "../../application/puertos/chatbot";

/** Modelo de Workers AI: buen español y cuota gratis diaria (research.md, punto 1). */
export const MODELO_CHATBOT = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

/** Lo que se usa del binding `AI` de Cloudflare. */
export type EnlaceIA = { run(modelo: string, entrada: object, opciones?: object): Promise<unknown> };

/** Texto de una línea `data:` del flujo: acepta `{ response }` y el formato de OpenAI (`choices[0].delta.content`). */
export function textoDeEvento(datos: string): string {
  if (datos === "[DONE]") return "";
  try {
    const evento = JSON.parse(datos) as { response?: unknown; choices?: { delta?: { content?: unknown } }[] };
    const texto = evento.response ?? evento.choices?.[0]?.delta?.content;
    return typeof texto === "string" ? texto : "";
  } catch {
    return "";
  }
}

/** Convierte el flujo de eventos (SSE) del modelo en solo el texto de la respuesta. */
export function eventosATexto(): TransformStream<string, string> {
  let pendiente = "";
  const procesar = (linea: string, salida: TransformStreamDefaultController<string>) => {
    const limpia = linea.trim();
    if (!limpia.startsWith("data:")) return;
    const texto = textoDeEvento(limpia.slice(5).trim());
    if (texto) salida.enqueue(texto);
  };

  return new TransformStream({
    transform(parte, salida) {
      pendiente += parte;
      const lineas = pendiente.split("\n");
      pendiente = lineas.pop() ?? "";
      for (const linea of lineas) procesar(linea, salida);
    },
    flush(salida) {
      procesar(pendiente, salida);
    },
  });
}

/** Asistente con Workers AI, por AI Gateway si se configuró (caché y registro, RNF-IA-03). */
export class AsistenteWorkersAI implements Asistente {
  constructor(
    private readonly ia: EnlaceIA,
    private readonly gateway: string | null,
  ) {}

  async responder(mensajes: MensajeIA[]): Promise<ReadableStream<string>> {
    const entrada = { messages: mensajes.map(({ rol, contenido }) => ({ role: rol, content: contenido })), stream: true, max_tokens: 400, temperature: 0.2 };
    const flujo = await this.ia.run(MODELO_CHATBOT, entrada, this.gateway ? { gateway: { id: this.gateway } } : undefined);
    if (!(flujo instanceof ReadableStream)) throw new Error("Workers AI no devolvió un flujo");
    return (flujo as ReadableStream<Uint8Array>).pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>).pipeThrough(eventosATexto());
  }
}

/** Sin el binding `AI` (local y pruebas): el chat avisa que no está configurado. */
export class SinAsistente implements Asistente {
  async responder(): Promise<ReadableStream<string>> {
    throw new Error("El binding AI no está configurado");
  }
}
