import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PantallaComprobante } from "@/modulos/caja/comprobante/pantalla-comprobante";

export const metadata: Metadata = { title: "Comprobante" };

export default async function Pagina({ params }: { params: Promise<{ numero: string }> }) {
  const numero = Number((await params).numero);
  if (!Number.isInteger(numero) || numero < 1) notFound();
  return <PantallaComprobante numero={numero} />;
}
