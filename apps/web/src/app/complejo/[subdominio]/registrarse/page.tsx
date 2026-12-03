import type { Metadata } from "next";
import { FormularioRegistro } from "@/modulos/acceso/formulario-registro";
import { AccesoDelComplejo } from "@/modulos/complejo/acceso-del-complejo";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function Pagina() {
  return (
    <AccesoDelComplejo titulo="Crea tu cuenta" descripcion="Reserva en {complejo}. Tu cuenta también sirve en otros complejos de PichangaFlow." frase="Reserva tu cancha en segundos">
      <FormularioRegistro />
    </AccesoDelComplejo>
  );
}
