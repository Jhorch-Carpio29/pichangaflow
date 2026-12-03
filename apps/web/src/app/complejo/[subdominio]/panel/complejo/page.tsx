import type { Metadata } from "next";
import { PantallaPerfil } from "@/modulos/complejo/perfil/pantalla-perfil";

export const metadata: Metadata = { title: "Mi complejo" };

export default function PaginaMiComplejo() {
  return <PantallaPerfil />;
}
