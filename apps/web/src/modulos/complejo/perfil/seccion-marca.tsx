"use client";

import { useState } from "react";
import { Check, ImageUp, Trash2 } from "lucide-react";
import type { PerfilCompleto } from "@pichangaflow/shared";
import { LogoEmpresa } from "@/components/marca/logo-empresa";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { BotonImagen } from "../boton-imagen";
import { estiloDeMarca } from "../marca-del-complejo";
import { useCambiarColor, useQuitarLogo, useSubirLogo } from "./api";

/** Colores sugeridos: todos se leen bien con texto blanco. */
const SUGERIDOS = ["#00875a", "#0b5cad", "#6d28d9", "#b42318", "#b54708", "#1f2937"];

const COLOR_PICHANGAFLOW = "#00875a";

export function SeccionMarca({ perfil }: { perfil: PerfilCompleto }) {
  const [color, setColor] = useState(perfil.colorMarca ?? COLOR_PICHANGAFLOW);
  const subirLogo = useSubirLogo();
  const quitarLogo = useQuitarLogo();
  const cambiarColor = useCambiarColor();
  const error = subirLogo.error ?? quitarLogo.error ?? cambiarColor.error;

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Marca" descripcion="Se ve en el ingreso, en el menú y en los correos de tu complejo." />
      <CuerpoTarjeta className="space-y-6">
        {error && <Aviso tono="error" titulo={error.message} />}

        <div className="flex items-center gap-4">
          <LogoEmpresa nombre={perfil.nombre} logoUrl={perfil.logoUrl} tamano="lg" className="size-20 text-2xl" />
          <div className="space-y-2">
            <p className="text-sm text-texto-suave">PNG, JPG o WebP de hasta 2 MB. Mejor si es cuadrado.</p>
            <div className="flex flex-wrap gap-2">
              <BotonImagen alElegir={(archivo) => subirLogo.mutate(archivo)} cargando={subirLogo.isPending}>
                {!subirLogo.isPending && <ImageUp />}
                {perfil.logoUrl ? "Cambiar logo" : "Subir logo"}
              </BotonImagen>
              {perfil.logoUrl && (
                <Boton variante="fantasma" tamano="sm" cargando={quitarLogo.isPending} onClick={() => quitarLogo.mutate()}>
                  {!quitarLogo.isPending && <Trash2 />}
                  Quitar
                </Boton>
              )}
            </div>
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-texto">Color de la marca</legend>
          <div className="flex flex-wrap items-center gap-2">
            {SUGERIDOS.map((sugerido) => (
              <button
                key={sugerido}
                type="button"
                onClick={() => setColor(sugerido)}
                aria-label={`Usar el color ${sugerido}`}
                aria-pressed={color.toLowerCase() === sugerido}
                className="grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-superficie aria-pressed:ring-2 aria-pressed:ring-texto"
                style={{ background: sugerido }}
              >
                {color.toLowerCase() === sugerido && <Check className="size-4 text-white" aria-hidden="true" />}
              </button>
            ))}
            <label className="ml-1 flex items-center gap-2 text-sm text-texto-suave">
              <input
                type="color"
                value={color}
                onChange={(evento) => setColor(evento.target.value)}
                className="size-8 cursor-pointer appearance-none overflow-hidden rounded-full border border-borde-fuerte bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0"
              />
              Otro color
            </label>
          </div>

          <div style={estiloDeMarca(color)} className="overflow-hidden rounded-control border border-borde" aria-hidden="true">
            <div className="flex items-center gap-2 bg-marca px-3 py-2.5 text-sm font-semibold text-white">
              <LogoEmpresa nombre={perfil.nombre} logoUrl={perfil.logoUrl} claro tamano="sm" />
              <span className="truncate">{perfil.nombre}</span>
            </div>
            <div className="flex items-center justify-between gap-2 bg-superficie p-3">
              <span className="text-xs text-texto-suave">Vista previa</span>
              <span className="rounded-control bg-marca px-3 py-1.5 text-xs font-medium text-white">Reservar</span>
            </div>
          </div>

          {cambiarColor.data?.ajustado && (
            <Aviso tono="info" titulo="Ajustamos un poco el color">
              Lo oscurecimos lo justo para que el texto blanco se lea bien.
            </Aviso>
          )}

          <Boton
            tamano="sm"
            cargando={cambiarColor.isPending}
            disabled={color.toLowerCase() === (perfil.colorMarca ?? "").toLowerCase()}
            onClick={() =>
              cambiarColor.mutate(color, {
                onSuccess: ({ colorMarca }) => setColor(colorMarca),
              })
            }
          >
            Guardar color
          </Boton>
        </fieldset>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
