import type { Metadata } from "next";
import { PantallaMediosPago } from "@/modulos/complejo/politicas/pantalla-medios-pago";

export const metadata: Metadata = { title: "Medios de pago" };

export default function PaginaMediosPago() {
  return <PantallaMediosPago />;
}
