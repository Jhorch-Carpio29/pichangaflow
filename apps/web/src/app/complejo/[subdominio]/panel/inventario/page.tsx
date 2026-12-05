import type { Metadata } from "next";
import { PantallaInventario } from "@/modulos/tienda/pantalla-inventario";

export const metadata: Metadata = { title: "Inventario" };

export default function Pagina() {
  return <PantallaInventario />;
}
