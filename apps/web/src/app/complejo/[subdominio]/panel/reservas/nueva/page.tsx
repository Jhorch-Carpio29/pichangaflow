import type { Metadata } from "next";
import { PantallaNuevaReserva } from "@/modulos/caja/mostrador/pantalla-nueva-reserva";

export const metadata: Metadata = { title: "Nueva reserva" };

export default function Pagina() {
  return <PantallaNuevaReserva />;
}
