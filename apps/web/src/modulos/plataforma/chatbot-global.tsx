"use client";

import { useSesion } from "@/modulos/acceso/api";
import { BotonChatbot } from "@/modulos/chatbot/boton-chatbot";

/** El robot también acompaña al Admin Global y responde con las cifras de la plataforma (FR-010). */
export function ChatbotGlobal() {
  const { data: sesion } = useSesion();
  return sesion?.rol === "admin_global" ? <BotonChatbot ruta="/api/plataforma/chatbot" /> : null;
}
