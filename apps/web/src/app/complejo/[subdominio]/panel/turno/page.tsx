import type { Metadata } from "next";
import { PantallaTurno } from "@/modulos/caja/pantalla-turno";

export const metadata: Metadata = { title: "Turno de caja" };

export default function Pagina() {
  return <PantallaTurno />;
}
