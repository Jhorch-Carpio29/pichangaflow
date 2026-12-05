import type { Metadata } from "next";
import { PantallaCierres } from "@/modulos/caja/pantalla-cierres";

export const metadata: Metadata = { title: "Cierres de caja" };

export default function Pagina() {
  return <PantallaCierres />;
}
