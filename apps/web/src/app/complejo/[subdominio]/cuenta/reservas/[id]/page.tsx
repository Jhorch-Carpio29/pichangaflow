import type { Metadata } from "next";
import { PaginaPago } from "@/modulos/reservas/pago/pagina-pago";

export const metadata: Metadata = { title: "Tu reserva" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaginaPago id={id} />;
}
