import type { Metadata } from "next";
import { NuevaEmpresa } from "@/modulos/empresas/nueva-empresa";

export const metadata: Metadata = { title: "Nueva empresa" };

export default function PaginaNuevaEmpresa() {
  return <NuevaEmpresa />;
}
