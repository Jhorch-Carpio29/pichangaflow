"use client";

import { esquemaErrorApi, esquemaFichaGuardada, esquemaInicioChat, esquemaLimiteChat, type Ficha, type MensajeChat } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

/** Si la IA no termina en este tiempo, el chat ofrece el WhatsApp (FR-009). */
const ESPERA_MAXIMA_MS = 20_000;

export function useInicioChat(abierto: boolean) {
  return useQuery({ queryKey: ["chatbot-inicio"], queryFn: () => pedirApi("/api/chatbot/inicio", { esquema: esquemaInicioChat }), enabled: abierto, staleTime: 60_000 });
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
export async function preguntar(mensajes: MensajeChat[], alEscribir: (texto: string) => void): Promise<string> {
  const control = new AbortController();
  const espera = setTimeout(() => control.abort(), ESPERA_MAXIMA_MS);
  try {
    const respuesta = await fetch("/api/chatbot", {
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

const FICHAS = ["conocimiento"];

export function useFichas() {
  return useQuery({ queryKey: FICHAS, queryFn: () => pedirApi("/api/conocimiento", { esquema: z.array(esquemaFichaGuardada) }) });
}

export function useGuardarFicha() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ficha }: { id?: string; ficha: Ficha }) =>
      pedirApi(id ? `/api/conocimiento/${id}` : "/api/conocimiento", { metodo: id ? "PUT" : "POST", cuerpo: ficha, esquema: esquemaFichaGuardada }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: FICHAS }),
  });
}

export function useBorrarFicha() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pedirApi(`/api/conocimiento/${id}`, { metodo: "DELETE" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: FICHAS }),
  });
}

