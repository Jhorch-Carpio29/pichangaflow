"use client";

import { esquemaErrorApi, esquemaFichaGuardada, esquemaInicioChat, esquemaLimiteChat, type Ficha, type MensajeChat } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

/** Si la IA no termina en este tiempo, el chat ofrece el WhatsApp (FR-009). */
const ESPERA_MAXIMA_MS = 20_000;

/** Ruta del chat: el de cada complejo o el del panel global. */
export type RutaChat = "/api/chatbot" | "/api/plataforma/chatbot";

export function useInicioChat(abierto: boolean, ruta: RutaChat = "/api/chatbot") {
  return useQuery({ queryKey: ["chatbot-inicio", ruta], queryFn: () => pedirApi(`${ruta}/inicio`, { esquema: esquemaInicioChat }), enabled: abierto, staleTime: 60_000 });
}

/** Error del chat; en el límite trae el WhatsApp del complejo. */
export class ErrorChat extends Error {
  constructor(
    mensaje: string,
    readonly limite: boolean,
  ) {
    super(mensaje);
  }
}

const FALLA = "El asistente no pudo responder. Inténtalo de nuevo o escríbenos por WhatsApp.";

/** Envía la conversación y entrega la respuesta a medida que llega. */
export async function preguntar(mensajes: MensajeChat[], alEscribir: (texto: string) => void, ruta: RutaChat = "/api/chatbot"): Promise<string> {
  const control = new AbortController();
  const espera = setTimeout(() => control.abort(), ESPERA_MAXIMA_MS);
  try {
    const respuesta = await fetch(ruta, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mensajes }),
      signal: control.signal,
    });

    if (!respuesta.ok || !respuesta.body) {
      const datos: unknown = await respuesta.json().catch(() => null);
      const limite = esquemaLimiteChat.safeParse(datos);
      if (limite.success) throw new ErrorChat(limite.data.mensaje, true);
      const error = esquemaErrorApi.safeParse(datos);
      throw new ErrorChat(error.success ? error.data.mensaje : FALLA, false);
    }

    const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
    let texto = "";
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      texto += value;
      alEscribir(texto);
    }
    if (!texto.trim()) throw new ErrorChat(FALLA, false);
    return texto;
  } catch (error) {
    if (error instanceof ErrorChat) throw error;
    throw new ErrorChat(FALLA, false);
  } finally {
    clearTimeout(espera);
  }
}

/** Fichas del complejo (RF-CFG-12) o generales de la plataforma (RF-AG-10). */
export type RutaFichas = "/api/conocimiento" | "/api/plataforma/conocimiento";

export function useFichas(ruta: RutaFichas) {
  return useQuery({ queryKey: [ruta], queryFn: () => pedirApi(ruta, { esquema: z.array(esquemaFichaGuardada) }) });
}

export function useGuardarFicha(ruta: RutaFichas) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ficha }: { id?: string; ficha: Ficha }) => pedirApi(id ? `${ruta}/${id}` : ruta, { metodo: id ? "PUT" : "POST", cuerpo: ficha, esquema: esquemaFichaGuardada }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: [ruta] }),
  });
}

export function useBorrarFicha(ruta: RutaFichas) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pedirApi(`${ruta}/${id}`, { metodo: "DELETE" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: [ruta] }),
  });
}

