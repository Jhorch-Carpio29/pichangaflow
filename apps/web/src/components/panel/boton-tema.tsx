"use client";

import { Moon, Sun } from "lucide-react";
import { Boton } from "@/components/ui/boton";
import { useTema } from "@/lib/tema";

/** Cambia entre modo claro y oscuro; la elección queda guardada en el navegador. */
export function BotonTema() {
  const { tema, cambiar } = useTema();
  const oscuro = tema === "oscuro";

  return (
    <Boton variante="fantasma" tamano="icono" onClick={cambiar} aria-label="Modo oscuro" aria-pressed={oscuro} title={oscuro ? "Modo claro" : "Modo oscuro"}>
      {oscuro ? <Sun className="text-ambar" /> : <Moon />}
    </Boton>
  );
}
