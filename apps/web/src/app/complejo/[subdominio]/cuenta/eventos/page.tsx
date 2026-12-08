import type { Metadata } from "next";
import { PantallaMisEventos } from "@/modulos/eventos/pantalla-mis-eventos";

export const metadata: Metadata = { title: "Mis eventos" };

export default function Pagina() {
  return <PantallaMisEventos />;
}
