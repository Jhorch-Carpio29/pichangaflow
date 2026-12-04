import type { Metadata } from "next";
import { PantallaPagos } from "@/modulos/reservas/caja/pantalla-pagos";

export const metadata: Metadata = { title: "Pagos por verificar" };

export default function Pagina() {
  return <PantallaPagos />;
}
