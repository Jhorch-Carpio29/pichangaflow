import type { Metadata } from "next";
import { PantallaCochera } from "@/modulos/cochera/pantalla-cochera";

export const metadata: Metadata = { title: "Cochera" };

export default function Pagina() {
  return <PantallaCochera />;
}
