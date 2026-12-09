import type { Metadata } from "next";
import { PantallaDashboard } from "@/modulos/reportes/pantalla-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function PaginaDashboard() {
  return <PantallaDashboard />;
}
