"use client";

import type { ComponentProps } from "react";
import { useSesion } from "@/modulos/acceso/api";
import { PanelPorRol } from "@/modulos/acceso/panel-por-rol";
import { BotonChatbot } from "@/modulos/chatbot/boton-chatbot";
import { useEmpresaActual, useMarcaEnDocumento } from "./marca-del-complejo";

/**
 * Panel de un complejo con su logo, su nombre y su color. No espera a la marca para mostrarse:
 * mientras carga, usa la de PichangaFlow.
 */
export function PanelDelComplejo(props: Omit<ComponentProps<typeof PanelPorRol>, "marca">) {
  const { data: empresa } = useEmpresaActual();
  useMarcaEnDocumento(empresa?.colorMarca);

  return (
    <>
      <PanelPorRol {...props} conCampana marca={empresa ? { nombre: empresa.nombre, logoUrl: empresa.logoUrl } : undefined} />
      <ChatbotDelCliente />
    </>
  );
}

/** El robot del asistente solo acompaña al cliente; el personal no lo ve (FR-001). */
function ChatbotDelCliente() {
  const { data: sesion } = useSesion();
  return sesion?.rol === "cliente" ? <BotonChatbot /> : null;
}
