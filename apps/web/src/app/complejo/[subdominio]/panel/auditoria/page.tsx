import type { Metadata } from "next";
import { PantallaAuditoria } from "@/modulos/reportes/pantalla-auditoria";

export const metadata: Metadata = { title: "Auditoría" };

export default function Pagina() {
  return <PantallaAuditoria />;
}
