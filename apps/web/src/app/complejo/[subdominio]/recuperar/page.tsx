import type { Metadata } from "next";
import { FormularioRecuperar } from "@/modulos/acceso/formulario-recuperar";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function PaginaRecuperar() {
  return (
    <PantallaAcceso titulo="Recupera tu contraseña" descripcion="Te enviaremos un enlace a tu correo.">
      <FormularioRecuperar />
    </PantallaAcceso>
  );
}
