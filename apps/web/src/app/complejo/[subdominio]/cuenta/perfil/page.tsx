import type { Metadata } from "next";
import { PantallaPerfil } from "@/modulos/cuenta/pantalla-perfil";

export const metadata: Metadata = { title: "Mi perfil" };

export default function Pagina() {
  return <PantallaPerfil />;
}
