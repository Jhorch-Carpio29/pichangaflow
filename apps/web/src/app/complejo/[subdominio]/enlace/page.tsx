import type { Metadata } from "next";
import { UsarEnlace } from "@/modulos/acceso/usar-enlace";
import { AccesoDelComplejo } from "@/modulos/complejo/acceso-del-complejo";

export const metadata: Metadata = { title: "Tu cuenta" };

export default function Pagina() {
  return (
    <AccesoDelComplejo titulo="Tu cuenta" descripcion="Completa este paso para entrar a {complejo}.">
      <UsarEnlace />
    </AccesoDelComplejo>
  );
}
