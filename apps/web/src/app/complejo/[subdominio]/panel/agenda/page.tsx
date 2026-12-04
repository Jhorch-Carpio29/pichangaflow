import type { Metadata } from "next";
import { PantallaAgenda } from "@/modulos/reservas/caja/pantalla-agenda";

export const metadata: Metadata = { title: "Agenda del día" };

export default function Pagina() {
  return <PantallaAgenda />;
}
