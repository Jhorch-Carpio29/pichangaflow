import type { Metadata } from "next";
import { PantallaPoliticas } from "@/modulos/complejo/politicas/pantalla-politicas";

export const metadata: Metadata = { title: "Políticas" };

export default function PaginaPoliticas() {
  return <PantallaPoliticas />;
}
