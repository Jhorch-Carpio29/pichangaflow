import type { Metadata } from "next";
import { ListaEmpresas } from "@/modulos/empresas/lista-empresas";

export const metadata: Metadata = { title: "Empresas" };

export default function PaginaEmpresas() {
  return <ListaEmpresas />;
}
