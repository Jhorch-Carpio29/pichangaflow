import type { Metadata } from "next";
import { InicioCliente } from "@/modulos/inicio/inicio-cliente";

export const metadata: Metadata = { title: "Mi resumen" };

export default function PaginaResumen() {
  return <InicioCliente />;
}
