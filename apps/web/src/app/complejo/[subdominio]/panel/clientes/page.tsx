import type { Metadata } from "next";
import { PantallaClientes } from "@/modulos/reportes/pantalla-clientes";

export const metadata: Metadata = { title: "Clientes" };

export default function Pagina() {
  return <PantallaClientes />;
}
