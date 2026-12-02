import type { Metadata } from "next";
import { FormularioIngreso } from "@/modulos/acceso/formulario-ingreso";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";

export const metadata: Metadata = { title: "Ingresar" };

export default function PaginaIngreso() {
  return (
    <PantallaAcceso titulo="Ingresa a tu cuenta" descripcion="Para el personal del complejo y para jugadores.">
      <FormularioIngreso conRegistro />
    </PantallaAcceso>
  );
}
