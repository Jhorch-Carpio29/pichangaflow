import type { Metadata } from "next";
import { PantallaSolicitar } from "@/modulos/eventos/pantalla-solicitar";

export const metadata: Metadata = { title: "Solicitar evento" };

export default function Pagina() {
  return <PantallaSolicitar />;
}
