import type { Metadata } from "next";
import { PantallaProductos } from "@/modulos/tienda/pantalla-productos";

export const metadata: Metadata = { title: "Productos" };

export default function Pagina() {
  return <PantallaProductos />;
}
