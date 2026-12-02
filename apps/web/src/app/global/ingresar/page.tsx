import type { Metadata } from "next";
import { FormularioIngreso } from "@/modulos/acceso/formulario-ingreso";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";

export const metadata: Metadata = { title: "Ingresar" };

export default function PaginaIngreso() {
  return (
    <PantallaAcceso titulo="Ingresa al panel global" descripcion="Acceso solo para el Admin Global." frase="Toda tu plataforma, en un solo panel">
      <FormularioIngreso />
    </PantallaAcceso>
  );
}
