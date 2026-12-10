import type { Metadata } from "next";
import { InicioDelPanel } from "@/modulos/inicio/inicio-del-panel";

export const metadata: Metadata = { title: "Inicio" };

export default function PaginaInicio() {
  return <InicioDelPanel />;
}
