import type { Metadata } from "next";
import { PantallaAgenda } from "@/modulos/reservas/caja/pantalla-agenda";

export const metadata: Metadata = { title: "Reservas de hoy" };

export default function Pagina() {
  return <PantallaAgenda />;
}
