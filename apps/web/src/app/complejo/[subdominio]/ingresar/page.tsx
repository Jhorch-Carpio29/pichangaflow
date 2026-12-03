import type { Metadata } from "next";
import { FormularioIngreso } from "@/modulos/acceso/formulario-ingreso";
import { AccesoDelComplejo } from "@/modulos/complejo/acceso-del-complejo";

export const metadata: Metadata = { title: "Ingresar" };

export default function Pagina() {
  return (
    <AccesoDelComplejo titulo="Ingresa a tu cuenta" descripcion="Bienvenido a {complejo}.">
      <FormularioIngreso conRegistro />
    </AccesoDelComplejo>
  );
}
