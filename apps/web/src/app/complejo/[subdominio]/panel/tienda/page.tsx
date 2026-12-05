import type { Metadata } from "next";
import { PantallaTienda } from "@/modulos/tienda/pantalla-tienda";

export const metadata: Metadata = { title: "Tienda" };

export default function Pagina() {
  return <PantallaTienda />;
}
