import type { Metadata } from "next";
import { PantallaEventos } from "@/modulos/eventos/pantalla-eventos";

export const metadata: Metadata = { title: "Calendario de eventos" };

export default function Pagina() {
  return <PantallaEventos />;
}
