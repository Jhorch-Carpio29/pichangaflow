"use client";

import { Esqueleto } from "@/components/ui/esqueleto";
import { useSesion } from "@/modulos/acceso/api";
import { PantallaDashboard } from "@/modulos/reportes/pantalla-dashboard";
import { DashboardCajero } from "./dashboard-cajero";
import { DashboardGaritero } from "./dashboard-garitero";

/** "/panel": cada rol del personal ve su propio dashboard. */
export function InicioDelPanel() {
  const { data: sesion } = useSesion();

  if (sesion?.rol === "admin_empresa") return <PantallaDashboard />;
  if (sesion?.rol === "cajero") return <DashboardCajero />;
  if (sesion?.rol === "garitero") return <DashboardGaritero />;
  return <Esqueleto className="h-44" />;
}
