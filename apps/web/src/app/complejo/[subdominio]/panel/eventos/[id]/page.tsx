import type { Metadata } from "next";
import { PantallaDetalleEvento } from "@/modulos/eventos/pantalla-detalle";

export const metadata: Metadata = { title: "Detalle del evento" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PantallaDetalleEvento id={id} />;
}
