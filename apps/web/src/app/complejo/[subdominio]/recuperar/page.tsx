import type { Metadata } from "next";
import { FormularioRecuperar } from "@/modulos/acceso/formulario-recuperar";
import { AccesoDelComplejo } from "@/modulos/complejo/acceso-del-complejo";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function Pagina() {
  return (
    <AccesoDelComplejo titulo="Recupera tu contraseña" descripcion="Te enviaremos un enlace a tu correo.">
      <FormularioRecuperar />
    </AccesoDelComplejo>
  );
}
