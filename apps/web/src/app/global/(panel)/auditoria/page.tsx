import type { Metadata } from "next";
import { AuditoriaGlobal } from "@/modulos/plataforma/auditoria-global";

export const metadata: Metadata = { title: "Auditoría global" };

export default function PaginaAuditoriaGlobal() {
  return <AuditoriaGlobal />;
}
