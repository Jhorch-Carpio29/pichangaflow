import type { Metadata } from "next";
import { PantallaHistorial } from "@/modulos/cuenta/pantalla-historial";

export const metadata: Metadata = { title: "Historial" };

export default function Pagina() {
  return <PantallaHistorial />;
}
