import type { Metadata } from "next";
import { PantallaSolicitudes } from "@/modulos/eventos/pantalla-solicitudes";

export const metadata: Metadata = { title: "Solicitudes de eventos" };

export default function Pagina() {
  return <PantallaSolicitudes />;
}
