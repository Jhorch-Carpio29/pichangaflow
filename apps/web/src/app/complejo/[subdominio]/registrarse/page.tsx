import type { Metadata } from "next";
import { FormularioRegistro } from "@/modulos/acceso/formulario-registro";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function PaginaRegistro() {
  return (
    <PantallaAcceso titulo="Crea tu cuenta" descripcion="Una sola cuenta te sirve en todos los complejos." frase="Reserva tu cancha en segundos">
      <FormularioRegistro />
    </PantallaAcceso>
  );
}
