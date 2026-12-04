import type { Metadata } from "next";
import { PantallaCanchas } from "@/modulos/complejo/canchas/pantalla-canchas";

export const metadata: Metadata = { title: "Canchas y plano" };

export default function PaginaCanchas() {
  return <PantallaCanchas />;
}
