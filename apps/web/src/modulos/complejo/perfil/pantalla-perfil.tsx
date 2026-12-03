"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { usePerfilComplejo } from "./api";
import { SeccionDatos } from "./seccion-datos";
import { SeccionFotos } from "./seccion-fotos";
import { SeccionMarca } from "./seccion-marca";

/** "Mi complejo": marca, datos públicos y fotos (RF-CFG-01). */
export function PantallaPerfil() {
  const { data: perfil, error } = usePerfilComplejo();

  if (error) return <Aviso tono="error" titulo={error.message} />;

  if (!perfil) {
    return (
      <div className="grid gap-5 lg:grid-cols-3" aria-busy="true">
        <Esqueleto className="h-96 lg:col-span-2" />
        <Esqueleto className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">Así se presenta tu complejo a los jugadores. Los cambios se ven en tu página en menos de un minuto.</p>
        <Boton variante="secundario" tamano="sm" comoHijo>
          <Link href="/" target="_blank">
            <ExternalLink />
            Ver mi página
          </Link>
        </Boton>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SeccionDatos perfil={perfil} />
        </div>
        <div className="lg:sticky lg:top-20">
          <SeccionMarca perfil={perfil} />
        </div>
      </div>

      <SeccionFotos fotos={perfil.fotos} />
    </div>
  );
}
