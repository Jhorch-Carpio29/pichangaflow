import type { Metadata } from "next";
import { PantallaMisReservas } from "@/modulos/reservas/mis-reservas/pantalla-mis-reservas";

export const metadata: Metadata = { title: "Mis reservas" };

export default function Pagina() {
  return <PantallaMisReservas />;
}
