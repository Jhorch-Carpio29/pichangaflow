import type { Metadata } from "next";
import { PlanesYSuscripciones } from "@/modulos/plataforma/planes-y-suscripciones";

export const metadata: Metadata = { title: "Planes y suscripciones" };

export default function PaginaPlanes() {
  return <PlanesYSuscripciones />;
}
