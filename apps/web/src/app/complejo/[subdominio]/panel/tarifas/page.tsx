import type { Metadata } from "next";
import { PantallaHorarios } from "@/modulos/complejo/horarios/pantalla-horarios";

export const metadata: Metadata = { title: "Horarios y tarifas" };

export default function PaginaHorarios() {
  return <PantallaHorarios />;
}
