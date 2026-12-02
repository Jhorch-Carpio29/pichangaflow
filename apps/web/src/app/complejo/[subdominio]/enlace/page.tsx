import type { Metadata } from "next";
import { PantallaAcceso } from "@/modulos/acceso/pantalla-acceso";
import { UsarEnlace } from "@/modulos/acceso/usar-enlace";

export const metadata: Metadata = { title: "Tu cuenta" };

export default function PaginaEnlace() {
  return (
    <PantallaAcceso titulo="Tu cuenta" descripcion="Completa este paso para continuar.">
      <UsarEnlace />
    </PantallaAcceso>
  );
}
