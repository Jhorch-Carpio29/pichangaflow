import type { Metadata } from "next";
import { PantallaEscaner } from "@/modulos/puerta/pantalla-escaner";

export const metadata: Metadata = { title: "Escáner de entradas" };

export default function Pagina() {
  return <PantallaEscaner />;
}
