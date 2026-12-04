import type { Metadata } from "next";
import { PaginaReservar } from "@/modulos/reservas/separar/pagina-reservar";

export const metadata: Metadata = { title: "Separar turno" };

export default function Pagina() {
  return <PaginaReservar />;
}
