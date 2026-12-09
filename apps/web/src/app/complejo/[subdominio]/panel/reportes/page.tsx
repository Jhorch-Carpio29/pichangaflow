import type { Metadata } from "next";
import { PantallaReportes } from "@/modulos/reportes/pantalla-reportes";

export const metadata: Metadata = { title: "Reportes" };

export default function Pagina() {
  return <PantallaReportes />;
}
