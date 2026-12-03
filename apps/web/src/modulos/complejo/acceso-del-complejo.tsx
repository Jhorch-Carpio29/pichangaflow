"use client";

import type { ComponentProps } from "react";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";
import { ConMarcaDelComplejo } from "./marca-del-complejo";

type AccesoDelComplejoProps = Omit<ComponentProps<typeof PantallaAcceso>, "empresa">;

/**
 * Pantallas de acceso de un complejo, con su nombre, sus iniciales y su color.
 * En la descripción, `{complejo}` se reemplaza por el nombre del complejo.
 */
export function AccesoDelComplejo({ descripcion, frase = "Reserva tu cancha en minutos, sin llamadas ni esperas", ...props }: AccesoDelComplejoProps) {
  return (
    <ConMarcaDelComplejo>
      {(empresa) => <PantallaAcceso {...props} frase={frase} empresa={empresa} descripcion={descripcion.replaceAll("{complejo}", empresa.nombre)} />}
    </ConMarcaDelComplejo>
  );
}
