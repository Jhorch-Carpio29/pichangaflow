import type { Metadata } from "next";
import { PantallaPrivacidad } from "@/modulos/cuenta/pantalla-privacidad";

export const metadata: Metadata = { title: "Privacidad" };

export default function Pagina() {
  return <PantallaPrivacidad />;
}
