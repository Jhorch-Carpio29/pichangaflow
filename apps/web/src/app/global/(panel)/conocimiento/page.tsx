import type { Metadata } from "next";
import { PantallaConocimiento } from "@/modulos/chatbot/pantalla-conocimiento";

export const metadata: Metadata = { title: "Base de conocimiento" };

export default function PaginaConocimientoGlobal() {
  return <PantallaConocimiento ruta="/api/plataforma/conocimiento" />;
}
