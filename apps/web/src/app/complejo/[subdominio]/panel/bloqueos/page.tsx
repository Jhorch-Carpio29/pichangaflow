import type { Metadata } from "next";
import { PantallaCalendario } from "@/modulos/complejo/calendario/pantalla-calendario";

export const metadata: Metadata = { title: "Feriados y bloqueos" };

export default function PaginaCalendario() {
  return <PantallaCalendario />;
}
