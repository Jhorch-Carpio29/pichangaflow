import type { Metadata } from "next";
import { PantallaMovimientos } from "@/modulos/caja/pantalla-movimientos";

export const metadata: Metadata = { title: "Movimientos de caja" };

export default function Pagina() {
  return <PantallaMovimientos />;
}
