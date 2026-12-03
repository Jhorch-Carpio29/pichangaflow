"use client";

import { useRef, type ReactNode } from "react";
import { Boton } from "@/components/ui/boton";
import { ACEPTA_IMAGENES } from "./subir-imagen";

type BotonImagenProps = {
  alElegir: (archivo: File) => void;
  cargando?: boolean;
  disabled?: boolean;
  variante?: "principal" | "secundario";
  children: ReactNode;
};

/** Botón que abre el selector de imágenes. Funciona con teclado igual que cualquier botón. */
export function BotonImagen({ alElegir, cargando, disabled, variante = "secundario", children }: BotonImagenProps) {
  const entrada = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept={ACEPTA_IMAGENES}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(evento) => {
          const archivo = evento.currentTarget.files?.[0];
          evento.currentTarget.value = "";
          if (archivo) alElegir(archivo);
        }}
      />
      <Boton variante={variante} tamano="sm" cargando={cargando} disabled={disabled} onClick={() => entrada.current?.click()}>
        {children}
      </Boton>
    </>
  );
}
