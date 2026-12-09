"use client";

import type { ComponentProps } from "react";
import { PanelPorRol } from "@/modulos/acceso/panel-por-rol";
import { useEmpresaActual, useMarcaEnDocumento } from "./marca-del-complejo";

/**
 * Panel de un complejo con su logo, su nombre y su color. No espera a la marca para mostrarse:
 * mientras carga, usa la de PichangaFlow.
 */
export function PanelDelComplejo(props: Omit<ComponentProps<typeof PanelPorRol>, "marca">) {
  const { data: empresa } = useEmpresaActual();
  useMarcaEnDocumento(empresa?.colorMarca);

  return <PanelPorRol {...props} conCampana marca={empresa ? { nombre: empresa.nombre, logoUrl: empresa.logoUrl } : undefined} />;
}
