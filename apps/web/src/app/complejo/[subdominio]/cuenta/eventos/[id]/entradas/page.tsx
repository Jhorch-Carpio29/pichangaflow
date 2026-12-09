import type { Metadata } from "next";
import { ImprimirEntradas } from "@/modulos/eventos/entradas/imprimir-entradas";

export const metadata: Metadata = { title: "Mis entradas" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ImprimirEntradas id={id} desdeCuenta />;
}
